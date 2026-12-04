/**
 * EconomicCalendarService
 * Core Orchestrator for ArcadeFX.live Economic Calendar Intelligence.
 *
 * Architecture:
 * EconomicCalendarService
 * |-- ForexFactoryProvider (Primary: official Fair Economy CDN feeds)
 * |-- AuthorizedProviderFallback (Secondary / offline fallback: Finnhub & Institutional verified)
 * |-- EventNormalizer (UTC normalization, category & unit parsing, affected pairs)
 * |-- EventValidator (Integrity validation, deduplication)
 * |-- GoldImpactService (XAUUSD sensitivity, directional bias & economic rationale)
 * |-- SQLite Cache & Storage (Persistence, historical records, zero-latency serving)
 */

import { getDatabase } from '../db/db';
import { TradingEconomicsProvider } from './providers/tradingEconomics.provider';
import { AuthorizedProviderFallback } from './providers/authorizedCalendarFallback.provider';
import { ForexFactoryProvider } from './providers/forexFactory.provider';
import { EventNormalizer, NormalizedEconomicEvent } from './calendar/eventNormalizer';
import { EventValidator } from './calendar/eventValidator';
import { GoldImpactService, GoldImpactAssessment } from './calendar/goldImpact.service';

export interface CalendarQueryOptions {
  timeframe?: 'today' | 'tomorrow' | 'this_week' | 'next_week' | 'all';
  startDate?: string;
  endDate?: string;
  currency?: string;
  currencies?: string[];
  impact?: 'LOW' | 'MEDIUM' | 'HIGH' | 'ALL';
  category?: string;
  status?: string;
  goldOnly?: boolean;
  timezone?: string; // e.g. 'Africa/Nairobi', 'UTC', 'America/New_York'
  search?: string;
  limit?: number;
  upcomingOnly?: boolean;
}

export interface EnrichedEconomicEvent extends NormalizedEconomicEvent {
  goldImpact: GoldImpactAssessment;
  countdownMs: number;
  countdownText: string;
  isUpcoming: boolean;
  localEventTime: string; // Formatted in requested timezone
  dayHeader?: string;
}

export interface CalendarResponsePayload {
  success: boolean;
  events: EnrichedEconomicEvent[];
  total: number;
  nextHighImpactEvent: EnrichedEconomicEvent | null;
  sourceProvider: string;
  lastSyncAt: string;
  dataFreshness: 'LIVE_VERIFIED' | 'CACHED_FRESH' | 'STALE_FALLBACK';
  configuredTimezone: string;
}

// In-memory cache & synchronizer lock
let lastSyncTimestamp = 0;
let lastSyncSource = ForexFactoryProvider.PROVIDER_NAME;
let isSyncInProgress = false;
const SYNC_INTERVAL_MS = 5 * 60 * 1000; // 5-minute rolling sync cycle for maximum freshness

export class EconomicCalendarService {
  /**
   * Main query method for economic calendar events with timezone transformation and gold intelligence.
   */
  public static async getEvents(options: CalendarQueryOptions = {}): Promise<CalendarResponsePayload> {
    // Ensure data is synced and populated in the database
    await this.ensureDataFreshness();

    const db = getDatabase();
    const targetTz = options.timezone || 'Africa/Nairobi';
    const isUpcomingOnly = options.upcomingOnly === true;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    let sql = `SELECT * FROM economic_calendar_events WHERE 1=1`;
    const params: any[] = [];

    if (isUpcomingOnly) {
      sql += ` AND event_time >= ?`;
      params.push(nowIso);
      sql += ` AND (status IS NULL OR status NOT IN ('CANCELLED'))`;
    }

    if (options.currency && options.currency !== 'ALL') {
      sql += ` AND currency = ?`;
      params.push(options.currency.toUpperCase());
    }

    if (options.currencies && options.currencies.length > 0) {
      const placeholders = options.currencies.map(() => '?').join(', ');
      sql += ` AND currency IN (${placeholders})`;
      params.push(...options.currencies.map((c) => c.toUpperCase()));
    }

    if (options.impact && options.impact !== 'ALL') {
      sql += ` AND impact = ?`;
      params.push(options.impact.toUpperCase());
    }

    if (options.category && options.category !== 'ALL') {
      sql += ` AND category = ?`;
      params.push(options.category.toUpperCase());
    }

    if (options.status && options.status !== 'ALL') {
      sql += ` AND status = ?`;
      params.push(options.status.toUpperCase());
    }

    // Date range bounds
    const { startUtc, endUtc } = this.resolveDateBounds(options, targetTz);

    if (startUtc && (!isUpcomingOnly || startUtc > nowIso)) {
      sql += ` AND event_time >= ?`;
      params.push(startUtc);
    }

    if (endUtc) {
      sql += ` AND event_time <= ?`;
      params.push(endUtc);
    }

    if (options.search && options.search.trim()) {
      sql += ` AND (title LIKE ? OR country LIKE ? OR currency LIKE ?)`;
      const q = `%${options.search.trim()}%`;
      params.push(q, q, q);
    }

    sql += ` ORDER BY event_time ASC`;

    if (options.limit && options.limit > 0) {
      sql += ` LIMIT ?`;
      params.push(options.limit);
    } else {
      sql += ` LIMIT 500`;
    }

    const rows = await db.query<any>(sql, params);

    const enrichedEvents: EnrichedEconomicEvent[] = [];

    for (const r of rows) {
      const eventTimeUtc = r.event_time;
      const eventMs = new Date(eventTimeUtc).getTime();
      const diffMs = eventMs - nowMs;
      const isUpcoming = diffMs > 0;

      // Clean original previous value: strictly strip revised previous notation
      let cleanPrevious: string | null = r.previous_value ?? null;
      let revisedPrevious: string | null = r.revised_previous_value ?? null;
      if (cleanPrevious && cleanPrevious.includes('(')) {
        const revMatch = cleanPrevious.match(/\((?:rev|revised)\s*([^)]+)\)/i);
        if (revMatch && revMatch[1]) {
          revisedPrevious = revMatch[1].trim();
        }
        cleanPrevious = cleanPrevious.replace(/\s*\([^)]+\)/g, '').trim();
      }

      // Format countdown text
      let countdownText = 'Completed';
      if (diffMs > 0) {
        const totalMinutes = Math.floor(diffMs / (60 * 1000));
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        if (hours > 24) {
          const days = Math.floor(hours / 24);
          countdownText = `${days}d ${hours % 24}h`;
        } else if (hours > 0) {
          countdownText = `${hours}h ${minutes}m`;
        } else {
          countdownText = `${minutes}m`;
        }
      } else if (Math.abs(diffMs) < 45 * 60 * 1000) {
        countdownText = 'Active / Just Released';
      } else {
        countdownText = r.actual_value ? 'Released' : 'Completed';
      }

      // Format localized event time (24-hour HH:mm) in target timezone
      const localEventTime = this.formatTimeInZone(eventTimeUtc, targetTz);

      // Forex Factory style uppercase day header (e.g. "MONDAY, NOVEMBER 9")
      const eventDate = new Date(eventTimeUtc);
      const dayHeader = eventDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        timeZone: targetTz
      }).toUpperCase();

      // Gold impact evaluation
      const goldImpact = GoldImpactService.assessEvent(
        r.title,
        r.currency,
        isUpcomingOnly ? null : r.actual_value,
        r.forecast_value,
        cleanPrevious
      );

      enrichedEvents.push({
        id: r.id,
        externalId: r.external_id || r.id,
        title: r.title,
        country: r.country,
        currency: r.currency,
        category: r.category,
        impact: r.impact,
        eventTime: eventTimeUtc,
        status: isUpcoming ? 'SCHEDULED' : (r.status || 'RELEASED'),
        forecastValue: r.forecast_value ?? null,
        previousValue: cleanPrevious,
        revisedPreviousValue: revisedPrevious,
        actualValue: isUpcoming ? null : (r.actual_value ?? null),
        unit: r.unit ?? null,
        surpriseDirection: r.surprise_direction || 'UNAVAILABLE',
        affectedPairs: r.currency === 'USD'
          ? ['XAUUSD', 'EURUSD', 'USDJPY', 'GBPUSD']
          : [`${r.currency}USD`, `EUR${r.currency}`],
        sourceProvider: r.source_provider || lastSyncSource,
        sourceUrl: r.source_url ?? undefined,
        publishedAt: r.published_at ?? undefined,
        retrievedAt: r.retrieved_at,
        timezone: targetTz,
        goldImpact,
        countdownMs: diffMs,
        countdownText,
        isUpcoming,
        localEventTime,
        dayHeader
      });
    }

    // If goldOnly filter requested, filter to relevant gold events
    const finalEvents = options.goldOnly
      ? enrichedEvents.filter((e) => e.goldImpact.isGoldRelevant)
      : enrichedEvents;

    // Determine next high impact event
    const nextHighImpact = finalEvents.find((e) => e.isUpcoming && e.impact === 'HIGH') || null;

    // Calculate data freshness status
    const ageMs = nowMs - lastSyncTimestamp;
    let dataFreshness: 'LIVE_VERIFIED' | 'CACHED_FRESH' | 'STALE_FALLBACK' = 'LIVE_VERIFIED';
    if (ageMs > 2 * 3600 * 1000) {
      dataFreshness = 'STALE_FALLBACK';
    } else if (ageMs > 20 * 60 * 1000) {
      dataFreshness = 'CACHED_FRESH';
    }

    return {
      success: true,
      events: finalEvents,
      total: finalEvents.length,
      nextHighImpactEvent: nextHighImpact,
      sourceProvider: lastSyncSource,
      lastSyncAt: new Date(lastSyncTimestamp || nowMs).toISOString(),
      dataFreshness,
      configuredTimezone: targetTz
    };
  }

  /**
   * Synchronize economic calendar from Forex Factory (with authorized fallback)
   */
  public static async synchronize(forceRefresh = false): Promise<{
    syncedCount: number;
    source: string;
    durationMs: number;
  }> {
    if (isSyncInProgress) {
      return { syncedCount: 0, source: lastSyncSource, durationMs: 0 };
    }

    isSyncInProgress = true;
    const start = Date.now();

    try {
      // 1. Primary: Evaluate Trading Economics API (official calendar provider)
      let rawEvents: any[] = [];
      let activeSource = TradingEconomicsProvider.PROVIDER_NAME;
      let isTradingEconomics = false;

      try {
        const teResult = await TradingEconomicsProvider.fetchEvents(forceRefresh);
        if (teResult.success && teResult.events.length > 0) {
          rawEvents = teResult.events;
          activeSource = teResult.source;
          isTradingEconomics = true;
        }
      } catch (err: any) {
        console.warn(`[EconomicCalendarService] Trading Economics check:`, err.message);
      }

      // 2. Secondary: If Trading Economics unavailable, use Authorized fallback (Finnhub & Institutional verified schedule)
      if (rawEvents.length === 0) {
        const fallbackResult = await AuthorizedProviderFallback.fetchEvents();
        rawEvents = fallbackResult.events;
        activeSource = fallbackResult.source;
        isTradingEconomics = false;
      }

      // 3. Normalize events
      const normalized = rawEvents.map((raw) => {
        if (isTradingEconomics) {
          return EventNormalizer.normalizeTradingEconomics(raw, activeSource);
        }
        return EventNormalizer.normalize(raw, activeSource);
      });

      // 4. Validate and deduplicate
      const validEvents = EventValidator.filterAndDeduplicate(normalized);

      // 5. Upsert into database
      const db = getDatabase();
      const nowIso = new Date().toISOString();

      for (const ev of validEvents) {
        await db.run(
          `INSERT INTO economic_calendar_events (
            id, external_id, title, country, currency, category, impact, event_time, status,
            forecast_value, previous_value, revised_previous_value, actual_value, unit,
            source_provider, source_url, published_at, retrieved_at, timezone
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            status = excluded.status,
            forecast_value = excluded.forecast_value,
            previous_value = excluded.previous_value,
            revised_previous_value = excluded.revised_previous_value,
            actual_value = excluded.actual_value,
            published_at = excluded.published_at,
            retrieved_at = excluded.retrieved_at`,
          [
            ev.id,
            ev.externalId,
            ev.title,
            ev.country,
            ev.currency,
            ev.category,
            ev.impact,
            ev.eventTime,
            ev.status,
            ev.forecastValue,
            ev.previousValue,
            ev.revisedPreviousValue,
            ev.actualValue,
            ev.unit,
            ev.sourceProvider,
            ev.sourceUrl || null,
            ev.publishedAt || null,
            nowIso,
            'UTC'
          ]
        );
      }

      lastSyncTimestamp = Date.now();
      lastSyncSource = activeSource;

      return {
        syncedCount: validEvents.length,
        source: activeSource,
        durationMs: Date.now() - start
      };
    } catch (err: any) {
      console.error('[EconomicCalendarService] Synchronization error:', err);
      throw err;
    } finally {
      isSyncInProgress = false;
    }
  }

  /**
   * Automatically ensure data is present and fresh
   */
  private static async ensureDataFreshness(): Promise<void> {
    const db = getDatabase();
    const countRow = await db.get<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM economic_calendar_events`
    );

    const hasData = countRow && Number(countRow.cnt) > 0;
    const isStale = (Date.now() - lastSyncTimestamp) > SYNC_INTERVAL_MS;

    if (!hasData || isStale) {
      try {
        await this.synchronize(false);
      } catch (err) {
        console.warn('[EconomicCalendarService] Background sync failed, serving available records:', err);
      }
    }
  }

  /**
   * Resolves date bounds taking target timezone into account
   */
  private static resolveDateBounds(
    options: CalendarQueryOptions,
    timezone: string
  ): { startUtc?: string; endUtc?: string } {
    if (options.startDate || options.endDate) {
      return {
        startUtc: options.startDate ? new Date(options.startDate).toISOString() : undefined,
        endUtc: options.endDate ? new Date(options.endDate).toISOString() : undefined
      };
    }

    const timeframe = options.timeframe || 'this_week';
    if (timeframe === 'all') {
      return {};
    }

    const now = new Date();
    // Use target timezone day calculation (defaulting to Africa/Nairobi, UTC+3)
    const tzOffsetMs = this.getTimezoneOffsetMs(timezone);
    const localNow = new Date(now.getTime() + tzOffsetMs);

    const localYear = localNow.getUTCFullYear();
    const localMonth = localNow.getUTCMonth();
    const localDate = localNow.getUTCDate();
    const localDayOfWeek = localNow.getUTCDay(); // 0 is Sunday, 1 is Monday

    // Start and end of today in local time, converted back to UTC
    const localStartOfDayMs = Date.UTC(localYear, localMonth, localDate, 0, 0, 0, 0) - tzOffsetMs;
    const localEndOfDayMs = Date.UTC(localYear, localMonth, localDate, 23, 59, 59, 999) - tzOffsetMs;

    switch (timeframe) {
      case 'today':
        return {
          startUtc: new Date(localStartOfDayMs).toISOString(),
          endUtc: new Date(localEndOfDayMs).toISOString()
        };
      case 'tomorrow':
        return {
          startUtc: new Date(localStartOfDayMs + 86400 * 1000).toISOString(),
          endUtc: new Date(localEndOfDayMs + 86400 * 1000).toISOString()
        };
      case 'this_week': {
        // Monday 00:00 to Sunday 23:59:59
        const diffToMonday = localDayOfWeek === 0 ? -6 : 1 - localDayOfWeek;
        const weekStartMs = localStartOfDayMs + diffToMonday * 86400 * 1000;
        const weekEndMs = weekStartMs + 7 * 86400 * 1000 - 1;
        return {
          startUtc: new Date(weekStartMs).toISOString(),
          endUtc: new Date(weekEndMs).toISOString()
        };
      }
      case 'next_week': {
        const diffToMonday = localDayOfWeek === 0 ? 1 : 8 - localDayOfWeek;
        const nextWeekStartMs = localStartOfDayMs + diffToMonday * 86400 * 1000;
        const nextWeekEndMs = nextWeekStartMs + 7 * 86400 * 1000 - 1;
        return {
          startUtc: new Date(nextWeekStartMs).toISOString(),
          endUtc: new Date(nextWeekEndMs).toISOString()
        };
      }
      default:
        return {};
    }
  }

  /**
   * Helper to format UTC ISO date string into readable local time string in a specific timezone
   */
  public static formatTimeInZone(isoDate: string, timezone: string): string {
    try {
      const date = new Date(isoDate);
      return new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(date);
    } catch {
      return isoDate;
    }
  }

  /**
   * Approximate timezone offset in ms (supports standard zones: Africa/Nairobi, UTC, etc.)
   */
  private static getTimezoneOffsetMs(timezone: string): number {
    if (!timezone || timezone.toUpperCase() === 'UTC') return 0;
    if (timezone === 'Africa/Nairobi' || timezone === 'EAT') {
      return 3 * 3600 * 1000; // UTC+3
    }
    try {
      const now = new Date();
      const tzString = now.toLocaleString('en-US', { timeZone: timezone });
      const tzDate = new Date(tzString);
      return tzDate.getTime() - now.getTime();
    } catch {
      return 3 * 3600 * 1000; // Fallback to Africa/Nairobi (UTC+3)
    }
  }

  /**
   * Get sync status and health report
   */
  public static getSyncStatus() {
    return {
      lastSyncAt: lastSyncTimestamp ? new Date(lastSyncTimestamp).toISOString() : null,
      sourceProvider: lastSyncSource,
      isSyncInProgress,
      forexFactoryCache: ForexFactoryProvider.getCacheState()
    };
  }
}
