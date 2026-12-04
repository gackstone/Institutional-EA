/**
 * EventNormalizer
 * Normalizes raw economic calendar data from upstream feeds (Forex Factory / Fair Economy / Finnhub)
 * into standard ArcadeFX.live schema with strict UTC timestamps, category tags, affected pairs,
 * and units parsing.
 */

import { ForexFactoryRawEvent } from '../providers/forexFactory.provider';
import { TradingEconomicsRawEvent, TradingEconomicsProvider } from '../providers/tradingEconomics.provider';

export interface NormalizedEconomicEvent {
  id: string;
  externalId: string;
  title: string;
  country: string;
  currency: string;
  category: string;
  impact: 'LOW' | 'MEDIUM' | 'HIGH';
  eventTime: string; // ISO 8601 UTC
  status: 'SCHEDULED' | 'RELEASED' | 'COMPLETED' | 'TENTATIVE' | 'REVISED' | 'CANCELLED';
  forecastValue: string | null;
  previousValue: string | null;
  revisedPreviousValue: string | null;
  actualValue: string | null;
  unit: string | null;
  surpriseDirection: 'POSITIVE_SURPRISE' | 'NEGATIVE_SURPRISE' | 'IN_LINE' | 'UNAVAILABLE';
  affectedPairs: string[];
  sourceProvider: string;
  sourceUrl?: string;
  publishedAt?: string;
  retrievedAt: string;
  timezone: string;
}

const COUNTRY_MAP: Record<string, string> = {
  USD: 'United States',
  EUR: 'Eurozone',
  GBP: 'United Kingdom',
  JPY: 'Japan',
  AUD: 'Australia',
  CAD: 'Canada',
  CHF: 'Switzerland',
  NZD: 'New Zealand',
  CNY: 'China'
};

const PAIRS_MAP: Record<string, string[]> = {
  USD: ['XAUUSD', 'EURUSD', 'USDJPY', 'GBPUSD', 'USDCAD'],
  EUR: ['EURUSD', 'EURGBP', 'EURJPY', 'EURCHF', 'EURAUD'],
  GBP: ['GBPUSD', 'EURGBP', 'GBPJPY', 'GBPAUD'],
  JPY: ['USDJPY', 'EURJPY', 'GBPJPY', 'AUDJPY'],
  AUD: ['AUDUSD', 'AUDJPY', 'EURAUD', 'AUDNZD'],
  CAD: ['USDCAD', 'CADJPY', 'EURCAD'],
  CHF: ['USDCHF', 'EURCHF', 'GBPCHF'],
  NZD: ['NZDUSD', 'AUDNZD', 'NZDJPY'],
  CNY: ['USDCNH', 'AUDUSD']
};

export class EventNormalizer {
  /**
   * Normalizes an individual raw Forex Factory event
   */
  public static normalize(
    raw: ForexFactoryRawEvent,
    sourceProvider = 'FOREX_FACTORY_FAIR_ECONOMY'
  ): NormalizedEconomicEvent {
    const title = (raw.title || '').trim();
    const currency = (raw.country || 'USD').toUpperCase().trim();
    const country = COUNTRY_MAP[currency] || currency;

    // Standardize Impact
    const impactRaw = (raw.impact || '').toLowerCase();
    let impact: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    if (impactRaw.includes('high') || impactRaw === 'red') {
      impact = 'HIGH';
    } else if (impactRaw.includes('med') || impactRaw === 'orange') {
      impact = 'MEDIUM';
    }

    // Standardize Timestamps into strict UTC
    let eventTime: string;
    try {
      const parsedDate = new Date(raw.date);
      if (isNaN(parsedDate.getTime())) {
        eventTime = new Date().toISOString();
      } else {
        eventTime = parsedDate.toISOString();
      }
    } catch {
      eventTime = new Date().toISOString();
    }

    // Categorization
    const category = this.categorizeEvent(title);

    // Parse figures, units & revisions
    const { actual, forecast, previous, revisedPrevious, unit } = this.parseFigures(
      raw.actual,
      raw.forecast,
      raw.previous
    );

    // Compute Event Status
    const nowMs = Date.now();
    const eventTimeMs = new Date(eventTime).getTime();
    let status: NormalizedEconomicEvent['status'] = 'SCHEDULED';

    if (actual !== null && actual !== '') {
      status = revisedPrevious ? 'REVISED' : 'RELEASED';
    } else if (eventTimeMs < nowMs - 15 * 60 * 1000) {
      status = 'COMPLETED';
    } else {
      status = 'SCHEDULED';
    }

    // Compute Surprise Direction
    const surpriseDirection = this.computeSurprise(title, actual, forecast);

    // Affected Currency Pairs
    const affectedPairs = PAIRS_MAP[currency] || ['EURUSD'];

    // Deterministic slug-based ID
    const dateStr = eventTime.split('T')[0];
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const id = `ff-${currency.toLowerCase()}-${dateStr}-${slug}`;

    return {
      id,
      externalId: id,
      title,
      country,
      currency,
      category,
      impact,
      eventTime,
      status,
      forecastValue: forecast,
      previousValue: previous,
      revisedPreviousValue: revisedPrevious,
      actualValue: actual,
      unit,
      surpriseDirection,
      affectedPairs,
      sourceProvider,
      publishedAt: actual ? eventTime : undefined,
      retrievedAt: new Date().toISOString(),
      timezone: 'UTC'
    };
  }

  /**
   * Normalizes an individual raw Trading Economics event
   */
  public static normalizeTradingEconomics(
    raw: TradingEconomicsRawEvent,
    sourceProvider = 'TRADING_ECONOMICS_API'
  ): NormalizedEconomicEvent {
    const title = (raw.Event || '').trim();
    const currency = TradingEconomicsProvider.countryToCurrency(raw.Country || 'United States');
    const country = raw.Country || COUNTRY_MAP[currency] || currency;

    let impact: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    const importance = Number(raw.Importance);
    if (importance === 3 || String(raw.Importance).toLowerCase() === 'high') {
      impact = 'HIGH';
    } else if (importance === 2 || String(raw.Importance).toLowerCase() === 'medium') {
      impact = 'MEDIUM';
    }

    let eventTime: string;
    try {
      const parsedDate = new Date(raw.Date);
      eventTime = isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
    } catch {
      eventTime = new Date().toISOString();
    }

    const category = raw.Category ? this.categorizeEvent(raw.Category) : this.categorizeEvent(title);

    const actual = raw.Actual !== undefined && raw.Actual !== null && String(raw.Actual).trim() !== ''
      ? String(raw.Actual).trim()
      : null;
    const forecast = raw.Forecast !== undefined && raw.Forecast !== null && String(raw.Forecast).trim() !== ''
      ? String(raw.Forecast).trim()
      : (raw.TEForecast !== undefined && raw.TEForecast !== null && String(raw.TEForecast).trim() !== ''
        ? String(raw.TEForecast).trim()
        : null);
    const previous = raw.Previous !== undefined && raw.Previous !== null && String(raw.Previous).trim() !== ''
      ? String(raw.Previous).trim()
      : null;
    const revisedPrevious = raw.Revised !== undefined && raw.Revised !== null && String(raw.Revised).trim() !== ''
      ? String(raw.Revised).trim()
      : null;
    const unit = raw.Unit || (title.includes('%') ? '%' : null);

    const nowMs = Date.now();
    const eventTimeMs = new Date(eventTime).getTime();
    let status: NormalizedEconomicEvent['status'] = 'SCHEDULED';
    if (actual !== null && actual !== '') {
      status = revisedPrevious ? 'REVISED' : 'RELEASED';
    } else if (eventTimeMs < nowMs - 15 * 60 * 1000) {
      status = 'COMPLETED';
    } else {
      status = 'SCHEDULED';
    }

    const surpriseDirection = this.computeSurprise(title, actual, forecast);
    const affectedPairs = PAIRS_MAP[currency] || ['EURUSD'];

    const dateStr = eventTime.split('T')[0];
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const id = `te-${currency.toLowerCase()}-${dateStr}-${slug}`;

    return {
      id,
      externalId: String(raw.CalendarId || id),
      title,
      country,
      currency,
      category,
      impact,
      eventTime,
      status,
      forecastValue: forecast,
      previousValue: previous,
      revisedPreviousValue: revisedPrevious,
      actualValue: actual,
      unit,
      surpriseDirection,
      affectedPairs,
      sourceProvider,
      sourceUrl: raw.SourceURL || undefined,
      publishedAt: actual ? eventTime : undefined,
      retrievedAt: new Date().toISOString(),
      timezone: 'UTC'
    };
  }

  /**
   * Categorizes an event title into financial domain buckets
   */
  public static categorizeEvent(title: string): string {
    const t = title.toUpperCase();

    if (t.includes('PAYROLL') || t.includes('NFP') || t.includes('EMPLOYMENT') || t.includes('UNEMPLOYMENT') || t.includes('JOBLESS') || t.includes('CLAIMANT') || t.includes('LABOR') || t.includes('EARNINGS')) {
      return 'EMPLOYMENT';
    }
    if (t.includes('CPI') || t.includes('PPI') || t.includes('INFLATION') || t.includes('PCE') || t.includes('PRICE INDEX')) {
      return 'INFLATION';
    }
    if (t.includes('FOMC') || t.includes('FED ') || t.includes('POWELL') || t.includes('ECB') || t.includes('BOE') || t.includes('BOJ') || t.includes('RBA') || t.includes('SNB') || t.includes('BOC') || t.includes('RATE DECISION') || t.includes('INTEREST RATE') || t.includes('MONETARY') || t.includes('CENTRAL BANK') || t.includes('SPEAKS')) {
      return 'CENTRAL_BANK';
    }
    if (t.includes('GDP') || t.includes('GROSS DOMESTIC')) {
      return 'GDP';
    }
    if (t.includes('PMI') || t.includes('MANUFACTURING') || t.includes('SERVICES') || t.includes('ISM')) {
      return 'PMI';
    }
    if (t.includes('TRADE BALANCE') || t.includes('CURRENT ACCOUNT') || t.includes('EXPORT') || t.includes('IMPORT')) {
      return 'TRADE';
    }
    if (t.includes('BOND') || t.includes('AUCTION') || t.includes('YIELD') || t.includes('NOTE') || t.includes('TREASURY')) {
      return 'BONDS_YIELDS';
    }
    if (t.includes('RETAIL') || t.includes('CONSUMER') || t.includes('SENTIMENT') || t.includes('CONFIDENCE') || t.includes('ZEW')) {
      return 'CONSUMER';
    }
    if (t.includes('HOUSING') || t.includes('BUILDING') || t.includes('PERMITS') || t.includes('HOME SALES')) {
      return 'HOUSING';
    }

    return 'MACRO';
  }

  /**
   * Parse numerical values, units, and revised previous annotations
   */
  private static parseFigures(
    rawActual?: string,
    rawForecast?: string,
    rawPrevious?: string
  ): {
    actual: string | null;
    forecast: string | null;
    previous: string | null;
    revisedPrevious: string | null;
    unit: string | null;
  } {
    let actual: string | null = rawActual && rawActual.trim() !== '' ? rawActual.trim() : null;
    let forecast: string | null = rawForecast && rawForecast.trim() !== '' ? rawForecast.trim() : null;
    let previous: string | null = rawPrevious && rawPrevious.trim() !== '' ? rawPrevious.trim() : null;
    let revisedPrevious: string | null = null;
    let unit: string | null = null;

    // Detect revised previous notation, e.g. "142K (rev 159K)" or "142K (revised)"
    if (previous && previous.includes('(')) {
      const revMatch = previous.match(/\((?:rev|revised)\s*([^)]+)\)/i);
      if (revMatch && revMatch[1]) {
        revisedPrevious = revMatch[1].trim();
        previous = previous.replace(/\s*\([^)]+\)/g, '').trim();
      }
    }

    // Detect unit notation (% | K | M | B | Index)
    const sample = actual || forecast || previous || '';
    if (sample.includes('%')) unit = '%';
    else if (sample.toLowerCase().endsWith('k')) unit = 'K';
    else if (sample.toLowerCase().endsWith('m')) unit = 'M';
    else if (sample.toLowerCase().endsWith('b')) unit = 'B';
    else if (/^\d+(\.\d+)?$/.test(sample) && (sample.includes('.') || Number(sample) > 20)) unit = 'Index';

    return { actual, forecast, previous, revisedPrevious, unit };
  }

  /**
   * Computes market surprise direction when actual and forecast are both present
   */
  private static computeSurprise(
    title: string,
    actual: string | null,
    forecast: string | null
  ): 'POSITIVE_SURPRISE' | 'NEGATIVE_SURPRISE' | 'IN_LINE' | 'UNAVAILABLE' {
    if (!actual || !forecast) return 'UNAVAILABLE';

    const parseNum = (val: string): number | null => {
      const cleaned = val.replace(/[^0-9.-]/g, '');
      const num = parseFloat(cleaned);
      return isNaN(num) ? null : num;
    };

    const actNum = parseNum(actual);
    const fcNum = parseNum(forecast);

    if (actNum === null || fcNum === null) return 'UNAVAILABLE';

    const diff = actNum - fcNum;
    if (Math.abs(diff) < 0.0001) return 'IN_LINE';

    // For indicators where lower is better (Unemployment, Jobless Claims)
    const isLowerBetter =
      title.toUpperCase().includes('UNEMPLOYMENT') ||
      title.toUpperCase().includes('JOBLESS') ||
      title.toUpperCase().includes('CLAIMANT');

    if (isLowerBetter) {
      return diff < 0 ? 'POSITIVE_SURPRISE' : 'NEGATIVE_SURPRISE';
    }

    return diff > 0 ? 'POSITIVE_SURPRISE' : 'NEGATIVE_SURPRISE';
  }
}
