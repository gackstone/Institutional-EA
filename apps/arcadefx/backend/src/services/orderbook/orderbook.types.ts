/**
 * ArcadeFX Order Book & Market Microstructure Intelligence Types
 * Strict compliance with Directive 4: Genuine Market Data & Provenance Taxonomy.
 */

export type OrderBookDataSource =
  | 'REAL_BROKER_DOM'       // A: Actual bid/ask limit-order depth from connected broker/LP
  | 'EXECUTED_TRADE_DATA'   // B: Actual reported trades with volume & aggressor side
  | 'DERIVED_INTELLIGENCE'  // C: Calculated indicators (imbalance, absorption, sweeps, POC/VAH/VAL)
  | 'SIMULATED_TEST_FEED'   // D: Artificially generated data for interface demo/testing
  | 'UNAVAILABLE';          // Feed disconnected or symbol depth unsupported by broker

export interface MarketDepthLevel {
  price: number;
  volume: number;
  ordersCount?: number;
  cumulativeVolume: number;
  percentOfDepth: number;
  isLiquidityWall?: boolean;
}

export interface DepthOfMarket {
  symbol: string;
  timestamp: string;
  broker: string;
  isRealBrokerDepth: boolean;
  dataSource: OrderBookDataSource;
  feedStatus: 'CONNECTED' | 'STALE' | 'DISCONNECTED' | 'UNSUPPORTED';
  bestBid: number;
  bestAsk: number;
  spread: number;
  spreadPips: number;
  bids: MarketDepthLevel[];
  asks: MarketDepthLevel[];
  totalBidVolume: number;
  totalAskVolume: number;
  imbalanceRatio: number; // OBI: (Bid - Ask) / (Bid + Ask) -> range [-1, +1]
  depth5Imbalance: number;
  depth10Imbalance: number;
  pathOfLeastResistance: 'UP' | 'DOWN' | 'NEUTRAL';
}

export interface LiquidityWall {
  id: string;
  price: number;
  side: 'bid' | 'ask';
  volume: number;
  relativeMultiplier: number;
  distancePips: number;
  firstDetectedAt: string;
  lastSeenAt: string;
  persistenceSeconds: number;
  status: 'ACTIVE' | 'DECAYING' | 'CONSUMED' | 'CANCELLED';
}

export interface AbsorptionEvent {
  id: string;
  timestamp: string;
  price: number;
  side: 'bid' | 'ask';
  aggressiveVolume: number;
  priceDisplacementPips: number;
  attempts: number;
  absorptionType: 'CONFIRMED_ABSORPTION' | 'INFERRED_ABSORPTION';
  confidenceScore: number; // 0 - 100
  details: {
    delta?: number;
    candleClose?: 'bullish' | 'bearish' | 'neutral';
    notes: string;
  };
}

export interface LiquiditySweepEvent {
  id: string;
  timestamp: string;
  startPrice: number;
  endPrice: number;
  side: 'bid' | 'ask';
  levelsSwept: number;
  totalVolumeSwept: number;
  durationMs: number;
  displacementPips: number;
  sweepType: 'CONSUMPTION_SWEEP' | 'CANCELLATION_VOID';
  postSweepBehavior: 'REVERSAL' | 'CONTINUATION' | 'PENDING';
  confidenceScore: number; // 0 - 100
}

export interface MicrostructureAnalytics {
  symbol: string;
  timestamp: string;
  dataSource: OrderBookDataSource;
  isRealBrokerDepth: boolean;
  orderBookImbalance: {
    ratio: number;           // Standard OBI
    weightedRatio: number;   // Depth-weighted OBI
    velocity: number;        // Rate of change over last 10 snapshots
    sentiment: 'STRONG_BULLISH' | 'BULLISH' | 'NEUTRAL' | 'BEARISH' | 'STRONG_BEARISH';
  };
  cumulativeDelta: {
    value: number;
    trend: 'INCREASING' | 'DECREASING' | 'NEUTRAL';
    isRealDelta: boolean;    // true only if broker provides executed trade aggressor flags
    divergence: 'BULLISH_DIVERGENCE' | 'BEARISH_DIVERGENCE' | 'NONE';
  };
  volumeProfile: {
    poc: number;             // Point of Control
    vah: number;             // Value Area High (68%)
    val: number;             // Value Area Low (68%)
    lvnLevels: number[];     // Low Volume Nodes
    hvnLevels: number[];     // High Volume Nodes
  };
  activeLiquidityWalls: LiquidityWall[];
  recentSweeps: LiquiditySweepEvent[];
  recentAbsorptions: AbsorptionEvent[];
  initiativeActivity: {
    detected: boolean;
    direction: 'BUY' | 'SELL' | 'NONE';
    intensity: number;       // 0 - 100
  };
  exhaustionActivity: {
    detected: boolean;
    direction: 'BUY' | 'SELL' | 'NONE';
    probability: number;     // 0 - 100
  };
}

export interface TradingScenario {
  trigger: string;
  target: number;
  invalidation: string;
  riskRewardEstimate: string;
}

export interface TradingIntelligence {
  symbol: string;
  timestamp: string;
  marketBias: 'STRONG_BULLISH' | 'BULLISH' | 'NEUTRAL' | 'BEARISH' | 'STRONG_BEARISH';
  biasRationale: string;
  keySupportLevels: number[];
  keyResistanceLevels: number[];
  buyingPressureScore: number;  // 0 - 100
  sellingPressureScore: number; // 0 - 100
  scenarios: {
    bullish: TradingScenario;
    bearish: TradingScenario;
  };
  telemetry: {
    broker: string;
    feedStatus: 'CONNECTED' | 'STALE' | 'DISCONNECTED' | 'UNSUPPORTED';
    dataSource: OrderBookDataSource;
    isRealBrokerDepth: boolean;
    lastUpdate: string;
    feedLatencyMs: number;
  };
}

export interface HeatmapSlice {
  timestamp: number;
  levels: {
    price: number;
    volume: number;
    side: 'bid' | 'ask';
    intensity: number; // 0 to 1
  }[];
}

export interface InstrumentScanResult {
  symbol: string;
  displayName: string;
  price: number;
  spreadPips: number;
  imbalanceRatio: number;
  totalDepthVolume: number;
  liquidityWallsCount: number;
  absorptionCount: number;
  sweepCount: number;
  volatilityAtrPips: number;
  dataFreshnessMs: number;
  dataSource: OrderBookDataSource;
  isRealBrokerDepth: boolean;
  microstructureRank: number; // Score 0 - 100
  primarySignal: 'BULLISH_ABSORPTION' | 'BEARISH_ABSORPTION' | 'LIQUIDITY_SWEEP' | 'WALL_RESISTANCE' | 'WALL_SUPPORT' | 'NEUTRAL';
}

export interface IngestBookPayload {
  symbol: string;
  broker: string;
  timestamp?: number;
  bids: { price: number; volume: number; volume_real?: number }[];
  asks: { price: number; volume: number; volume_real?: number }[];
  ticks?: {
    price: number;
    volume: number;
    flags?: number;
    timestamp?: number;
  }[];
}
