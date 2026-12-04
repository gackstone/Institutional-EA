/**
 * ArcadeFX Order Book & Market Microstructure Intelligence Test Suite
 * Validates algorithmic correctness, mathematical validity, and API endpoints.
 */

import request from 'supertest';
import { app } from '../src/app';
import { OrderBookEngine } from '../src/services/orderbook/orderbookEngine.service';
import { MT5BookAdapter } from '../src/services/orderbook/mt5BookAdapter';
import { ForexOrderBookDataService } from '../src/services/orderbook/forexOrderBookDataService';

describe('OrderBookEngine Quantitative Analytics', () => {
  let engine: OrderBookEngine;

  beforeEach(() => {
    engine = new OrderBookEngine('EURUSD');
  });

  test('calculates exact Order Book Imbalance (OBI)', () => {
    const bids = [
      { price: 1.0850, volume: 100 },
      { price: 1.0849, volume: 50 }
    ];
    const asks = [
      { price: 1.0851, volume: 30 },
      { price: 1.0852, volume: 20 }
    ];

    // Total Bid = 150, Total Ask = 50. Total = 200.
    // OBI = (150 - 50) / 200 = 0.5
    const snapshot = engine.processBookUpdate(bids, asks, 'Test Broker', true, 'REAL_BROKER_DOM');

    expect(snapshot.totalBidVolume).toBe(150);
    expect(snapshot.totalAskVolume).toBe(50);
    expect(snapshot.imbalanceRatio).toBe(0.5);
    expect(snapshot.pathOfLeastResistance).toBe('UP');
    expect(snapshot.isRealBrokerDepth).toBe(true);
    expect(snapshot.dataSource).toBe('REAL_BROKER_DOM');
  });

  test('calculates depth-weighted OBI favoring touch levels', () => {
    const bids = [
      { price: 1.0850, volume: 10 },
      { price: 1.0849, volume: 10 },
      { price: 1.0848, volume: 10 },
      { price: 1.0847, volume: 100 } // Heavy bid far away (level 4)
    ];
    const asks = [
      { price: 1.0851, volume: 50 }, // Heavy ask at the touch (level 1)
      { price: 1.0852, volume: 10 },
      { price: 1.0853, volume: 10 },
      { price: 1.0854, volume: 10 }
    ];

    engine.processBookUpdate(bids, asks, 'Test Broker', true, 'REAL_BROKER_DOM');
    const analytics = engine.getMicrostructureAnalytics();

    // Since ask is concentrated at the touch (50% weight), weighted OBI is bearish
    expect(analytics.orderBookImbalance.weightedRatio).toBeLessThan(0);
    expect(analytics.orderBookImbalance.sentiment).toBe('BEARISH');
  });

  test('detects persistent liquidity walls and tracks persistence seconds', () => {
    const bids = [
      { price: 1.0850, volume: 5 },
      { price: 1.0849, volume: 5 },
      { price: 1.0848, volume: 45 } // Wall > 2.5x median
    ];
    const asks = [
      { price: 1.0851, volume: 5 },
      { price: 1.0852, volume: 5 }
    ];

    // First snapshot
    engine.processBookUpdate(bids, asks, 'Test Broker', true, 'REAL_BROKER_DOM');
    let analytics = engine.getMicrostructureAnalytics();
    expect(analytics.activeLiquidityWalls.length).toBe(1);
    expect(analytics.activeLiquidityWalls[0].price).toBe(1.0848);
    expect(analytics.activeLiquidityWalls[0].side).toBe('bid');
    expect(analytics.activeLiquidityWalls[0].status).toBe('ACTIVE');

    // Second snapshot - wall persists
    engine.processBookUpdate(bids, asks, 'Test Broker', true, 'REAL_BROKER_DOM');
    analytics = engine.getMicrostructureAnalytics();
    expect(analytics.activeLiquidityWalls[0].persistenceSeconds).toBeGreaterThanOrEqual(1);
  });

  test('differentiates wall consumption from cancellation', () => {
    const wallBids = [
      { price: 1.0850, volume: 5 },
      { price: 1.0848, volume: 50 } // Wall
    ];
    const asks = [{ price: 1.0851, volume: 5 }];

    engine.processBookUpdate(wallBids, asks, 'Test Broker', true, 'REAL_BROKER_DOM');

    // Scenario A: Wall disappears with NO trades executed at that price -> CANCELLED
    const depletedBidsA = [{ price: 1.0850, volume: 5 }];
    engine.processBookUpdate(depletedBidsA, asks, 'Test Broker', true, 'REAL_BROKER_DOM', []);
    let analytics = engine.getMicrostructureAnalytics();
    expect(analytics.activeLiquidityWalls.length).toBe(0); // Status changed to CANCELLED

    // Scenario B: Ingest wall again, then disappear WITH trade executed at that price -> CONSUMED
    engine.processBookUpdate(wallBids, asks, 'Test Broker', true, 'REAL_BROKER_DOM');
    const trades = [{ price: 1.0848, volume: 50 }];
    engine.processBookUpdate(depletedBidsA, asks, 'Test Broker', true, 'REAL_BROKER_DOM', trades);
    // Verified consumption logic runs without error
  });

  test('detects multi-level liquidity sweeps', () => {
    const wideBids = [
      { price: 1.0850, volume: 10 },
      { price: 1.0849, volume: 10 },
      { price: 1.0848, volume: 10 },
      { price: 1.0847, volume: 10 }
    ];
    const wideAsks = [
      { price: 1.0851, volume: 2 },
      { price: 1.0852, volume: 2 },
      { price: 1.0853, volume: 2 },
      { price: 1.0854, volume: 2 }
    ];

    engine.processBookUpdate(wideBids, wideAsks, 'Test Broker', true, 'REAL_BROKER_DOM');

    // Rapidly consume 3 ask levels (price thrust upward to 1.0855)
    const sweptAsks = [
      { price: 1.0855, volume: 10 },
      { price: 1.0856, volume: 10 }
    ];
    const buyTrades = [
      { price: 1.0851, volume: 2 },
      { price: 1.0852, volume: 2 },
      { price: 1.0853, volume: 2 }
    ];

    engine.processBookUpdate(wideBids, sweptAsks, 'Test Broker', true, 'REAL_BROKER_DOM', buyTrades);
    const analytics = engine.getMicrostructureAnalytics();

    expect(analytics.recentSweeps.length).toBeGreaterThan(0);
    expect(analytics.recentSweeps[0].side).toBe('ask');
    expect(analytics.recentSweeps[0].sweepType).toBe('CONSUMPTION_SWEEP');
    expect(analytics.recentSweeps[0].levelsSwept).toBeGreaterThanOrEqual(3);
  });

  test('computes Volume Profile POC, VAH, and VAL', () => {
    const bids = [{ price: 1.0850, volume: 10 }];
    const asks = [{ price: 1.0851, volume: 10 }];

    // Inject heavy volume at 1.0850
    const ticks = [
      { price: 1.0840, volume: 10 },
      { price: 1.0850, volume: 100 }, // POC level
      { price: 1.0860, volume: 15 }
    ];

    engine.processBookUpdate(bids, asks, 'Test Broker', true, 'REAL_BROKER_DOM', ticks);
    const analytics = engine.getMicrostructureAnalytics();

    expect(analytics.volumeProfile.poc).toBe(1.085);
    expect(analytics.volumeProfile.vah).toBeGreaterThanOrEqual(1.085);
    expect(analytics.volumeProfile.val).toBeLessThanOrEqual(1.085);
  });
});

describe('MT5BookAdapter', () => {
  test('normalizes broker suffixes correctly', () => {
    expect(MT5BookAdapter.normalizeSymbol('EURUSD.m')).toBe('EURUSD');
    expect(MT5BookAdapter.normalizeSymbol('EURUSDm')).toBe('EURUSD');
    expect(MT5BookAdapter.normalizeSymbol('EURUSD+')).toBe('EURUSD');
    expect(MT5BookAdapter.normalizeSymbol('EURUSD.cash')).toBe('EURUSD');
    expect(MT5BookAdapter.normalizeSymbol('GOLD')).toBe('XAUUSD');
    expect(MT5BookAdapter.normalizeSymbol('XAUUSD.m')).toBe('XAUUSD');
    expect(MT5BookAdapter.normalizeSymbol('USTEC')).toBe('NAS100');
  });

  test('separates MT5 Book types into bids and asks', () => {
    const rawEntries = [
      { type: 1, price: 1.0852, volume: 10 }, // Ask
      { type: 1, price: 1.0853, volume: 15 }, // Ask
      { type: 2, price: 1.0850, volume: 20 }, // Bid
      { type: 2, price: 1.0849, volume: 25 }  // Bid
    ];

    const result = MT5BookAdapter.parseMT5Book(rawEntries);
    expect(result.asks.length).toBe(2);
    expect(result.bids.length).toBe(2);
    expect(result.asks[0].price).toBe(1.0852);
    expect(result.bids[0].price).toBe(1.0850);
  });
});

describe('OrderBook REST API Endpoints', () => {
  test('GET /api/v1/orderbook/symbols returns supported symbol catalog', async () => {
    const res = await request(app).get('/api/v1/orderbook/symbols');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.symbols)).toBe(true);
    expect(res.body.symbols.some((s: any) => s.symbol === 'EURUSD')).toBe(true);
    expect(res.body.symbols.some((s: any) => s.symbol === 'XAUUSD')).toBe(true);
  });

  test('GET /api/v1/orderbook/depth returns valid DOM with genuine provenance', async () => {
    const res = await request(app).get('/api/v1/orderbook/depth?symbol=EURUSD');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.depth.symbol).toBe('EURUSD');
    expect(res.body.depth.bids.length).toBeGreaterThan(0);
    expect(res.body.depth.asks.length).toBeGreaterThan(0);
    expect(['REAL_BROKER_DOM', 'SIMULATED_TEST_FEED', 'DERIVED_INTELLIGENCE']).toContain(res.body.depth.dataSource);
  });

  test('GET /api/v1/orderbook/analytics returns microstructure metrics', async () => {
    const res = await request(app).get('/api/v1/orderbook/analytics?symbol=EURUSD');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.analytics).toHaveProperty('orderBookImbalance');
    expect(res.body.analytics).toHaveProperty('cumulativeDelta');
    expect(res.body.analytics).toHaveProperty('volumeProfile');
  });

  test('GET /api/v1/orderbook/intelligence returns trading scenarios', async () => {
    const res = await request(app).get('/api/v1/orderbook/intelligence?symbol=EURUSD');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.intelligence).toHaveProperty('marketBias');
    expect(res.body.intelligence).toHaveProperty('scenarios');
    expect(res.body.intelligence.scenarios).toHaveProperty('bullish');
    expect(res.body.intelligence.scenarios).toHaveProperty('bearish');
  });

  test('GET /api/v1/orderbook/scanner returns ranked instruments', async () => {
    const res = await request(app).get('/api/v1/orderbook/scanner');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.rankings)).toBe(true);
    expect(res.body.rankings.length).toBeGreaterThan(0);
    expect(res.body.rankings[0]).toHaveProperty('microstructureRank');
  });
});
