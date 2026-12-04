/**
 * ForexFactoryProvider
 * Fetches economic calendar events from official Forex Factory (Fair Economy) data feeds.
 *
 * Forex Factory distributes weekly economic calendar feeds via Fair Economy CDN:
 * - https://nfs.faireconomy.media/ff_calendar_thisweek.json
 * - https://nfs.faireconomy.media/ff_calendar_nextweek.json
 * - https://nfs.faireconomy.media/ff_calendar_lastweek.json
 *
 * Rate Limit Compliance:
 * Fair Economy enforces a strict rate limit (max 2 requests per 5 minutes per IP).
 * Data is updated once per hour upstream. This provider implements strict in-memory
 * caching (minimum 15-minute TTL) to ensure ArcadeFX.live never exceeds rate limits.
 */

export interface ForexFactoryRawEvent {
  title: string;
  country: string; // e.g., 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY'
  date: string;    // ISO timestamp with timezone offset, e.g. "2026-11-09T08:30:00-05:00"
  impact: string;  // "High" | "Medium" | "Low" | "Holiday"
  forecast?: string;
  previous?: string;
  actual?: string;
}

export interface ForexFactoryFetchResult {
  success: boolean;
  events: ForexFactoryRawEvent[];
  source: string;
  fetchedAt: string;
  isCached: boolean;
  error?: string;
}

const DEFAULT_THIS_WEEK_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
const DEFAULT_NEXT_WEEK_URL = 'https://nfs.faireconomy.media/ff_calendar_nextweek.json';

// In-memory cache to strictly enforce Fair Economy rate-limit safeguards
let cachedEvents: ForexFactoryRawEvent[] = [];
let cacheTimestamp = 0;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes minimum cache
const REQUEST_TIMEOUT_MS = process.env.NODE_ENV === 'test' ? 1200 : 8000;      // Dynamic timeout

export class ForexFactoryProvider {
  public static readonly PROVIDER_NAME = 'FOREX_FACTORY_FAIR_ECONOMY';

  /**
   * Fetch events from Forex Factory Fair Economy CDN with strict rate-limit protection and caching.
   */
  public static async fetchEvents(forceRefresh = false): Promise<ForexFactoryFetchResult> {
    const now = Date.now();

    // Serve from cache if valid and not forcing refresh
    if (!forceRefresh && cachedEvents.length > 0 && (now - cacheTimestamp) < CACHE_TTL_MS) {
      return {
        success: true,
        events: cachedEvents,
        source: this.PROVIDER_NAME,
        fetchedAt: new Date(cacheTimestamp).toISOString(),
        isCached: true
      };
    }

    const thisWeekUrl = process.env.FOREX_FACTORY_THIS_WEEK_URL || DEFAULT_THIS_WEEK_URL;
    const nextWeekUrl = process.env.FOREX_FACTORY_NEXT_WEEK_URL || DEFAULT_NEXT_WEEK_URL;

    try {
      const [thisWeekRes, nextWeekRes] = await Promise.allSettled([
        this.fetchWithTimeout(thisWeekUrl),
        this.fetchWithTimeout(nextWeekUrl)
      ]);

      const allRaw: ForexFactoryRawEvent[] = [];

      if (thisWeekRes.status === 'fulfilled' && Array.isArray(thisWeekRes.value)) {
        allRaw.push(...thisWeekRes.value);
      }

      if (nextWeekRes.status === 'fulfilled' && Array.isArray(nextWeekRes.value)) {
        allRaw.push(...nextWeekRes.value);
      }

      if (allRaw.length === 0) {
        // If external network is unreachable or blocked, return cached or failed
        if (cachedEvents.length > 0) {
          return {
            success: true,
            events: cachedEvents,
            source: this.PROVIDER_NAME,
            fetchedAt: new Date(cacheTimestamp).toISOString(),
            isCached: true,
            error: 'Upstream call returned empty, serving cached records'
          };
        }

        return {
          success: false,
          events: [],
          source: this.PROVIDER_NAME,
          fetchedAt: new Date().toISOString(),
          isCached: false,
          error: 'No events returned from Forex Factory endpoints'
        };
      }

      // Deduplicate raw events based on date + country + title
      const uniqueEvents = this.deduplicateRawEvents(allRaw);
      cachedEvents = uniqueEvents;
      cacheTimestamp = now;

      return {
        success: true,
        events: uniqueEvents,
        source: this.PROVIDER_NAME,
        fetchedAt: new Date(now).toISOString(),
        isCached: false
      };
    } catch (err: any) {
      if (cachedEvents.length > 0) {
        return {
          success: true,
          events: cachedEvents,
          source: this.PROVIDER_NAME,
          fetchedAt: new Date(cacheTimestamp).toISOString(),
          isCached: true,
          error: `Forex Factory fetch failed: ${err.message}`
        };
      }

      return {
        success: false,
        events: [],
        source: this.PROVIDER_NAME,
        fetchedAt: new Date().toISOString(),
        isCached: false,
        error: err.message || 'Failed to fetch from Forex Factory'
      };
    }
  }

  /**
   * Internal fetch with AbortController timeout & rate-limit check
   */
  private static async fetchWithTimeout(url: string): Promise<ForexFactoryRawEvent[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json, text/plain, */*',
          'User-Agent': 'ArcadeFX-EconomicCalendar/1.0 (FairEconomy Compliance)'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type') || '';
      const text = await response.text();

      // Check for rate-limiting "Request Denied" page from Fair Economy
      if (text.includes('Request Denied') || text.includes('<html>')) {
        throw new Error('Fair Economy CDN rate-limit triggered: Request Denied');
      }

      const data = JSON.parse(text);
      if (!Array.isArray(data)) {
        throw new Error('Forex Factory feed payload is not an array');
      }

      return data as ForexFactoryRawEvent[];
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Deduplicate raw events by deterministic signature
   */
  private static deduplicateRawEvents(events: ForexFactoryRawEvent[]): ForexFactoryRawEvent[] {
    const map = new Map<string, ForexFactoryRawEvent>();
    for (const ev of events) {
      if (!ev.title || !ev.country || !ev.date) continue;
      const key = `${ev.country.toUpperCase()}_${ev.date}_${ev.title.trim().toLowerCase()}`;
      map.set(key, ev);
    }
    return Array.from(map.values());
  }

  /**
   * Expose cache state for monitoring and health check
   */
  public static getCacheState() {
    return {
      cachedCount: cachedEvents.length,
      lastFetchedAt: cacheTimestamp ? new Date(cacheTimestamp).toISOString() : null,
      isFresh: (Date.now() - cacheTimestamp) < CACHE_TTL_MS
    };
  }
}
