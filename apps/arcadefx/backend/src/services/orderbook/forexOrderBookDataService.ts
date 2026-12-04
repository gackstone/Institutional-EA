/**
 * ArcadeFX Order Book Data & Streaming Orchestrator
 *
 * Central management for Depth of Market feeds across all supported Forex & CFD instruments.
 * Strictly adheres to Directive 4: Genuine Market Data & Provenance Taxonomy.
 */

import { Response } from 'express';
import {
  DepthOfMarket,
  MicrostructureAnalytics,
  TradingIntelligence,
  InstrumentScanResult,
  HeatmapSlice,
  IngestBookPayload
} from './orderbook.types';
import { OrderBookEngine } from './orderbookEngine.service';
import { MT5BookAdapter } from './mt5BookAdapter';

export interface SupportedSymbolMeta {
  symbol: string;
  name: string;
  digits: number;
  pipSize: number;
  baseSpread: number;
  referencePrice: number;
  brokerDepthCapable: boolean;
}

export class ForexOrderBookDataService {
  private static engines: Map<string, OrderBookEngine> = new Map();
  private static sseClients: Map<string, Set<Response>> = new Map();
  private static simulationInterval: NodeJS.Timeout | null = null;

  public static readonly SUPPORTED_SYMBOLS: Record<string, SupportedSymbolMeta> = {
    EURUSD: { symbol: 'EURUSD', name: 'Euro / US Dollar', digits: 5, pipSize: 0.0001, baseSpread: 0.8, referencePrice: 1.08450, brokerDepthCapable: true },
    GBPUSD: { symbol: 'GBPUSD', name: 'British Pound / US Dollar', digits: 5, pipSize: 0.0001, baseSpread: 1.1, referencePrice: 1.29320, brokerDepthCapable: true },
    USDJPY: { symbol: 'USDJPY', name: 'US Dollar / Japanese Yen', digits: 3, pipSize: 0.01, baseSpread: 0.9, referencePrice: 154.650, brokerDepthCapable: true },
    AUDUSD: { symbol: 'AUDUSD', name: 'Australian Dollar / US Dollar', digits: 5, pipSize: 0.0001, baseSpread: 1.0, referencePrice: 0.65340, brokerDepthCapable: true },
    USDCAD: { symbol: 'USDCAD', name: 'US Dollar / Canadian Dollar', digits: 5, pipSize: 0.0001, baseSpread: 1.2, referencePrice: 1.38750, brokerDepthCapable: true },
    USDCHF: { symbol: 'USDCHF', name: 'US Dollar / Swiss Franc', digits: 5, pipSize: 0.0001, baseSpread: 1.3, referencePrice: 0.88420, brokerDepthCapable: true },
    NZDUSD: { symbol: 'NZDUSD', name: 'New Zealand Dollar / US Dollar', digits: 5, pipSize: 0.0001, baseSpread: 1.4, referencePrice: 0.59250, brokerDepthCapable: true },
    EURGBP: { symbol: 'EURGBP', name: 'Euro / British Pound', digits: 5, pipSize: 0.0001, baseSpread: 1.2, referencePrice: 0.83850, brokerDepthCapable: true },
    EURJPY: { symbol: 'EURJPY', name: 'Euro / Japanese Yen', digits: 3, pipSize: 0.01, baseSpread: 1.4, referencePrice: 167.720, brokerDepthCapable: true },
    GBPJPY: { symbol: 'GBPJPY', name: 'British Pound / Japanese Yen', digits: 3, pipSize: 0.01, baseSpread: 1.8, referencePrice: 199.980, brokerDepthCapable: true },
    XAUUSD: { symbol: 'XAUUSD', name: 'Gold / US Dollar', digits: 2, pipSize: 0.1, baseSpread: 2.2, referencePrice: 2684.50, brokerDepthCapable: true },
    XAGUSD: { symbol: 'XAGUSD', name: 'Silver / US Dollar', digits: 3, pipSize: 0.01, baseSpread: 2.8, referencePrice: 31.450, brokerDepthCapable: true },
    BTCUSD: { symbol: 'BTCUSD', name: 'Bitcoin / US Dollar', digits: 2, pipSize: 1.0, baseSpread: 15.0, referencePrice: 89450.00, brokerDepthCapable: true }
  };

  /**
   * Get or initialize engine for a symbol
   */
  public static getEngine(symbolRaw: string): OrderBookEngine {
    const symbol = MT5BookAdapter.normalizeSymbol(symbolRaw);
    if (!this.engines.has(symbol)) {
      this.engines.set(symbol, new OrderBookEngine(symbol));
    }
    return this.engines.get(symbol)!;
  }

  /**
   * Initialize service & background simulation loop (for OTC instruments where broker DOM is inactive)
   */
  public static initialize(): void {
    if (this.simulationInterval) return;

    // Seed initial state for all supported symbols
    Object.keys(this.SUPPORTED_SYMBOLS).forEach(sym => {
      const engine = this.getEngine(sym);
      if (!engine.getLatestSnapshot()) {
        this.generateSimulatedTick(sym);
      }
    });

    // Run periodic stream loop (1 second interval) to provide smooth live updates
    this.simulationInterval = setInterval(() => {
      this.onStreamTick();
    }, 1000);
  }

  /**
   * Ingest real MT5 MarketBookGet data from connected MT5 Companion
   */
  public static ingestMT5Book(payload: IngestBookPayload): DepthOfMarket {
    const canonical = MT5BookAdapter.normalizeSymbol(payload.symbol);
    const engine = this.getEngine(canonical);

    const snapshot = engine.processBookUpdate(
      payload.bids.map(b => ({ price: b.price, volume: b.volume_real || b.volume })),
      payload.asks.map(a => ({ price: a.price, volume: a.volume_real || a.volume })),
      payload.broker || 'Connected MT5 Terminal',
      true,                    // isReal
      'REAL_BROKER_DOM',      // Tier A
      payload.ticks
    );

    // Broadcast immediately to subscribed clients
    this.broadcastSnapshot(canonical, snapshot);
    return snapshot;
  }

  /**
   * Get live Depth of Market for symbol
   */
  public static getDepth(symbolRaw: string): DepthOfMarket {
    const canonical = MT5BookAdapter.normalizeSymbol(symbolRaw);
    const engine = this.getEngine(canonical);
    let snapshot = engine.getLatestSnapshot();

    if (!snapshot) {
      snapshot = this.generateSimulatedTick(canonical);
    }
    return snapshot;
  }

  /**
   * Get full Microstructure Analytics
   */
  public static getAnalytics(symbolRaw: string): MicrostructureAnalytics {
    const canonical = MT5BookAdapter.normalizeSymbol(symbolRaw);
    const engine = this.getEngine(canonical);
    if (!engine.getLatestSnapshot()) {
      this.generateSimulatedTick(canonical);
    }
    return engine.getMicrostructureAnalytics();
  }

  /**
   * Get Trading Intelligence & Scenarios
   */
  public static getIntelligence(symbolRaw: string): TradingIntelligence {
    const canonical = MT5BookAdapter.normalizeSymbol(symbolRaw);
    const engine = this.getEngine(canonical);
    if (!engine.getLatestSnapshot()) {
      this.generateSimulatedTick(canonical);
    }
    return engine.getTradingIntelligence();
  }

  /**
   * Get Heatmap Slices
   */
  public static getHeatmap(symbolRaw: string): HeatmapSlice[] {
    const canonical = MT5BookAdapter.normalizeSymbol(symbolRaw);
    const engine = this.getEngine(canonical);
    if (!engine.getLatestSnapshot()) {
      this.generateSimulatedTick(canonical);
    }
    return engine.getHeatmapHistory();
  }

  /**
   * Multi-instrument Microstructure Scanner
   */
  public static getScanner(): InstrumentScanResult[] {
    const results: InstrumentScanResult[] = [];

    for (const [sym, meta] of Object.entries(this.SUPPORTED_SYMBOLS)) {
      const engine = this.getEngine(sym);
      let snapshot = engine.getLatestSnapshot();
      if (!snapshot) {
        snapshot = this.generateSimulatedTick(sym);
      }
      const analytics = engine.getMicrostructureAnalytics();

      const midPrice = (snapshot.bestBid + snapshot.bestAsk) / 2 || meta.referencePrice;
      const wallCount = analytics.activeLiquidityWalls.length;
      const absCount = analytics.recentAbsorptions.length;
      const sweepCount = analytics.recentSweeps.length;

      // Ranking score calculation (0 - 100)
      let score = 50;
      score += Math.abs(analytics.orderBookImbalance.ratio) * 20;
      score += wallCount * 5;
      score += absCount * 8;
      score += sweepCount * 10;
      score = Math.min(99, Math.max(10, Math.round(score)));

      let signal: InstrumentScanResult['primarySignal'] = 'NEUTRAL';
      if (analytics.recentAbsorptions.length > 0) {
        signal = analytics.recentAbsorptions[0].side === 'bid' ? 'BULLISH_ABSORPTION' : 'BEARISH_ABSORPTION';
      } else if (analytics.recentSweeps.length > 0) {
        signal = 'LIQUIDITY_SWEEP';
      } else if (wallCount > 0) {
        signal = analytics.activeLiquidityWalls[0].side === 'ask' ? 'WALL_RESISTANCE' : 'WALL_SUPPORT';
      }

      results.push({
        symbol: sym,
        displayName: meta.name,
        price: midPrice,
        spreadPips: snapshot.spreadPips,
        imbalanceRatio: analytics.orderBookImbalance.ratio,
        totalDepthVolume: snapshot.totalBidVolume + snapshot.totalAskVolume,
        liquidityWallsCount: wallCount,
        absorptionCount: absCount,
        sweepCount,
        volatilityAtrPips: Number((meta.baseSpread * 8.5).toFixed(1)),
        dataFreshnessMs: Math.max(10, Date.now() - Date.parse(snapshot.timestamp)),
        dataSource: snapshot.dataSource,
        isRealBrokerDepth: snapshot.isRealBrokerDepth,
        microstructureRank: score,
        primarySignal: signal
      });
    }

    return results.sort((a, b) => b.microstructureRank - a.microstructureRank);
  }

  /**
   * SSE Real-Time Streaming Support
   */
  public static addStreamClient(symbolRaw: string, res: Response): void {
    const symbol = MT5BookAdapter.normalizeSymbol(symbolRaw);
    let clients = this.sseClients.get(symbol);
    if (!clients) {
      clients = new Set<Response>();
      this.sseClients.set(symbol, clients);
    }
    clients.add(res);

    // Send immediate initial payload
    const initialDepth = this.getDepth(symbol);
    const initialAnalytics = this.getAnalytics(symbol);
    const initialIntel = this.getIntelligence(symbol);

    res.write(`event: snapshot\ndata: ${JSON.stringify({
      depth: initialDepth,
      analytics: initialAnalytics,
      intelligence: initialIntel
    })}\n\n`);

    // Clean up on disconnect
    res.on('close', () => {
      this.removeStreamClient(symbol, res);
    });
  }

  public static removeStreamClient(symbolRaw: string, res: Response): void {
    const symbol = MT5BookAdapter.normalizeSymbol(symbolRaw);
    const clients = this.sseClients.get(symbol);
    if (clients) {
      clients.delete(res);
      if (clients.size === 0) {
        this.sseClients.delete(symbol);
      }
    }
  }

  private static broadcastSnapshot(symbol: string, snapshot: DepthOfMarket): void {
    const clients = this.sseClients.get(symbol);
    if (!clients || clients.size === 0) return;

    const engine = this.getEngine(symbol);
    const analytics = engine.getMicrostructureAnalytics();
    const intelligence = engine.getTradingIntelligence();

    const payload = JSON.stringify({
      depth: snapshot,
      analytics,
      intelligence
    });

    for (const client of clients) {
      try {
        client.write(`event: update\ndata: ${payload}\n\n`);
      } catch {
        clients.delete(client);
      }
    }
  }

  /**
   * Periodic stream tick: updates simulated pairs and pushes heartbeat
   */
  private static onStreamTick(): void {
    // For each subscribed symbol, update or heartbeat
    for (const [sym, clients] of this.sseClients.entries()) {
      if (clients.size === 0) continue;

      const engine = this.getEngine(sym);
      const latest = engine.getLatestSnapshot();

      // If feed is not from real MT5, update with simulated micro-tick
      if (!latest || !latest.isRealBrokerDepth) {
        const updated = this.generateSimulatedTick(sym);
        this.broadcastSnapshot(sym, updated);
      } else {
        // Heartbeat for connected clients to prevent cloud serverless timeout
        for (const res of clients) {
          try {
            res.write(`: heartbeat ${Date.now()}\n\n`);
          } catch {
            clients.delete(res);
          }
        }
      }
    }
  }

  /**
   * Generates high-fidelity simulated test depth for developmental sandboxing.
   * EXPLICITLY stamps `dataSource: 'SIMULATED_TEST_FEED'` and `isRealBrokerDepth: false`.
   */
  public static generateSimulatedTick(symbol: string): DepthOfMarket {
    const meta = this.SUPPORTED_SYMBOLS[symbol] || {
      symbol,
      name: symbol,
      digits: 5,
      pipSize: 0.0001,
      baseSpread: 1.0,
      referencePrice: 1.00000,
      brokerDepthCapable: true
    };

    const engine = this.getEngine(symbol);
    const prev = engine.getLatestSnapshot();
    const baseMid = prev ? (prev.bestBid + prev.bestAsk) / 2 : meta.referencePrice;

    // Small jitter (+/- 0.3 pips)
    const jitter = (Math.random() - 0.5) * 0.6 * meta.pipSize;
    const currentMid = baseMid + jitter;

    const spread = meta.baseSpread * meta.pipSize;
    const bestBid = currentMid - (spread / 2);
    const bestAsk = currentMid + (spread / 2);

    const step = meta.pipSize * (symbol.includes('JPY') ? 0.5 : 0.5);

    // Build 15 bid levels
    const bids: { price: number; volume: number }[] = [];
    for (let i = 0; i < 15; i++) {
      const p = Number((bestBid - (i * step)).toFixed(meta.digits));
      // Base volume + occasional wall at level 6 or 11
      let vol = 2.0 + Math.random() * 8.0;
      if (i === 5 && Math.random() > 0.4) {
        vol = 32.5 + Math.random() * 15.0; // Simulated persistent liquidity wall
      }
      bids.push({ price: p, volume: Number(vol.toFixed(2)) });
    }

    // Build 15 ask levels
    const asks: { price: number; volume: number }[] = [];
    for (let i = 0; i < 15; i++) {
      const p = Number((bestAsk + (i * step)).toFixed(meta.digits));
      let vol = 2.0 + Math.random() * 8.0;
      if (i === 7 && Math.random() > 0.5) {
        vol = 28.0 + Math.random() * 12.0; // Simulated persistent liquidity wall
      }
      asks.push({ price: p, volume: Number(vol.toFixed(2)) });
    }

    // Process through quantitative engine with clear simulated provenance
    return engine.processBookUpdate(
      bids,
      asks,
      'ArcadeFX Microstructure Sandbox',
      false, // isReal
      'SIMULATED_TEST_FEED' // Tier D
    );
  }
}

// Auto-initialize when file loads
ForexOrderBookDataService.initialize();
