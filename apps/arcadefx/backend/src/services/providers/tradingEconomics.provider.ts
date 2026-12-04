/**
 * TradingEconomicsProvider
 * Official Trading Economics Calendar API integration
 * Documentation: https://tradingeconomics.com/calendar/api
 */

export interface TradingEconomicsRawEvent {
  CalendarId?: string | number;
  Date: string;
  Country: string;
  Category?: string;
  Event: string;
  Reference?: string;
  Source?: string;
  SourceURL?: string;
  Actual?: string | number | null;
  Previous?: string | number | null;
  Revised?: string | number | null;
  Forecast?: string | number | null;
  TEForecast?: string | number | null;
  Importance?: number | string; // 1 = Low, 2 = Medium, 3 = High
  Currency?: string;
  Unit?: string;
  Ticker?: string;
  LastUpdate?: string;
}

export interface TradingEconomicsFetchResult {
  success: boolean;
  events: TradingEconomicsRawEvent[];
  source: string;
  fetchedAt: string;
  isCached: boolean;
  error?: string;
}

// In-memory cache for Trading Economics rate-limiting and performance protection
let cachedEvents: TradingEconomicsRawEvent[] = [];
let cacheTimestamp = 0;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15-minute TTL

export class TradingEconomicsProvider {
  public static readonly PROVIDER_NAME = 'TRADING_ECONOMICS_API';

  /**
   * Currency to country mapping for Trading Economics query
   */
  public static readonly COUNTRY_MAP: Record<string, string> = {
    USD: 'United States',
    EUR: 'Euro Area',
    GBP: 'United Kingdom',
    JPY: 'Japan',
    AUD: 'Australia',
    CAD: 'Canada',
    CHF: 'Switzerland',
    NZD: 'New Zealand'
  };

  /**
   * Maps country name to standard ISO Forex currency code
   */
  public static countryToCurrency(country: string): string {
    const c = (country || '').toLowerCase().trim();
    if (c.includes('united states') || c.includes('u.s.') || c === 'us') return 'USD';
    if (c.includes('euro') || c.includes('germany') || c.includes('france') || c.includes('italy')) return 'EUR';
    if (c.includes('united kingdom') || c.includes('britain') || c === 'uk') return 'GBP';
    if (c.includes('japan')) return 'JPY';
    if (c.includes('australia')) return 'AUD';
    if (c.includes('canada')) return 'CAD';
    if (c.includes('switzerland') || c.includes('swiss')) return 'CHF';
    if (c.includes('new zealand')) return 'NZD';
    if (c.includes('china')) return 'CNY';
    return 'USD';
  }

  /**
   * Fetches economic events from Trading Economics Calendar API
   */
  public static async fetchEvents(forceRefresh = false): Promise<TradingEconomicsFetchResult> {
    const now = Date.now();

    // Serve from cache if fresh
    if (!forceRefresh && cachedEvents.length > 0 && now - cacheTimestamp < CACHE_TTL_MS) {
      return {
        success: true,
        events: cachedEvents,
        source: this.PROVIDER_NAME,
        fetchedAt: new Date(cacheTimestamp).toISOString(),
        isCached: true
      };
    }

    const apiKey = process.env.TRADING_ECONOMICS_KEY || process.env.TRADING_ECONOMICS_API_KEY;
    const authParam = apiKey ? `c=${encodeURIComponent(apiKey)}` : 'c=guest:guest';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
      const url = `https://api.tradingeconomics.com/calendar?${authParam}`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'ArcadeFX-EconomicIntelligence/1.0'
        }
      });
      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`Trading Economics HTTP ${response.status}: ${response.statusText}`);
      }

      const raw = await response.json();
      if (!Array.isArray(raw)) {
        throw new Error('Unexpected response format from Trading Economics API.');
      }

      cachedEvents = raw;
      cacheTimestamp = now;

      return {
        success: true,
        events: raw,
        source: this.PROVIDER_NAME,
        fetchedAt: new Date(now).toISOString(),
        isCached: false
      };
    } catch (err: any) {
      clearTimeout(timeout);
      // If we have previous cache, return it with error note
      if (cachedEvents.length > 0) {
        return {
          success: true,
          events: cachedEvents,
          source: this.PROVIDER_NAME,
          fetchedAt: new Date(cacheTimestamp).toISOString(),
          isCached: true,
          error: err.message
        };
      }

      return {
        success: false,
        events: [],
        source: this.PROVIDER_NAME,
        fetchedAt: new Date().toISOString(),
        isCached: false,
        error: err.message || 'Trading Economics API unreachable'
      };
    }
  }
}
