import React, { useState, useEffect, useRef } from 'react';
import {
  Layers,
  Activity,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Search,
  Sliders,
  TrendingUp,
  TrendingDown,
  Info,
  CheckCircle2,
  Clock,
  Zap,
  BarChart2,
  AlertTriangle,
  Radio
} from 'lucide-react';

interface DepthLevel {
  price: number;
  volume: number;
  cumulativeVolume: number;
  percentOfDepth: number;
  isLiquidityWall?: boolean;
}

interface DOMData {
  symbol: string;
  timestamp: string;
  broker: string;
  isRealBrokerDepth: boolean;
  dataSource: string;
  feedStatus: string;
  bestBid: number;
  bestAsk: number;
  spreadPips: number;
  bids: DepthLevel[];
  asks: DepthLevel[];
  totalBidVolume: number;
  totalAskVolume: number;
  imbalanceRatio: number;
  depth5Imbalance: number;
  depth10Imbalance: number;
  pathOfLeastResistance: 'UP' | 'DOWN' | 'NEUTRAL';
}

const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export const OrderBookPage: React.FC = () => {
  const [symbol, setSymbol] = useState<string>('EURUSD');
  const [symbolsList, setSymbolsList] = useState<any[]>([]);
  const [dom, setDom] = useState<DOMData | null>(null);
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [intelligence, setIntelligence] = useState<any | null>(null);
  const [scanner, setScanner] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'book' | 'analytics' | 'scanner'>('book');
  const [loading, setLoading] = useState<boolean>(true);

  // Fetch symbol catalog
  useEffect(() => {
    async function loadSymbols() {
      try {
        const res = await fetch(`${API_BASE}/orderbook/symbols`);
        const json = await res.json();
        if (json.success) setSymbolsList(json.symbols);
      } catch (e) {
        // fallback
      }
    }
    loadSymbols();
  }, []);

  // Fetch depth & analytics
  const fetchOrderBookData = async (sym: string) => {
    try {
      const [resDepth, resAnalytics, resIntel, resScan] = await Promise.all([
        fetch(`${API_BASE}/orderbook/depth?symbol=${sym}`),
        fetch(`${API_BASE}/orderbook/analytics?symbol=${sym}`),
        fetch(`${API_BASE}/orderbook/intelligence?symbol=${sym}`),
        fetch(`${API_BASE}/orderbook/scanner`)
      ]);

      const dataDepth = await resDepth.json();
      const dataAnalytics = await resAnalytics.json();
      const dataIntel = await resIntel.json();
      const dataScan = await resScan.json();

      if (dataDepth.success) setDom(dataDepth.depth);
      if (dataAnalytics.success) setAnalytics(dataAnalytics.analytics);
      if (dataIntel.success) setIntelligence(dataIntel.intelligence);
      if (dataScan.success) setScanner(dataScan.rankings);
    } catch (err) {
      console.error('[OrderBookPage] Error fetching orderbook data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchOrderBookData(symbol);

    // Live refresh interval every 2.5 seconds
    const timer = setInterval(() => {
      fetchOrderBookData(symbol);
    }, 2500);

    return () => clearInterval(timer);
  }, [symbol]);

  const maxVolume = dom ? Math.max(...dom.bids.map(b => b.volume), ...dom.asks.map(a => a.volume), 1.0) : 1.0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-2 sm:px-4">
      {/* Top Header & Instrument Selection Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-surface border border-border shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-extrabold text-content-primary">
                Order Book &amp; Market Microstructure Intelligence
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                Institutional Depth
              </span>
            </div>
            <p className="text-xs text-content-secondary">
              Real-time Depth of Market (DOM), order-book imbalance velocity, absorption detection, and liquidity walls
            </p>
          </div>
        </div>

        {/* Instrument Selector */}
        <div className="flex items-center gap-2">
          <select
            value={symbol}
            onChange={e => setSymbol(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-surface-secondary border border-border text-xs font-mono font-bold text-content-primary outline-hidden"
          >
            {symbolsList.length > 0 ? (
              symbolsList.map(s => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name}
                </option>
              ))
            ) : (
              ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD'].map(s => (
                <option key={s} value={s}>{s}</option>
              ))
            )}
          </select>

          <button
            onClick={() => fetchOrderBookData(symbol)}
            className="p-2 rounded-xl bg-surface-secondary border border-border text-content-secondary hover:text-content-primary hover:bg-surface-hover transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Provenance & Market Status Ribbon (Directive 4 Compliance) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* Metric 1: Data Provenance Badge */}
        <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Data Provenance</span>
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                dom?.isRealBrokerDepth ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-xs font-bold font-mono text-content-primary">
              {dom?.isRealBrokerDepth ? 'REAL BROKER DOM' : 'SIMULATED SANDBOX'}
            </span>
          </div>
          <span className="text-[10px] text-content-muted block truncate">Source: {dom?.broker || 'Initializing'}</span>
        </div>

        {/* Metric 2: Best Bid / Ask & Spread */}
        <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Touch Quote &amp; Spread</span>
          <div className="text-xs font-mono font-bold text-content-primary">
            {dom ? `${dom.bestBid.toFixed(symbol.includes('JPY') ? 3 : 5)} / ${dom.bestAsk.toFixed(symbol.includes('JPY') ? 3 : 5)}` : '—'}
          </div>
          <span className="text-[10px] text-primary font-bold block">Spread: {dom?.spreadPips || 0} pips</span>
        </div>

        {/* Metric 3: Order Book Imbalance (OBI) */}
        <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Order Book Imbalance (OBI)</span>
          <div
            className={`text-xs font-mono font-bold ${
              (dom?.imbalanceRatio || 0) > 0 ? 'text-profit' : (dom?.imbalanceRatio || 0) < 0 ? 'text-loss' : 'text-content-primary'
            }`}
          >
            {dom ? `${(dom.imbalanceRatio * 100).toFixed(1)}%` : '0.0%'}
          </div>
          <span className="text-[10px] text-content-muted block">
            Bias: <strong className="text-content-primary">{analytics?.orderBookImbalance?.sentiment || 'NEUTRAL'}</strong>
          </span>
        </div>

        {/* Metric 4: Path of Least Resistance */}
        <div className="p-3.5 rounded-xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Path of Least Resistance</span>
          <div className="flex items-center gap-1.5 text-xs font-bold font-mono">
            {dom?.pathOfLeastResistance === 'UP' ? (
              <span className="text-profit flex items-center gap-1">
                <ArrowUpRight className="w-4 h-4" /> UPWARD (Stronger Bids)
              </span>
            ) : dom?.pathOfLeastResistance === 'DOWN' ? (
              <span className="text-loss flex items-center gap-1">
                <ArrowDownRight className="w-4 h-4" /> DOWNWARD (Heavy Asks)
              </span>
            ) : (
              <span className="text-content-secondary">NEUTRAL / BALANCED</span>
            )}
          </div>
          <span className="text-[10px] text-content-muted block">Depth 5 Ratio: {((dom?.depth5Imbalance || 0) * 100).toFixed(1)}%</span>
        </div>
      </div>

      {/* Main View Tabs */}
      <div className="flex border-b border-border space-x-2">
        {[
          { id: 'book', label: 'Live Depth Ladder & Walls', icon: Layers },
          { id: 'analytics', label: 'Order Flow & Microstructure', icon: Activity },
          { id: 'scanner', label: 'Multi-Instrument Scanner', icon: BarChart2 }
        ].map(t => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`px-4 py-2.5 rounded-t-xl text-xs font-bold flex items-center gap-2 border-b-2 transition-all ${
                active
                  ? 'border-primary text-primary bg-primary/5'
                  : 'border-transparent text-content-muted hover:text-content-primary'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE DEPTH LADDER & WALLS */}
      {activeTab === 'book' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Depth Ladder: Asks & Bids */}
          <div className="lg:col-span-2 p-5 rounded-2xl bg-surface border border-border space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-extrabold text-content-primary">Depth of Market (DOM) Ladder</h3>
                <span className="text-[10px] text-content-muted font-mono">15 Levels Bid &amp; Ask</span>
              </div>
              <div className="text-xs font-mono text-content-secondary flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-loss/80" /> Asks: {dom?.totalAskVolume.toFixed(1)}
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-profit/80" /> Bids: {dom?.totalBidVolume.toFixed(1)}
                </span>
              </div>
            </div>

            {/* Side-by-Side Depth Ladder Table */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Asks (Sell Side) */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-loss block px-1">
                  Ask Depth (Sell Limit Orders)
                </span>
                <div className="divide-y divide-border/40 text-xs font-mono">
                  {dom?.asks.slice(0, 12).map((a, i) => (
                    <div key={i} className="relative py-1 px-2 flex items-center justify-between overflow-hidden">
                      {/* Depth Bar Fill */}
                      <div
                        className="absolute right-0 top-0 bottom-0 bg-loss/15 pointer-events-none transition-all duration-300"
                        style={{ width: `${(a.volume / maxVolume) * 100}%` }}
                      />
                      <span className="relative z-10 text-loss font-semibold">
                        {a.price.toFixed(symbol.includes('JPY') ? 3 : 5)}
                      </span>
                      <div className="relative z-10 flex items-center gap-2">
                        {a.isLiquidityWall && (
                          <span className="text-[9px] font-bold px-1 rounded-sm bg-loss text-white uppercase">
                            WALL
                          </span>
                        )}
                        <span className="text-content-primary font-bold">{a.volume.toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bids (Buy Side) */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-profit block px-1">
                  Bid Depth (Buy Limit Orders)
                </span>
                <div className="divide-y divide-border/40 text-xs font-mono">
                  {dom?.bids.slice(0, 12).map((b, i) => (
                    <div key={i} className="relative py-1 px-2 flex items-center justify-between overflow-hidden">
                      {/* Depth Bar Fill */}
                      <div
                        className="absolute left-0 top-0 bottom-0 bg-profit/15 pointer-events-none transition-all duration-300"
                        style={{ width: `${(b.volume / maxVolume) * 100}%` }}
                      />
                      <span className="relative z-10 text-profit font-semibold">
                        {b.price.toFixed(symbol.includes('JPY') ? 3 : 5)}
                      </span>
                      <div className="relative z-10 flex items-center gap-2">
                        {b.isLiquidityWall && (
                          <span className="text-[9px] font-bold px-1 rounded-sm bg-profit text-white uppercase">
                            WALL
                          </span>
                        )}
                        <span className="text-content-primary font-bold">{b.volume.toFixed(2)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Rail: Active Liquidity Walls with Persistence */}
          <div className="p-5 rounded-2xl bg-surface border border-border space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-content-primary">Active Liquidity Walls</h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface-secondary text-content-muted">
                &ge; 2.5x Median
              </span>
            </div>

            <div className="space-y-3">
              {analytics?.activeLiquidityWalls && analytics.activeLiquidityWalls.length > 0 ? (
                analytics.activeLiquidityWalls.map((w: any) => (
                  <div
                    key={w.id}
                    className="p-3 rounded-xl bg-surface-secondary/70 border border-border text-xs font-mono space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className={`font-bold ${w.side === 'bid' ? 'text-profit' : 'text-loss'}`}>
                        {w.side.toUpperCase()} WALL @ {w.price.toFixed(symbol.includes('JPY') ? 3 : 5)}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-sm bg-surface border border-border">
                        {w.persistenceSeconds}s Persistent
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-content-secondary text-[11px]">
                      <span>Volume: <strong className="text-content-primary">{w.volume.toFixed(1)} lots</strong></span>
                      <span>Distance: {w.distancePips} pips</span>
                    </div>
                    <div className="text-[10px] text-content-muted">
                      Relative multiplier: {w.relativeMultiplier}x standard level liquidity
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-xs text-content-muted">
                  No abnormal liquidity walls currently detected near the touch.
                </div>
              )}
            </div>

            {/* Trading Scenarios & Invalidation */}
            {intelligence && (
              <div className="pt-3 border-t border-border space-y-2.5">
                <span className="text-xs font-extrabold text-content-primary block">
                  Market Bias &amp; Invalidation Scenarios
                </span>
                <p className="text-[11px] text-content-secondary leading-relaxed">
                  {intelligence.biasRationale}
                </p>

                <div className="p-3 rounded-xl bg-profit/10 border border-profit/20 text-[11px] space-y-1">
                  <span className="font-bold text-profit block">Bullish Scenario</span>
                  <div className="text-content-secondary">{intelligence.scenarios.bullish.trigger}</div>
                  <div className="text-content-muted text-[10px]">
                    Invalidation: {intelligence.scenarios.bullish.invalidation}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-loss/10 border border-loss/20 text-[11px] space-y-1">
                  <span className="font-bold text-loss block">Bearish Scenario</span>
                  <div className="text-content-secondary">{intelligence.scenarios.bearish.trigger}</div>
                  <div className="text-content-muted text-[10px]">
                    Invalidation: {intelligence.scenarios.bearish.invalidation}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ORDER FLOW & MICROSTRUCTURE */}
      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Absorptions */}
          <div className="p-5 rounded-2xl bg-surface border border-border space-y-3">
            <h3 className="text-sm font-extrabold text-content-primary">Absorption Observations</h3>
            <p className="text-xs text-content-secondary">
              High aggressive effort with limited price displacement. Differentiates confirmed vs inferred absorption.
            </p>
            <div className="space-y-2.5">
              {analytics?.recentAbsorptions && analytics.recentAbsorptions.length > 0 ? (
                analytics.recentAbsorptions.map((a: any) => (
                  <div key={a.id} className="p-3 rounded-xl bg-surface-secondary border border-border text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className={`font-bold ${a.side === 'bid' ? 'text-profit' : 'text-loss'}`}>
                        {a.side === 'bid' ? 'BUYERS ABSORBING' : 'SELLERS ABSORBING'} @ {a.price}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                        Score: {a.confidenceScore}%
                      </span>
                    </div>
                    <div className="text-[11px] text-content-secondary">{a.details?.notes}</div>
                  </div>
                ))
              ) : (
                <div className="py-6 text-center text-xs text-content-muted">
                  No active absorption events detected in recent volume prints.
                </div>
              )}
            </div>
          </div>

          {/* Sweeps */}
          <div className="p-5 rounded-2xl bg-surface border border-border space-y-3">
            <h3 className="text-sm font-extrabold text-content-primary">Liquidity Sweeps</h3>
            <p className="text-xs text-content-secondary">
              Rapid multi-level liquidity consumption vs order cancellation voids.
            </p>
            <div className="space-y-2.5">
              {analytics?.recentSweeps && analytics.recentSweeps.length > 0 ? (
                analytics.recentSweeps.map((s: any) => (
                  <div key={s.id} className="p-3 rounded-xl bg-surface-secondary border border-border text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-content-primary">
                        {s.sweepType} ({s.levelsSwept} Levels)
                      </span>
                      <span className="text-[10px] font-mono text-content-muted">
                        {s.displacementPips} pips in {s.durationMs}ms
                      </span>
                    </div>
                    <div className="text-[11px] text-content-secondary font-mono">
                      Range: {s.startPrice} &rarr; {s.endPrice} (Total Vol: {s.totalVolumeSwept.toFixed(1)})
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-6 text-center text-xs text-content-muted">
                  No multi-level book sweeps detected recently.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SCANNER */}
      {activeTab === 'scanner' && (
        <div className="p-5 rounded-2xl bg-surface border border-border space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-content-primary">Microstructure Instrument Scanner</h3>
              <p className="text-xs text-content-secondary">
                Ranks all available Forex &amp; CFD pairs by order-book imbalance, liquidity walls, and absorption intensity
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-content-muted font-bold text-[10px] uppercase tracking-wider">
                  <th className="py-2.5 px-3">Symbol</th>
                  <th className="py-2.5 px-3">Mid Price</th>
                  <th className="py-2.5 px-3">Spread</th>
                  <th className="py-2.5 px-3">Imbalance (OBI)</th>
                  <th className="py-2.5 px-3">Walls</th>
                  <th className="py-2.5 px-3">Primary Signal</th>
                  <th className="py-2.5 px-3">Microstructure Rank</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {scanner.map((sc: any) => (
                  <tr key={sc.symbol} className="hover:bg-surface-secondary/40 transition-colors">
                    <td className="py-2.5 px-3 font-bold text-content-primary">{sc.symbol}</td>
                    <td className="py-2.5 px-3">{sc.price.toFixed(sc.symbol.includes('JPY') ? 3 : 5)}</td>
                    <td className="py-2.5 px-3">{sc.spreadPips} pips</td>
                    <td className={`py-2.5 px-3 font-bold ${sc.imbalanceRatio > 0 ? 'text-profit' : 'text-loss'}`}>
                      {(sc.imbalanceRatio * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3">{sc.liquidityWallsCount}</td>
                    <td className="py-2.5 px-3">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-surface border border-border">
                        {sc.primarySignal}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-primary">{sc.microstructureRank}/100</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => {
                          setSymbol(sc.symbol);
                          setActiveTab('book');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary text-primary hover:text-white font-bold text-[11px] transition-colors"
                      >
                        Inspect Book
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderBookPage;
