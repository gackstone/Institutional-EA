import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  Radio,
  BarChart3,
  Calendar
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { useTheme } from '../../context/ThemeContext';
import { PerformanceOverview } from '../../types';
import { getFinancialColorClass, formatSignedCurrency } from '../../utils/financialColors';

export interface MyPnlTrendChartProps {
  overview: PerformanceOverview | null;
  balanceInfo: {
    status: string;
    formattedBalance: string;
    lastSyncLabel: string;
  };
  hasConnectedAccounts: boolean;
  selectedAccountId?: string;
  selectedAccount?: any;
  accountsCount: number;
}

export type TimeframePeriod =
  | '1 Day'
  | '1 Week'
  | '1 Month'
  | '3 Months'
  | '6 Months'
  | '1 Year'
  | 'All';

export const TIMEFRAME_PERIODS: TimeframePeriod[] = [
  '1 Day',
  '1 Week',
  '1 Month',
  '3 Months',
  '6 Months',
  '1 Year',
  'All'
];

export const MyPnlTrendChart: React.FC<MyPnlTrendChartProps> = ({
  overview,
  balanceInfo,
  hasConnectedAccounts,
  selectedAccountId,
  selectedAccount,
  accountsCount
}) => {
  const { theme } = useTheme();
  const [chartMode, setChartMode] = useState<'cumulative' | 'equity'>('cumulative');
  const [activeTimeframe, setActiveTimeframe] = useState<TimeframePeriod>('1 Month');

  // Parse raw equity curve into timestamped points
  const allPoints = useMemo(() => {
    if (!overview?.equityCurve || overview.equityCurve.length === 0) {
      return [];
    }

    return overview.equityCurve
      .map((point, index) => {
        const d = new Date(point.date);
        const ts = !isNaN(d.getTime()) ? d.getTime() : Date.now() - (overview.equityCurve.length - index) * 86400000;
        return {
          ...point,
          timestamp: ts,
          cumulativeProfit: Number(point.cumulativeProfit) || 0,
          equity: Number(point.equity) || 0
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [overview?.equityCurve]);

  // Dynamically filter data according to the selected timeframe
  const filteredData = useMemo(() => {
    if (allPoints.length === 0) return [];
    if (activeTimeframe === 'All') return allPoints;

    const now = allPoints[allPoints.length - 1]?.timestamp || Date.now();
    let cutoffMs: number;

    switch (activeTimeframe) {
      case '1 Day':
        cutoffMs = now - 1 * 24 * 60 * 60 * 1000;
        break;
      case '1 Week':
        cutoffMs = now - 7 * 24 * 60 * 60 * 1000;
        break;
      case '1 Month':
        cutoffMs = now - 30 * 24 * 60 * 60 * 1000;
        break;
      case '3 Months':
        cutoffMs = now - 90 * 24 * 60 * 60 * 1000;
        break;
      case '6 Months':
        cutoffMs = now - 180 * 24 * 60 * 60 * 1000;
        break;
      case '1 Year':
        cutoffMs = now - 365 * 24 * 60 * 60 * 1000;
        break;
      default:
        return allPoints;
    }

    const filtered = allPoints.filter((pt) => pt.timestamp >= cutoffMs);

    // If filtered set has fewer than 2 points, include the closest baseline point to preserve continuity
    if (filtered.length < 2 && allPoints.length >= 2) {
      const priorPoints = allPoints.filter((pt) => pt.timestamp < cutoffMs);
      if (priorPoints.length > 0) {
        return [priorPoints[priorPoints.length - 1], ...filtered];
      }
      return allPoints.slice(-2);
    }

    return filtered;
  }, [allPoints, activeTimeframe]);

  // Subtitle formatting
  const portfolioSubtitle = useMemo(() => {
    if (selectedAccountId && selectedAccountId !== 'ALL' && selectedAccount) {
      const broker = selectedAccount.broker_name || 'MT5';
      const num = selectedAccount.account_number ? `•${selectedAccount.account_number.slice(-4)}` : '';
      const curr = selectedAccount.currency || 'USD';
      return `${broker} ${num} (${curr})`;
    }
    if (accountsCount > 0) {
      return `Consolidated MT5 Portfolio (${accountsCount} ${accountsCount === 1 ? 'Account' : 'Accounts'})`;
    }
    return 'Awaiting MT5 Terminal Connection';
  }, [selectedAccountId, selectedAccount, accountsCount]);

  // Format currency labels for Y-Axis matching Screenshot 2: $1,800, $1,200, $600, $0, $-600
  const formatYAxisTick = (val: number): string => {
    if (val === 0) return '$0';
    if (val < 0) {
      return `$-${Math.abs(val).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    }
    return `$${val.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  };

  // Format date labels for X-Axis matching Screenshot 2: 8/22, 9/14, 10/8, 11/6
  const formatXAxisTick = (ts: number): string => {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return `${d.getMonth() + 1}/${d.getDate()}`;
  };

  // Calculate distinct ticks for X-Axis to prevent overlap across devices
  const xAxisTicks = useMemo(() => {
    if (filteredData.length <= 1) return undefined;
    if (filteredData.length <= 5) {
      return filteredData.map((d) => d.timestamp);
    }
    const first = filteredData[0].timestamp;
    const last = filteredData[filteredData.length - 1].timestamp;
    const step = (last - first) / 4;
    return [
      first,
      Math.round(first + step),
      Math.round(first + step * 2),
      Math.round(first + step * 3),
      last
    ];
  }, [filteredData]);

  const hasData = filteredData.length > 0;

  return (
    <section
      aria-label="My PNL Trend Chart"
      className="framer-card bg-surface rounded-2xl p-5 sm:p-6 border border-border shadow-xs space-y-4 transition-all duration-200"
    >
      {/* 1. Header: Icon, Title, LIVE Status, and Subtitle */}
      <div className="flex items-start gap-3">
        {/* Unified Accent Icon Container */}
        <div className="w-11 h-11 rounded-xl bg-accent-tint text-primary flex items-center justify-center font-bold shrink-0 shadow-xs border border-accent-border/40">
          <TrendingUp className="w-5 h-5 stroke-[2.2]" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base sm:text-lg font-extrabold text-foreground tracking-tight">
              My PNL Trend
            </h2>

            {hasConnectedAccounts && (
              <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20 shadow-2xs select-none">
                <Radio className="w-2.5 h-2.5 animate-pulse text-rose-500 shrink-0" />
                <span>LIVE</span>
              </span>
            )}
          </div>

          <p className="text-xs text-muted-foreground mt-0.5 font-medium truncate">
            {portfolioSubtitle}
          </p>
        </div>
      </div>

      {/* 2. MT5 Balance Display Block */}
      <div className="pt-1">
        <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
          MT5 BALANCE
        </span>
        <div className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight font-sans mt-0.5 tabular-nums">
          {balanceInfo.formattedBalance}
        </div>
        <p className="text-[11px] text-muted-foreground font-medium mt-0.5">
          {balanceInfo.lastSyncLabel}
        </p>
      </div>

      {/* 3. Divider Line Across the Card */}
      <div className="w-full border-t border-border/70 my-2" />

      {/* 4. Controls: Mode Switcher (P&L / Equity) & Timeframe Pills Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-0.5">
        {/* P&L vs Equity Segmented Control */}
        <div className="inline-flex items-center p-1 rounded-xl bg-surface-secondary text-xs font-semibold w-fit border border-border/60">
          <button
            type="button"
            onClick={() => setChartMode('cumulative')}
            className={`px-3.5 py-1.5 rounded-lg transition-all duration-150 text-xs ${
              chartMode === 'cumulative'
                ? 'bg-surface text-foreground font-bold shadow-xs border border-border/40'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            P&L
          </button>
          <button
            type="button"
            onClick={() => setChartMode('equity')}
            className={`px-3.5 py-1.5 rounded-lg transition-all duration-150 text-xs ${
              chartMode === 'equity'
                ? 'bg-surface text-foreground font-bold shadow-xs border border-border/40'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Equity
          </button>
        </div>

        {/* Timeframe Period Pills Matching Target System */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 max-w-full">
          {TIMEFRAME_PERIODS.map((tf) => {
            const isActive = activeTimeframe === tf;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => setActiveTimeframe(tf)}
                className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-primary text-white font-bold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-surface-secondary'
                }`}
              >
                {tf}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Chart Visualization Area */}
      <div className="h-72 sm:h-80 md:h-[340px] w-full pt-2">
        {hasData ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={filteredData}
              margin={{ top: 18, right: 14, left: -6, bottom: 4 }}
            >
              <defs>
                {/* Elegant Brand Accent Gradient Fill */}
                <linearGradient id="pnlTrendAccentGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={theme === 'dark' ? '#3284FF' : '#0057B8'} stopOpacity={0.22} />
                  <stop offset="60%" stopColor={theme === 'dark' ? '#3284FF' : '#0057B8'} stopOpacity={0.06} />
                  <stop offset="100%" stopColor={theme === 'dark' ? '#3284FF' : '#0057B8'} stopOpacity={0.0} />
                </linearGradient>
              </defs>

              {/* Minimal Subtle Horizontal Gridlines */}
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke={theme === 'dark' ? '#202629' : '#DFE7E5'}
              />

              {/* Horizontal X-Axis: 8/22, 9/14, 10/8, 11/6 */}
              <XAxis
                dataKey="timestamp"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                ticks={xAxisTicks}
                tickFormatter={formatXAxisTick}
                tick={{
                  fontSize: 11,
                  fill: theme === 'dark' ? '#A6B2BD' : '#526579',
                  fontWeight: 500
                }}
                axisLine={false}
                tickLine={false}
                dy={8}
              />

              {/* Vertical Y-Axis: $1,800, $1,200, $600, $0, $-600 */}
              <YAxis
                orientation="left"
                domain={['auto', 'auto']}
                tickFormatter={formatYAxisTick}
                tick={{
                  fontSize: 11,
                  fill: theme === 'dark' ? '#A6B2BD' : '#526579',
                  fontWeight: 500
                }}
                axisLine={false}
                tickLine={false}
                width={52}
              />

              {/* Interactive Tooltip */}
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0].payload;
                  const val = Number(chartMode === 'cumulative' ? d.cumulativeProfit : d.equity) || 0;

                  return (
                    <div className="bg-surface border border-border p-3.5 rounded-2xl shadow-pop text-xs space-y-1.5 min-w-[160px]">
                      <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground font-medium">
                        <Calendar className="w-3 h-3 text-primary" />
                        <span>
                          {new Date(d.timestamp).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                      <div className="pt-0.5">
                        <span className="text-[10px] text-muted-foreground block font-semibold uppercase tracking-wider">
                          {chartMode === 'cumulative' ? 'Realized P&L' : 'Account Equity'}
                        </span>
                        <span
                          className={`text-sm font-extrabold font-mono tabular-nums ${
                            chartMode === 'equity'
                              ? 'text-foreground'
                              : getFinancialColorClass(val)
                          }`}
                        >
                          {chartMode === 'equity'
                            ? `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : formatSignedCurrency(val, '$')}
                        </span>
                      </div>
                      {d.symbol && (
                        <div className="text-[10px] text-muted-foreground pt-1.5 border-t border-border-subtle flex items-center justify-between">
                          <span>Trade #{d.tradeIndex}</span>
                          <span className="font-bold text-foreground font-mono">{d.symbol}</span>
                        </div>
                      )}
                    </div>
                  );
                }}
              />

              {/* Smooth Brand Accent Line with Gradient Fill and End Marker Dot */}
              <Area
                type="monotone"
                dataKey={chartMode === 'cumulative' ? 'cumulativeProfit' : 'equity'}
                stroke={theme === 'dark' ? '#3284FF' : '#0057B8'}
                strokeWidth={2.4}
                fillOpacity={1}
                fill="url(#pnlTrendAccentGradient)"
                isAnimationActive={true}
                dot={(props: any) => {
                  const { cx, cy, index } = props;
                  // Distinct brand dot marker on the latest point
                  if (index === filteredData.length - 1) {
                    const strokeColor = theme === 'dark' ? '#3284FF' : '#0057B8';
                    return (
                      <g key={`last-dot-marker-${index}`}>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={6}
                          fill={strokeColor}
                          fillOpacity={0.25}
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={3.8}
                          fill={strokeColor}
                          stroke={theme === 'dark' ? '#080A0B' : '#ffffff'}
                          strokeWidth={1.5}
                        />
                      </g>
                    );
                  }
                  return <React.Fragment key={`empty-dot-${index}`} />;
                }}
                activeDot={{
                  r: 5,
                  fill: theme === 'dark' ? '#3284FF' : '#0057B8',
                  stroke: theme === 'dark' ? '#080A0B' : '#ffffff',
                  strokeWidth: 2
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          /* Empty / Awaiting Connection State */
          <div className="h-full flex flex-col items-center justify-center text-center p-6 bg-surface-secondary/40 rounded-2xl border border-dashed border-border text-muted-foreground space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-accent-tint text-primary flex items-center justify-center">
              <BarChart3 className="w-6 h-6 stroke-[1.8]" />
            </div>
            <div>
              <p className="text-xs font-bold text-foreground">No Deal History Synchronized Yet</p>
              <p className="text-[11px] max-w-sm mt-1">
                Connect your MT5 terminal via the Companion Bridge to automatically stream executed trades and render your genuine P&L growth curve.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
