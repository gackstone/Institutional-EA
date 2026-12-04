import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar,
  RefreshCw,
  AlertTriangle,
  Clock,
  Newspaper,
  Globe,
  ExternalLink,
  Search,
  Sparkles,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Info,
  X,
  TrendingUp,
  Zap,
  CheckCircle2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { MetaHead } from '../components/common/MetaHead';

type ActiveTab = 'calendar' | 'news' | 'macro';
type TimeframeTab = 'today' | 'upcoming' | 'this_week' | 'all';

interface CalendarEventItem {
  id: string;
  sourceId?: string;
  title: string;
  country: string;
  currency: string;
  category: string;
  impact: 'LOW' | 'MEDIUM' | 'HIGH';
  eventTime: string;
  status: 'SCHEDULED' | 'PUBLISHED' | 'REVISED' | 'COMPLETED' | 'RELEASED';
  actual?: string | null;
  forecast?: string | null;
  previous?: string | null;
  actualValue?: string | null;
  forecastValue?: string | null;
  previousValue?: string | null;
  revisedPreviousValue?: string | null;
  unit?: string | null;
  surpriseDirection?: 'POSITIVE_SURPRISE' | 'NEGATIVE_SURPRISE' | 'IN_LINE' | 'UNAVAILABLE' | string;
  countdownMs?: number;
  countdownText?: string;
  isUpcoming?: boolean;
  localEventTime?: string;
  formattedTime?: string;
  dayHeader?: string;
  goldImpact?: {
    isGoldRelevant: boolean;
    bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
    expectedVolatility: string;
    rationale: string;
  };
}

interface NewsItem {
  id: string;
  headline: string;
  source: string;
  url: string;
  summary: string;
  impact: 'LOW' | 'MEDIUM' | 'HIGH';
  publishedAt: string;
  currencies: string[];
  category: string;
  sentiment?: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  relatedSymbols?: string[];
}

interface MacroSummaryData {
  overview: string;
  majorCurrencies: Array<{
    currency: string;
    centralBank: string;
    policyRatePct: number;
    cpiYoYPct: number;
    policyStance: string;
    inflationTrend: string;
    growthMomentum: string;
    fundamentalScore: number;
    supportingFactors: string[];
    opposingFactors: string[];
  }>;
  topPairs: Array<{
    pair: string;
    bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
    rateDifferentialBps: number;
    yieldDifferential10YBps: number;
    divergenceSummary: string;
    nextHighImpactEvent?: {
      title: string;
      currency: string;
      eventTime: string;
      hoursUntil: number;
    } | null;
  }>;
  upcomingHighImpactCount: number;
  nextHighImpactEvent?: {
    id: string;
    title: string;
    currency: string;
    eventTime: string;
    hoursUntil: number;
    impact: 'HIGH';
  } | null;
  lastUpdated: string;
}

const formatRelativeTime = (isoString: string): string => {
  try {
    const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  } catch {
    return 'Recent';
  }
};

export const MacroCalendarPage: React.FC = () => {
  const navigate = useNavigate();

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<ActiveTab>('calendar');

  // Calendar State
  const [timeframe, setTimeframe] = useState<TimeframeTab>('this_week');
  const [calendarCurrencyFilter, setCalendarCurrencyFilter] = useState<string>('ALL');
  const [calendarImpactFilter, setCalendarImpactFilter] = useState<string>('ALL');
  const [calendarSearchQuery, setCalendarSearchQuery] = useState<string>('');
  const [economicEvents, setEconomicEvents] = useState<CalendarEventItem[]>([]);
  const [nextHighImpact, setNextHighImpact] = useState<any>(null);
  const [syncMetadata, setSyncMetadata] = useState<{
    sourceProvider: string;
    lastSyncAt: string;
    dataFreshness: string;
  } | null>(null);

  // News State
  const [newsArticles, setNewsArticles] = useState<NewsItem[]>([]);
  const [newsCurrencyFilter, setNewsCurrencyFilter] = useState<string>('ALL');
  const [newsImpactFilter, setNewsImpactFilter] = useState<string>('ALL');
  const [newsSearchQuery, setNewsSearchQuery] = useState<string>('');

  // Macro Intelligence State
  const [macroSummary, setMacroSummary] = useState<MacroSummaryData | null>(null);

  // Common UI State
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load economic calendar releases
  const loadCalendarEvents = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const calRes = await api.getEconomicCalendar({
        timezone: 'Africa/Nairobi',
        timeframe,
        currency: calendarCurrencyFilter !== 'ALL' ? calendarCurrencyFilter : undefined,
        impact: calendarImpactFilter !== 'ALL' ? calendarImpactFilter : undefined,
        q: calendarSearchQuery.trim() || undefined,
        upcomingOnly: timeframe === 'upcoming',
        limit: 500
      });

      if (calRes && Array.isArray(calRes.events)) {
        if (calRes.nextHighImpactEvent) {
          setNextHighImpact(calRes.nextHighImpactEvent);
        }

        if (calRes.sourceProvider) {
          setSyncMetadata({
            sourceProvider: calRes.sourceProvider,
            lastSyncAt: calRes.lastSyncAt,
            dataFreshness: calRes.dataFreshness
          });
        }

        const nowMs = Date.now();

        const formatted = calRes.events.map((ev: any) => {
          let cleanPrev = ev.previousValue ?? ev.previous ?? null;
          if (typeof cleanPrev === 'string' && cleanPrev.includes('(')) {
            cleanPrev = cleanPrev.replace(/\s*\([^)]+\)/g, '').trim();
          }

          const evTimeMs = new Date(ev.eventTime).getTime();
          const isUpcoming = !isNaN(evTimeMs) && evTimeMs > nowMs;

          return {
            id: ev.id,
            sourceId: ev.externalId || ev.id,
            title: ev.title,
            country: ev.country || ev.currency,
            currency: ev.currency,
            category: ev.category,
            impact: ev.impact,
            eventTime: ev.eventTime,
            status: ev.status || (isUpcoming ? 'SCHEDULED' : 'RELEASED'),
            actual: isUpcoming ? null : (ev.actualValue ?? ev.actual ?? null),
            forecast: ev.forecastValue ?? ev.forecast ?? null,
            previous: cleanPrev,
            unit: ev.unit,
            surpriseDirection: ev.surpriseDirection,
            countdownMs: ev.countdownMs,
            countdownText: ev.countdownText,
            isUpcoming,
            localEventTime: ev.localEventTime,
            formattedTime: ev.localEventTime || ev.formattedTime,
            dayHeader: ev.dayHeader,
            goldImpact: ev.goldImpact
          };
        });

        setEconomicEvents(formatted);
      } else {
        setEconomicEvents([]);
      }
    } catch {
      setErrorMessage('Economic calendar data is temporarily unavailable. Displaying the last successful update.');
    } finally {
      setIsLoading(false);
    }
  }, [timeframe, calendarCurrencyFilter, calendarImpactFilter, calendarSearchQuery]);

  // Fetch secondary tab data
  const loadSecondaryData = useCallback(async () => {
    try {
      const [newsRes, macroRes] = await Promise.allSettled([
        api.getForexNews({ limit: 40 }),
        api.getMacroSummary()
      ]);

      if (newsRes.status === 'fulfilled' && newsRes.value?.news) {
        setNewsArticles(newsRes.value.news);
      }

      if (macroRes.status === 'fulfilled' && macroRes.value?.summary) {
        setMacroSummary(macroRes.value.summary);
      }
    } catch {
      // Background non-blocking load
    }
  }, []);

  // Initial load and continuous 60-second background freshness sync
  useEffect(() => {
    loadCalendarEvents();
    loadSecondaryData();

    const interval = setInterval(() => {
      loadCalendarEvents();
    }, 60000);

    return () => clearInterval(interval);
  }, [loadCalendarEvents, loadSecondaryData]);

  // Group events chronologically by uppercase date header (e.g. "MONDAY, NOVEMBER 10")
  const groupedEvents = useMemo(() => {
    const groups: { [key: string]: CalendarEventItem[] } = {};

    economicEvents.forEach((ev) => {
      let header = ev.dayHeader;
      if (!header) {
        try {
          const d = new Date(ev.eventTime);
          header = d.toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            timeZone: 'Africa/Nairobi'
          }).toUpperCase();
        } catch {
          header = new Date(ev.eventTime).toDateString().toUpperCase();
        }
      }

      if (!groups[header]) {
        groups[header] = [];
      }
      groups[header].push(ev);
    });

    return groups;
  }, [economicEvents]);

  // Filtered News Items
  const filteredNews = useMemo(() => {
    return newsArticles.filter((item) => {
      if (newsCurrencyFilter !== 'ALL' && !item.currencies.includes(newsCurrencyFilter)) return false;
      if (newsImpactFilter !== 'ALL' && item.impact !== newsImpactFilter) return false;
      if (newsSearchQuery.trim()) {
        const q = newsSearchQuery.toLowerCase();
        return (
          item.headline.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.source.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [newsArticles, newsCurrencyFilter, newsImpactFilter, newsSearchQuery]);

  const majorCurrenciesList = ['ALL', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD'];

  return (
    <div className="space-y-4 animate-in fade-in duration-300">
      <MetaHead
        title="Live Economic Calendar & Macro Intelligence | ArcadeFX.live"
        description="Institutional Forex economic calendar with live releases, actual vs consensus metrics, high-impact gold alerts, and central bank macro regime intelligence."
      />

      {/* Navigation Tab Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border-subtle/70 pb-3">
        <div className="flex items-center gap-1.5 p-1 bg-surface-secondary border border-border-subtle rounded-xl w-fit">
          <button
            onClick={() => setActiveTab('calendar')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'calendar'
                ? 'bg-accent-primary text-white shadow-xs'
                : 'text-content-muted hover:text-content-primary'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Economic Calendar</span>
          </button>
          <button
            onClick={() => setActiveTab('news')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'news'
                ? 'bg-accent-primary text-white shadow-xs'
                : 'text-content-muted hover:text-content-primary'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" />
            <span>Live News Feed</span>
          </button>
          <button
            onClick={() => setActiveTab('macro')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'macro'
                ? 'bg-accent-primary text-white shadow-xs'
                : 'text-content-muted hover:text-content-primary'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Macro Pulse</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {syncMetadata && (
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] font-mono text-content-muted bg-surface-secondary/70 border border-border-subtle/50 px-2.5 py-1 rounded-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{syncMetadata.dataFreshness === 'LIVE_VERIFIED' ? 'Live Institutional Data' : 'Cached Verified Data'}</span>
              <span>•</span>
              <span>EAT (Africa/Nairobi)</span>
            </div>
          )}

          <button
            onClick={() => loadCalendarEvents()}
            disabled={isLoading}
            title="Refresh Market Calendar"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-content-muted hover:text-accent-primary hover:bg-surface-secondary border border-border-subtle transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-accent-primary' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Error Message */}
      {errorMessage && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-loss flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-loss hover:opacity-80 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* TAB 1: LIVE FOREX ECONOMIC CALENDAR */}
      {activeTab === 'calendar' && (
        <div className="space-y-3.5">
          {/* Next High-Impact Release Alert Banner */}
          {nextHighImpact && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-rose-500/10 via-amber-500/10 to-transparent border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start sm:items-center gap-3">
                <div className="p-2 rounded-xl bg-rose-500/20 text-loss shrink-0 border border-rose-500/40">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono bg-rose-500/20 text-loss border border-rose-500/40">
                      HIGH IMPACT
                    </span>
                    <span className="font-bold text-xs text-content-primary">
                      [{nextHighImpact.currency}] {nextHighImpact.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-content-secondary mt-0.5">
                    Scheduled at {nextHighImpact.localEventTime || nextHighImpact.eventTime} ({nextHighImpact.countdownText ? `in ${nextHighImpact.countdownText}` : 'Upcoming'}) • High volatility expected on XAUUSD & {nextHighImpact.currency} pairs.
                  </p>
                </div>
              </div>

              {nextHighImpact.countdownText && (
                <div className="text-right sm:shrink-0 font-mono text-xs text-amber-600 dark:text-amber-400 font-bold bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-xl self-start sm:self-auto">
                  T-{nextHighImpact.countdownText}
                </div>
              )}
            </div>
          )}

          {/* Calendar Filter Controls Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 p-3 rounded-2xl bg-surface border border-border-subtle">
            {/* Timeframe Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
              {[
                { id: 'today', label: "Today's Releases" },
                { id: 'upcoming', label: 'Upcoming Only' },
                { id: 'this_week', label: 'This Week' },
                { id: 'all', label: 'All Releases' }
              ].map((tf) => (
                <button
                  key={tf.id}
                  onClick={() => setTimeframe(tf.id as TimeframeTab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                    timeframe === tf.id
                      ? 'bg-accent-primary text-white shadow-xs'
                      : 'text-content-muted hover:text-content-primary hover:bg-surface-secondary'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            {/* Filter Dropdowns & Search */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
              <select
                value={calendarCurrencyFilter}
                onChange={(e) => setCalendarCurrencyFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-content-primary font-mono focus:outline-none focus:border-accent-primary"
              >
                {majorCurrenciesList.map((c) => (
                  <option key={c} value={c}>{c === 'ALL' ? 'All Currencies' : c}</option>
                ))}
              </select>

              <select
                value={calendarImpactFilter}
                onChange={(e) => setCalendarImpactFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-content-primary focus:outline-none focus:border-accent-primary"
              >
                <option value="ALL">All Impact</option>
                <option value="HIGH">High Impact</option>
                <option value="MEDIUM">Medium Impact</option>
                <option value="LOW">Low Impact</option>
              </select>

              <div className="relative min-w-[140px] sm:min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-content-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search events..."
                  value={calendarSearchQuery}
                  onChange={(e) => setCalendarSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-content-primary placeholder-content-muted focus:outline-none focus:border-accent-primary transition"
                />
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="bg-surface border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
            {isLoading ? (
              <div className="p-16 text-center text-xs text-content-muted flex flex-col items-center justify-center gap-3">
                <RefreshCw className="w-6 h-6 animate-spin text-accent-primary" />
                <span>Loading live economic releases...</span>
              </div>
            ) : Object.keys(groupedEvents).length > 0 ? (
              <div className="divide-y divide-border-subtle">
                {Object.entries(groupedEvents).map(([dayHeader, events]) => (
                  <div key={dayHeader} className="space-y-0">
                    {/* Date Header: Institutional Forex Calendar Style */}
                    <div className="px-4 py-2.5 bg-surface-secondary/90 border-y border-border-subtle text-xs font-mono font-bold text-content-primary tracking-wide flex items-center justify-between">
                      <span>{dayHeader}</span>
                      <span className="text-[11px] font-normal text-content-muted">
                        {events.length} release{events.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    {/* Desktop Table Header */}
                    <div className="hidden sm:grid grid-cols-12 gap-2 px-4 py-2 text-[10px] font-mono uppercase tracking-wider text-content-muted bg-surface/50 border-b border-border-subtle/50">
                      <div className="col-span-2">Time (EAT)</div>
                      <div className="col-span-1 text-center">Currency</div>
                      <div className="col-span-1 text-center">Impact</div>
                      <div className="col-span-4">Event</div>
                      <div className="col-span-1 text-right">Actual</div>
                      <div className="col-span-1 text-right">Forecast</div>
                      <div className="col-span-2 text-right">Previous</div>
                    </div>

                    {/* Event Rows */}
                    <div className="divide-y divide-border-subtle/50 text-xs">
                      {events.map((ev) => (
                        <div
                          key={ev.id}
                          className="px-4 py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-2 items-center hover:bg-surface-secondary/30 transition text-content-primary"
                        >
                          {/* Time (Localized Nairobi Time) */}
                          <div className="sm:col-span-2 text-xs font-mono text-content-secondary flex items-center gap-1.5">
                            <Clock className="w-3 h-3 text-content-muted sm:hidden" />
                            <span className="font-semibold">
                              {ev.localEventTime ||
                                ev.formattedTime ||
                                new Date(ev.eventTime).toLocaleTimeString('en-GB', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  timeZone: 'Africa/Nairobi'
                                })}
                            </span>
                          </div>

                          {/* Currency */}
                          <div className="sm:col-span-1 flex sm:justify-center">
                            <span className="font-bold text-content-primary text-xs font-mono bg-surface-secondary px-2 py-0.5 rounded border border-border-subtle">
                              {ev.currency}
                            </span>
                          </div>

                          {/* Impact (Color Badge) */}
                          <div className="sm:col-span-1 flex items-center sm:justify-center">
                            <span
                              className={`inline-block w-3 h-3 rounded-xs ${
                                ev.impact === 'HIGH'
                                  ? 'bg-rose-500 shadow-xs'
                                  : ev.impact === 'MEDIUM'
                                  ? 'bg-amber-500 shadow-xs'
                                  : 'bg-yellow-400 shadow-xs'
                              }`}
                              title={`${ev.impact} Impact`}
                            />
                            <span className="sm:hidden ml-2 text-[10px] text-content-muted uppercase font-mono">
                              {ev.impact}
                            </span>
                          </div>

                          {/* Event Name */}
                          <div className="sm:col-span-4 text-sm sm:text-xs font-sans font-medium text-content-primary pr-2 break-words">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{ev.title}</span>
                              {ev.goldImpact?.isGoldRelevant && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                                  XAU
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Actual */}
                          <div className="sm:col-span-1 flex sm:justify-end justify-between items-center text-right font-mono">
                            <span className="sm:hidden text-[10px] text-content-muted uppercase">Actual:</span>
                            {ev.actual !== null && ev.actual !== undefined ? (
                              <span
                                className={`font-bold ${
                                  ev.surpriseDirection === 'POSITIVE_SURPRISE'
                                    ? 'text-profit'
                                    : ev.surpriseDirection === 'NEGATIVE_SURPRISE'
                                    ? 'text-loss'
                                    : 'text-content-primary'
                                }`}
                              >
                                {ev.actual}
                              </span>
                            ) : ev.isUpcoming ? (
                              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                                {ev.countdownText || 'Upcoming'}
                              </span>
                            ) : (
                              <span className="text-content-muted">—</span>
                            )}
                          </div>

                          {/* Forecast */}
                          <div className="sm:col-span-1 flex sm:justify-end justify-between items-center text-right font-mono">
                            <span className="sm:hidden text-[10px] text-content-muted uppercase">Forecast:</span>
                            <span className="text-content-secondary">{ev.forecast || '—'}</span>
                          </div>

                          {/* Previous */}
                          <div className="sm:col-span-2 flex sm:justify-end justify-between items-center text-right font-mono">
                            <span className="sm:hidden text-[10px] text-content-muted uppercase">Previous:</span>
                            <span className="text-content-muted">{ev.previous || '—'}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-16 text-center text-xs text-content-muted font-mono space-y-2">
                <p>No economic releases match the selected filters.</p>
                <p className="text-[11px] text-content-secondary">
                  Try switching timeframe to &quot;This Week&quot; or resetting currency filter to &quot;All Currencies&quot;.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LIVE FOREX NEWS */}
      {activeTab === 'news' && (
        <div className="space-y-4">
          {/* News Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 bg-surface border border-border-subtle rounded-2xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-content-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search headlines, central banks, CPI, inflation, yields..."
                value={newsSearchQuery}
                onChange={(e) => setNewsSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-content-primary placeholder-content-muted focus:outline-none focus:border-accent-primary transition"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
              <select
                value={newsCurrencyFilter}
                onChange={(e) => setNewsCurrencyFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-content-primary font-mono focus:outline-none focus:border-accent-primary"
              >
                {majorCurrenciesList.map((c) => (
                  <option key={c} value={c}>{c === 'ALL' ? 'All Currencies' : c}</option>
                ))}
              </select>

              <select
                value={newsImpactFilter}
                onChange={(e) => setNewsImpactFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs text-content-primary focus:outline-none focus:border-accent-primary"
              >
                <option value="ALL">All Impact</option>
                <option value="HIGH">High Impact</option>
                <option value="MEDIUM">Medium Impact</option>
                <option value="LOW">Low Impact</option>
              </select>
            </div>
          </div>

          {/* News Feed Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredNews.length > 0 ? (
              filteredNews.map((article) => (
                <div
                  key={article.id}
                  className="bg-surface border border-border-subtle hover:border-accent-primary/40 rounded-2xl p-4 flex flex-col justify-between transition shadow-xs group"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-content-muted">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-content-secondary">{article.source}</span>
                        <span>•</span>
                        <span>{formatRelativeTime(article.publishedAt)}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          article.impact === 'HIGH'
                            ? 'bg-rose-500/15 text-loss border border-rose-500/30'
                            : article.impact === 'MEDIUM'
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                            : 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border border-yellow-500/20'
                        }`}
                      >
                        {article.impact}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-content-primary group-hover:text-accent-primary transition line-clamp-2">
                      {article.headline}
                    </h3>

                    <p className="text-xs text-content-secondary line-clamp-3 leading-relaxed">
                      {article.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-border-subtle/50 flex items-center justify-between mt-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {article.currencies.map((c) => (
                        <span key={c} className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-surface-secondary text-content-muted">
                          {c}
                        </span>
                      ))}
                    </div>

                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-accent-primary hover:underline font-medium"
                    >
                      <span>Read Report</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full p-16 text-center text-xs text-content-muted bg-surface border border-border-subtle rounded-2xl font-mono">
                No news updates match the specified filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: MACROECONOMIC PULSE & CENTRAL BANK SUMMARY */}
      {activeTab === 'macro' && macroSummary && (
        <div className="space-y-4">
          <div className="bg-surface border border-border-subtle rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-accent-primary" />
              <h2 className="text-sm font-bold text-content-primary">Global Macroeconomic Regime Overview</h2>
            </div>
            <p className="text-xs text-content-secondary leading-relaxed">
              {macroSummary.overview}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {macroSummary.majorCurrencies.map((c) => (
              <div key={c.currency} className="bg-surface border border-border-subtle rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-base text-content-primary">{c.currency}</span>
                    <span className="text-[11px] text-content-muted font-mono">{c.centralBank}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      c.policyStance === 'HAWKISH'
                        ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        : c.policyStance === 'DOVISH'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-surface-secondary text-content-muted border border-border-subtle'
                    }`}
                  >
                    {c.policyStance}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono bg-surface-secondary/60 p-2.5 rounded-xl border border-border-subtle">
                  <div>
                    <span className="text-[10px] text-content-muted block">Policy Rate</span>
                    <span className="font-bold text-content-primary">{c.policyRatePct !== null && c.policyRatePct !== undefined ? `${c.policyRatePct.toFixed(2)}%` : '—'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-content-muted block">CPI Inflation</span>
                    <span className="font-bold text-content-primary">{c.cpiYoYPct !== null && c.cpiYoYPct !== undefined ? `${c.cpiYoYPct.toFixed(1)}%` : '—'}</span>
                  </div>
                </div>

                <div className="space-y-1 text-[11px]">
                  <span className="text-content-muted font-mono text-[10px] uppercase">Supporting Factors</span>
                  <p className="text-content-secondary line-clamp-2">
                    {c.supportingFactors && c.supportingFactors.length > 0 ? c.supportingFactors.join(', ') : 'Stable monetary framework'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
