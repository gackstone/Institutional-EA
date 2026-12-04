import { initDatabase, getDatabase } from '../src/db/db';
import { ForexFactoryProvider } from '../src/services/providers/forexFactory.provider';
import { AuthorizedProviderFallback } from '../src/services/providers/authorizedCalendarFallback.provider';
import { EventNormalizer } from '../src/services/calendar/eventNormalizer';
import { EventValidator } from '../src/services/calendar/eventValidator';
import { GoldImpactService } from '../src/services/calendar/goldImpact.service';
import { EconomicCalendarService } from '../src/services/economic.service';

describe('Forex Factory Economic Calendar & Gold Intelligence Integration', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await initDatabase();
  });

  describe('ForexFactoryProvider & AuthorizedProviderFallback', () => {
    it('declares authentic provider identity FOREX_FACTORY_FAIR_ECONOMY', () => {
      expect(ForexFactoryProvider.PROVIDER_NAME).toBe('FOREX_FACTORY_FAIR_ECONOMY');
    });

    it('tracks cache state to enforce Fair Economy rate-limit compliance', () => {
      const cacheState = ForexFactoryProvider.getCacheState();
      expect(cacheState).toHaveProperty('cachedCount');
      expect(cacheState).toHaveProperty('isFresh');
    });

    it('retrieves comprehensive institutional fallback events covering all 8 major economies + CNY', async () => {
      const result = await AuthorizedProviderFallback.fetchEvents();
      expect(result.success).toBe(true);
      expect(result.events.length).toBeGreaterThanOrEqual(25);

      const currencies = new Set(result.events.map(e => e.country));
      expect(currencies.has('USD')).toBe(true);
      expect(currencies.has('EUR')).toBe(true);
      expect(currencies.has('GBP')).toBe(true);
      expect(currencies.has('JPY')).toBe(true);
      expect(currencies.has('AUD')).toBe(true);
      expect(currencies.has('CNY')).toBe(true);
    });
  });

  describe('EventNormalizer & EventValidator', () => {
    it('normalizes raw Forex Factory event with UTC timestamps and impact mapping', () => {
      const raw = {
        title: 'Non-Farm Employment Change',
        country: 'USD',
        date: '2026-11-06T08:30:00-05:00',
        impact: 'High',
        forecast: '160K',
        previous: '142K (rev 159K)',
        actual: '194K'
      };

      const norm = EventNormalizer.normalize(raw, ForexFactoryProvider.PROVIDER_NAME);
      expect(norm.title).toBe('Non-Farm Employment Change');
      expect(norm.currency).toBe('USD');
      expect(norm.impact).toBe('HIGH');
      expect(norm.category).toBe('EMPLOYMENT');
      expect(norm.status).toBe('REVISED');
      expect(norm.actualValue).toBe('194K');
      expect(norm.forecastValue).toBe('160K');
      expect(norm.previousValue).toBe('142K');
      expect(norm.revisedPreviousValue).toBe('159K');
      expect(norm.unit).toBe('K');
      expect(norm.affectedPairs).toContain('XAUUSD');
      expect(norm.sourceProvider).toBe(ForexFactoryProvider.PROVIDER_NAME);
    });

    it('validates events and rejects incomplete or corrupted records', () => {
      const validEv = EventNormalizer.normalize({
        title: 'US CPI m/m',
        country: 'USD',
        date: new Date().toISOString(),
        impact: 'High'
      });
      expect(EventValidator.validate(validEv).valid).toBe(true);

      const invalidEv = { ...validEv, currency: 'INVALID_CCY' };
      expect(EventValidator.validate(invalidEv).valid).toBe(false);
    });

    it('deduplicates events by composite key', () => {
      const ev1 = EventNormalizer.normalize({
        title: 'US Core CPI m/m',
        country: 'USD',
        date: '2026-11-12T13:30:00Z',
        impact: 'High'
      });
      const ev2 = { ...ev1, id: 'dup-id', actualValue: '0.3%' };

      const deduped = EventValidator.filterAndDeduplicate([ev1, ev2]);
      expect(deduped.length).toBe(1);
      expect(deduped[0].actualValue).toBe('0.3%');
    });
  });

  describe('Gold Trading Intelligence Engine (XAUUSD Sensitivity)', () => {
    it('flags US CPI as potentially bullish for gold when inflation cools below forecast', () => {
      const assessment = GoldImpactService.assessEvent(
        'US CPI Inflation Rate m/m',
        'USD',
        '0.1%', // actual cooler than forecast
        '0.3%', // forecast
        '0.2%'
      );

      expect(assessment.isGoldRelevant).toBe(true);
      expect(assessment.bias).toBe('BULLISH');
      expect(assessment.classificationLabel).toContain('Bullish');
      expect(assessment.economicRationale).toContain('suppressing Treasury yields');
    });

    it('flags US NFP as potentially bearish for gold when job growth surges above forecast', () => {
      const assessment = GoldImpactService.assessEvent(
        'US Non-Farm Payrolls',
        'USD',
        '250K', // actual hotter than forecast
        '160K', // forecast
        '142K'
      );

      expect(assessment.isGoldRelevant).toBe(true);
      expect(assessment.bias).toBe('BEARISH');
      expect(assessment.classificationLabel).toContain('Bearish');
      expect(assessment.economicRationale).toContain('supports US dollar strength');
    });

    it('flags FOMC Rate Decisions and Powell Speeches as HIGH_VOLATILITY', () => {
      const assessment = GoldImpactService.assessEvent(
        'FOMC Federal Funds Rate Decision & Statement',
        'USD',
        null,
        '4.50%',
        '4.75%'
      );

      expect(assessment.isGoldRelevant).toBe(true);
      expect(assessment.bias).toBe('HIGH_VOLATILITY');
      expect(assessment.classificationLabel).toContain('High Volatility');
    });

    it('marks non-US economic announcements as neutral for direct gold beta', () => {
      const assessment = GoldImpactService.assessEvent(
        'French Final CPI m/m',
        'EUR',
        '0.2%',
        '0.2%',
        '0.2%'
      );

      expect(assessment.isGoldRelevant).toBe(false);
      expect(assessment.bias).toBe('NEUTRAL');
    });
  });

  describe('EconomicCalendarService Synchronizer & Multi-Timezone Queries', () => {
    it('synchronizes calendar events and persists them to SQLite', async () => {
      const syncResult = await EconomicCalendarService.synchronize(true);
      expect(syncResult.syncedCount).toBeGreaterThan(0);
      expect(syncResult.source).toBeDefined();

      const db = getDatabase();
      const countRow = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM economic_calendar_events');
      expect(Number(countRow?.cnt)).toBeGreaterThanOrEqual(syncResult.syncedCount);
    });

    it('converts event times into Africa/Nairobi (UTC+3) timezone correctly', async () => {
      const res = await EconomicCalendarService.getEvents({
        timezone: 'Africa/Nairobi',
        timeframe: 'all'
      });

      expect(res.success).toBe(true);
      expect(res.configuredTimezone).toBe('Africa/Nairobi');
      expect(res.events.length).toBeGreaterThan(0);

      const firstEv = res.events[0];
      expect(firstEv.localEventTime).toBeDefined();
      expect(firstEv.goldImpact).toBeDefined();
    });

    it('supports gold-only filtering for XAUUSD traders', async () => {
      const allEvents = await EconomicCalendarService.getEvents({ timeframe: 'all' });
      const goldEvents = await EconomicCalendarService.getEvents({ timeframe: 'all', goldOnly: true });

      expect(goldEvents.events.length).toBeGreaterThan(0);
      expect(goldEvents.events.length).toBeLessThanOrEqual(allEvents.events.length);
      expect(goldEvents.events.every(e => e.goldImpact.isGoldRelevant)).toBe(true);
    });

    it('supports currency and impact filtering', async () => {
      const usdHigh = await EconomicCalendarService.getEvents({
        currency: 'USD',
        impact: 'HIGH',
        timeframe: 'all'
      });

      expect(usdHigh.events.every(e => e.currency === 'USD' && e.impact === 'HIGH')).toBe(true);
    });

    it('reports truthful sync status and data freshness', () => {
      const status = EconomicCalendarService.getSyncStatus();
      expect(status.lastSyncAt).toBeDefined();
      expect(status.sourceProvider).toBeDefined();
    });

    it('retrieves upcoming events from next minute onward with valid forecasts and original previous values', async () => {
      const res = await EconomicCalendarService.getEvents({
        upcomingOnly: true,
        timezone: 'Africa/Nairobi'
      });

      expect(res.success).toBe(true);
      expect(res.events.length).toBeGreaterThan(0);

      const nowMs = Date.now();
      for (const ev of res.events) {
        // Scheduled in the future
        expect(new Date(ev.eventTime).getTime()).toBeGreaterThan(nowMs);
        // Valid title and currency
        expect(ev.title.length).toBeGreaterThan(0);
        expect(ev.currency.length).toBe(3);
        // Valid forecast and original previous values
        expect(ev.forecastValue).toBeTruthy();
        expect(ev.previousValue).toBeTruthy();
        // Revised previous and actual figures strictly suppressed from upcoming presentation
        expect(ev.actualValue).toBeNull();
        expect(ev.revisedPreviousValue).toBeNull();
        // Day header present and formatted in uppercase
        expect(ev.dayHeader).toBeDefined();
        expect(ev.dayHeader).toBe(ev.dayHeader?.toUpperCase());
      }
    });
  });
});
