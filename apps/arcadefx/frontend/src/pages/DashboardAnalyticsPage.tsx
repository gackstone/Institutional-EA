import React, { useState, useEffect, useMemo } from 'react';
import { useAccounts } from '../context/AccountContext';
import { useTheme } from '../context/ThemeContext';
import { api } from '../services/api';
import { PerformanceOverview } from '../types';
import {
  TrendingUp,
  TrendingDown,
  Layers,
  ChevronRight,
  Plus,
  Radio,
  BarChart3,
  AlertTriangle,
  Info,
  DollarSign,
  Target,
  Scale,
  ShieldAlert
} from 'lucide-react';
import { MyPnlTrendChart } from '../components/dashboard/MyPnlTrendChart';
import { Link, useNavigate } from 'react-router-dom';
import { MarketSessionsStrip } from '../components/dashboard/MarketSessionsStrip';
import { SkeletonMetricCard, SkeletonChart, SkeletonTable } from '../components/common/Skeleton';
import { BottomSheet } from '../components/common/BottomSheet';
import {
  getFinancialColorClass,
  formatSignedCurrency,
  getOrderTypeBadgeClass
} from '../utils/financialColors';

interface WatchlistItem {
  code: string;
  ticker: string;
  name: string;
  price?: string | null;
  change?: string | null;
  isPositive?: boolean | null;
  status: 'live' | 'unavailable';
}

const INITIAL_WATCHLIST: WatchlistItem[] = [
  { code: 'EUR', ticker: 'EURUSD', name: 'Euro / US Dollar', status: 'unavailable' },
  { code: 'GBP', ticker: 'GBPUSD', name: 'British Pound / USD', status: 'unavailable' },
  { code: 'XAU', ticker: 'XAUUSD', name: 'Gold / US Dollar', status: 'unavailable' },
  { code: 'USD', ticker: 'USDJPY', name: 'US Dollar / Yen', status: 'unavailable' },
  { code: 'BTC', ticker: 'BTCUSD', name: 'Bitcoin / US Dollar', status: 'unavailable' },
  { code: 'US3', ticker: 'US30', name: 'Dow Jones Index', status: 'unavailable' }
];

export const DashboardAnalyticsPage: React.FC = () => {
  const { selectedAccountId, selectedAccount, accounts, isLoadingAccounts } = useAccounts();
  const { theme } = useTheme();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<PerformanceOverview | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [recentTrades, setRecentTrades] = useState<any[]>([]);

  // Trade Detail Sheet
  const [selectedTradeDetail, setSelectedTradeDetail] = useState<any | null>(null);
  const [isDetailSheetOpen, setIsDetailSheetOpen] = useState<boolean>(false);

  // Watchlist items & Add Sheet
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(INITIAL_WATCHLIST);
  const [isWatchlistSheetOpen, setIsWatchlistSheetOpen] = useState<boolean>(false);
  const [newSymbolInput, setNewSymbolInput] = useState<string>('');

  // 1. REAL MT5 ACCOUNT BALANCE & LAST-SYNC COMPUTATION
  const balanceInfo = useMemo(() => {
    if (isLoadingAccounts) {
      return {
        status: 'loading',
        formattedBalance: 'Syncing...',
        lastSyncLabel: 'Checking MT5 terminal...'
      };
    }

    if (accounts.length === 0) {
      return {
        status: 'disconnected',
        formattedBalance: 'Unavailable',
        lastSyncLabel: 'No MT5 account connected'
      };
    }

    if (selectedAccountId !== 'ALL' && selectedAccount) {
      const bal = Number(selectedAccount.balance);
      if (isNaN(bal)) {
        return {
          status: 'unavailable',
          formattedBalance: 'Unavailable',
          lastSyncLabel: 'Awaiting first MT5 sync'
        };
      }
      const curr = selectedAccount.currency || 'USD';
      const currSymbol = curr === 'USD' ? '$' : `${curr} `;
      const syncTime = selectedAccount.last_synced_at
        ? `Synced ${new Date(selectedAccount.last_synced_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : 'Live Connected';

      return {
        status: 'connected',
        formattedBalance: `${currSymbol}${bal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        lastSyncLabel: syncTime
      };
    }

    // ALL accounts aggregated balance
    const totalBal = accounts.reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
    const latestSync = accounts.reduce<string | undefined>((latest, a) => {
      if (!a.last_synced_at) return latest;
      if (!latest) return a.last_synced_at;
      return new Date(a.last_synced_at) > new Date(latest) ? a.last_synced_at : latest;
    }, undefined);

    const syncTime = latestSync
      ? `Synced ${new Date(latestSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      : 'Live Connected';

    return {
      status: 'connected',
      formattedBalance: `$${totalBal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      lastSyncLabel: syncTime
    };
  }, [accounts, selectedAccountId, selectedAccount, isLoadingAccounts]);

  useEffect(() => {
    loadDashboardData();
  }, [selectedAccountId, accounts.length]);

  useEffect(() => {
    loadWatchlistQuotes();
  }, []);

  const loadDashboardData = async () => {
    try {
      setIsLoading(true);
      const [analyticsRes, tradesRes] = await Promise.all([
        api.getAnalytics({ accountId: selectedAccountId }),
        api.getTrades({ accountId: selectedAccountId, limit: 8 })
      ]);
      setOverview(analyticsRes?.overview || null);
      setRecentTrades(tradesRes?.trades || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Attempt to fetch real candle quotes for watchlist instruments
  const loadWatchlistQuotes = async () => {
    try {
      const updated = await Promise.all(
        INITIAL_WATCHLIST.map(async (item) => {
          try {
            const res = await api.getCandles({
              symbol: item.ticker,
              timeframe: 'H1',
              limit: 2,
              allowExternalFetch: false
            });
            if (res && res.candles && res.candles.length > 0) {
              const lastCandle = res.candles[res.candles.length - 1];
              const prevCandle = res.candles.length > 1 ? res.candles[res.candles.length - 2] : lastCandle;
              const closePrice = Number(lastCandle.close);
              const prevClose = Number(prevCandle.close) || closePrice;
              const pctChange = prevClose !== 0 ? ((closePrice - prevClose) / prevClose) * 100 : 0;
              const isPos = pctChange >= 0;
              return {
                ...item,
                price: closePrice > 1000 ? `$${closePrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : closePrice.toFixed(4),
                change: `${isPos ? '+' : ''}${pctChange.toFixed(2)}%`,
                isPositive: isPos,
                status: 'live' as const
              };
            }
          } catch {
            // Live quote feed unavailable for this symbol
          }
          return {
            ...item,
            price: null,
            change: null,
            isPositive: null,
            status: 'unavailable' as const
          };
        })
      );
      setWatchlist(updated);
    } catch {
      // Keep unavailable state
    }
  };

  const netProfit = overview?.netProfit || 0;
  const isPositiveNet = netProfit >= 0;

  const handleAddSymbol = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSymbolInput.trim()) return;
    const clean = newSymbolInput.trim().toUpperCase();
    const code = clean.slice(0, 3);
    setWatchlist(prev => [
      {
        code,
        ticker: clean,
        name: `${clean} Market Instrument`,
        price: null,
        change: null,
        isPositive: null,
        status: 'unavailable'
      },
      ...prev
    ]);
    setNewSymbolInput('');
    setIsWatchlistSheetOpen(false);
  };

  if (isLoading && !overview) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <SkeletonMetricCard key={i} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8"><SkeletonChart /></div>
          <div className="lg:col-span-4"><SkeletonMetricCard /></div>
        </div>
        <SkeletonTable />
      </div>
    );
  }

  const hasConnectedAccounts = accounts.length > 0;

  const isDemoAccount =
    selectedAccount?.is_demo === 1 ||
    selectedAccount?.is_demo === true ||
    selectedAccount?.mode === 'DEMO' ||
    selectedAccount?.trade_mode === 'demo';
  const totalClosedTrades = overview?.totalTrades || 0;
  const isSmallSample = totalClosedTrades < 30;

  return (
    <div className="space-y-6">
      {/* Demo / Sample Account Indicator */}
      {isDemoAccount && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-amber-600 dark:text-amber-400">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider">
              Sample Data Notice — Currently viewing a simulated Demo account
            </span>
          </div>
          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-500">
            SAMPLE DATA
          </span>
        </div>
      )}

      {/* Small Sample Size Warning */}
      {isSmallSample && totalClosedTrades > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-bold uppercase tracking-wider">Statistical Warning: </span>
            <span>Sample size is small ({totalClosedTrades} &lt; 30 trades). Metrics lack statistical significance.</span>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. TOP-LEVEL PERFORMANCE ANALYTICS (MOVED TO TOP OF DASHBOARD)            */}
      {/* ========================================================================= */}
      <section aria-label="Core Quantitative Edge Metrics">
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: Net Realized P/L */}
          <div className="framer-card p-4 sm:p-5 rounded-2xl bg-surface border border-border shadow-xs flex flex-col justify-between hover:shadow-card transition-all duration-200">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider block">
                  Net Realized P/L
                </span>
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${netProfit >= 0 ? 'bg-emerald-500/10 text-profit' : 'bg-rose-500/10 text-loss'}`}>
                  {netProfit >= 0 ? <TrendingUp className="w-3.5 h-3.5 stroke-[2.2]" /> : <TrendingDown className="w-3.5 h-3.5 stroke-[2.2]" />}
                </div>
              </div>
              <div className={`text-xl sm:text-2xl font-black mt-1.5 font-mono tabular-nums tracking-tight truncate ${getFinancialColorClass(netProfit)}`}>
                {formatSignedCurrency(netProfit, '$')}
              </div>
            </div>
            <div className="text-[11px] text-content-muted mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between font-mono">
              <span className="truncate">{overview?.totalTrades || 0} reconstructed deals</span>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${netProfit > 0 ? 'bg-emerald-500/10 text-profit' : netProfit < 0 ? 'bg-rose-500/10 text-loss' : 'bg-surface-secondary text-content-muted'}`}>
                {netProfit > 0 ? 'Profitable' : netProfit < 0 ? 'Drawdown' : 'Break-even'}
              </span>
            </div>
          </div>

          {/* Card 2: Win Rate with Wilson 95% Confidence Interval */}
          <div className="framer-card p-4 sm:p-5 rounded-2xl bg-surface border border-border shadow-xs flex flex-col justify-between hover:shadow-card transition-all duration-200">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider block">
                  Win Rate {overview?.winRateCi ? '(95% CI)' : ''}
                </span>
                <div className="w-7 h-7 rounded-lg bg-accent-tint text-primary flex items-center justify-center shrink-0">
                  <Target className="w-3.5 h-3.5 stroke-[2.2]" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black mt-1.5 text-foreground font-mono tabular-nums tracking-tight truncate">
                {(overview?.winRate || 0).toFixed(1)}%
              </div>
            </div>
            <div className="text-[11px] text-content-muted mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between font-mono">
              <span className="truncate">
                {overview?.winRateCi
                  ? `[${overview.winRateCi.lower}% – ${overview.winRateCi.upper}%]`
                  : `${overview?.winningTrades || 0}W / ${overview?.losingTrades || 0}L`}
              </span>
              <span className="text-[10px] font-bold text-content-muted uppercase tracking-wider">Deals</span>
            </div>
          </div>

          {/* Card 3: Profit Factor */}
          <div className="framer-card p-4 sm:p-5 rounded-2xl bg-surface border border-border shadow-xs flex flex-col justify-between hover:shadow-card transition-all duration-200">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider block">
                  Profit Factor
                </span>
                <div className="w-7 h-7 rounded-lg bg-surface-secondary text-content-primary flex items-center justify-center shrink-0">
                  <Scale className="w-3.5 h-3.5 stroke-[2.2]" />
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-black mt-1.5 text-foreground font-mono tabular-nums tracking-tight truncate">
                {(overview?.profitFactor || 0).toFixed(2)}
              </div>
            </div>
            <div className="text-[11px] text-content-muted mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between font-mono">
              <span className="truncate">Expectancy: ${(overview?.expectancy || 0).toFixed(2)}</span>
              <span className="text-[10px] font-bold text-content-muted uppercase tracking-wider">Gross Ratio</span>
            </div>
          </div>

          {/* Card 4: Max Drawdown */}
          <div className="framer-card p-4 sm:p-5 rounded-2xl bg-surface border border-border shadow-xs flex flex-col justify-between hover:shadow-card transition-all duration-200">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-content-muted uppercase tracking-wider block">
                  Max Drawdown
                </span>
                <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-loss flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-3.5 h-3.5 stroke-[2.2]" />
                </div>
              </div>
              <div className={`text-xl sm:text-2xl font-black mt-1.5 font-mono tabular-nums tracking-tight truncate ${overview?.maxDrawdownPct ? 'text-loss' : 'text-foreground'}`}>
                {(overview?.maxDrawdownPct || 0).toFixed(1)}%
              </div>
            </div>
            <div className="text-[11px] text-content-muted mt-3 pt-2.5 border-t border-border-subtle flex items-center justify-between font-mono">
              <span className="truncate">Peak: ${(overview?.maxDrawdownAmount || 0).toFixed(2)}</span>
              <span className="text-[10px] font-bold text-content-muted uppercase tracking-wider">Equity Dip</span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* 2. TWO-COLUMN MAIN COCKPIT (CHART: MY PNL TREND + WATCHLIST)               */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: MAIN INTERACTIVE CHART CARD MATCHING SCREENSHOT 2 */}
        <div className="lg:col-span-8">
          <MyPnlTrendChart
            overview={overview}
            balanceInfo={balanceInfo}
            hasConnectedAccounts={hasConnectedAccounts}
            selectedAccountId={selectedAccountId}
            selectedAccount={selectedAccount}
            accountsCount={accounts.length}
          />
        </div>

        {/* RIGHT COLUMN: CIRCULAR MARKET-PAIR WATCHLIST */}
        <section className="lg:col-span-4 framer-card bg-surface rounded-2xl p-4 sm:p-6 border border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-foreground tracking-tight">
              My watchlist
            </h2>
            <button
              type="button"
              onClick={() => setIsWatchlistSheetOpen(true)}
              className="w-7 h-7 rounded-full bg-surface-elevated text-muted-foreground hover:bg-primary hover:text-white flex items-center justify-center transition shadow-xs"
              title="Add Symbol to Watchlist"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Circular Market-Pair Items */}
          <div className="space-y-1 divide-y divide-border/60">
            {watchlist.map((item) => (
              <div
                key={item.ticker}
                onClick={() => navigate(`/charts?symbol=${item.ticker}`)}
                className="pt-2.5 pb-2.5 first:pt-0 flex items-center justify-between hover:bg-surface-elevated px-2 rounded-xl transition cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {/* Distinct Circular Market-Pair Badge */}
                  <div className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-accent-tint text-primary border border-accent-border/40 flex items-center justify-center font-black text-xs font-mono shadow-xs group-hover:scale-105 group-hover:border-primary transition-all shrink-0">
                    {item.code}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-foreground font-mono leading-tight group-hover:text-primary transition-colors">
                      {item.ticker}
                    </div>
                    <div className="text-[10px] text-muted-foreground leading-tight truncate max-w-[130px] sm:max-w-[170px]">
                      {item.name}
                    </div>
                  </div>
                </div>

                {/* Price & Change: reliable live quote or clear Unavailable indicator */}
                <div className="text-right shrink-0">
                  {item.price ? (
                    <>
                      <div className="text-xs font-bold text-foreground font-mono tabular-nums">
                        {item.price}
                      </div>
                      <div className={`text-[10px] font-bold font-mono ${item.isPositive ? 'text-profit' : 'text-loss'}`}>
                        {item.change}
                      </div>
                    </>
                  ) : (
                    <div className="text-right">
                      <span className="text-[11px] font-semibold text-muted-foreground block">
                        Unavailable
                      </span>
                      <span className="text-[9px] text-content-muted block">
                        No Live Feed
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setIsWatchlistSheetOpen(true)}
              className="w-full py-2.5 rounded-xl border border-dashed border-border text-xs font-semibold text-muted-foreground hover:text-foreground hover:border-primary/50 transition flex items-center justify-center gap-1.5 hover:bg-surface-secondary"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Instrument</span>
            </button>
          </div>
        </section>
      </div>

      {/* ========================================================================= */}
      {/* 3. ACTIVE FOREX SESSIONS & RECENT EXECUTED TRADES                         */}
      {/* ========================================================================= */}
      <section className="space-y-6 pt-2">
        {/* Simplified Active Forex Market Sessions Strip */}
        <MarketSessionsStrip />

        {/* Recent Trades Table */}
        <div className="framer-card bg-surface rounded-2xl p-4 sm:p-5 border border-border shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-foreground tracking-tight">
              Recent Executed Trades
            </h3>
            <Link to="/journal" className="text-xs font-semibold text-primary hover:underline flex items-center gap-1">
              <span>View Full Trading Journal</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto no-scrollbar">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[10px] uppercase font-bold text-muted-foreground bg-surface-secondary/50">
                  <th className="py-2.5 px-3 rounded-l-lg">Symbol</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Volume</th>
                  <th className="py-2.5 px-3">Open Price</th>
                  <th className="py-2.5 px-3">Close Price</th>
                  <th className="py-2.5 px-3 text-right rounded-r-lg">Net Profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {recentTrades.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-muted-foreground">
                      No trades found for this account. MT5 Companion Bridge will stream trades automatically.
                    </td>
                  </tr>
                ) : (
                  recentTrades.map((t) => {
                    const profit = Number(t.profit) || 0;
                    return (
                      <tr
                        key={t.id}
                        onClick={() => {
                          setSelectedTradeDetail(t);
                          setIsDetailSheetOpen(true);
                        }}
                        className="hover:bg-surface-elevated cursor-pointer transition"
                      >
                        <td className="py-2.5 px-3 font-bold text-foreground">{t.symbol}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${getOrderTypeBadgeClass(t.action)}`}>
                            {t.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono">{t.volume}</td>
                        <td className="py-2.5 px-3 font-mono">{t.open_price}</td>
                        <td className="py-2.5 px-3 font-mono">{t.close_price || '—'}</td>
                        <td className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${getFinancialColorClass(profit)}`}>
                          {formatSignedCurrency(profit, '$')}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ========================================================================= */}
      {/* BOTTOM SHEET: ADD SYMBOL TO WATCHLIST                                     */}
      {/* ========================================================================= */}
      <BottomSheet
        isOpen={isWatchlistSheetOpen}
        onClose={() => setIsWatchlistSheetOpen(false)}
        title="Add Symbol to Watchlist"
      >
        <form onSubmit={handleAddSymbol} className="space-y-4 pt-2">
          <p className="text-xs text-muted-foreground">
            Enter a ticker symbol (e.g. EURUSD, GBPJPY, XAUUSD, NAS100) to monitor price alerts and technical market sweeps.
          </p>
          <input
            type="text"
            required
            autoFocus
            value={newSymbolInput}
            onChange={e => setNewSymbolInput(e.target.value)}
            placeholder="e.g. US30, GBPJPY, ETHUSD"
            className="w-full bg-surface-subtle border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground uppercase font-bold focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <div className="flex gap-2 justify-end pt-2">
            <button
              type="button"
              onClick={() => setIsWatchlistSheetOpen(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-surface-elevated transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary text-xs"
            >
              Add to Watchlist
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* ========================================================================= */}
      {/* BOTTOM SHEET: TRADE DETAIL REVIEW                                         */}
      {/* ========================================================================= */}
      <BottomSheet
        isOpen={isDetailSheetOpen}
        onClose={() => setIsDetailSheetOpen(false)}
        title={`Trade Ticket #${selectedTradeDetail?.ticket || selectedTradeDetail?.id?.slice(0, 8)}`}
      >
        {selectedTradeDetail && (
          <div className="space-y-4 pt-2 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-surface-subtle p-3.5 rounded-xl border border-border">
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Symbol</span>
                <div className="font-bold text-sm text-foreground font-mono">{selectedTradeDetail.symbol}</div>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Action</span>
                <div className="font-bold text-sm text-foreground font-mono">{selectedTradeDetail.action} ({selectedTradeDetail.volume} lots)</div>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Open Price</span>
                <div className="font-mono tabular-nums">{selectedTradeDetail.open_price}</div>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-semibold">Close Price</span>
                <div className="font-mono tabular-nums">{selectedTradeDetail.close_price || 'Open Position'}</div>
              </div>
            </div>

            <div className="flex items-center justify-between p-3.5 bg-surface rounded-xl border border-border">
              <span className="font-medium text-muted-foreground">Realized Profit / Loss</span>
              <span className={`text-base font-extrabold font-mono tabular-nums ${getFinancialColorClass(selectedTradeDetail.profit)}`}>
                {formatSignedCurrency(selectedTradeDetail.profit, '$')}
              </span>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsDetailSheetOpen(false);
                  navigate('/journal');
                }}
                className="btn-primary text-xs"
              >
                Open in Full Trading Journal
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

export default DashboardAnalyticsPage;
