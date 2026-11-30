import test from "node:test";
import assert from "node:assert/strict";
import {
  AccountStateSchema,
  PositionSchema,
  TradeDealSchema,
  SmcZoneSchema,
  KpiSummarySchema,
  PairingQrPayloadSchema,
  DeviceTokenPayloadSchema,
  TelemetrySnapshotSchema,
  assertReadOnlyScope,
  assertOperationPermitted,
  FORBIDDEN_OPERATIONS,
  MOBILE_SYNC_SCHEMA_VERSION,
  MobileStatusSchema,
  MobilePairingQrPayloadSchema,
  MobileTradesPageSchema,
  MobileOrdersResponseSchema,
  MobileDrawingsResponseSchema,
  checkSyncSchemaCompatibility,
  normalizeDrawingsCounts,
  assertMobileHttpReadOnly,
} from "../src/index.ts";

test("AccountStateSchema validates valid account and rejects negative balance", () => {
  const valid = {
    balance: 10500.5,
    equity: 10620.0,
    margin: 500,
    freeMargin: 10120,
    currency: "USD",
    leverage: 100,
    serverTime: 1763800000,
    accountNumber: "123456",
    syncedAt: new Date().toISOString(),
    isLive: false,
  };
  const parsed = AccountStateSchema.parse(valid);
  assert.equal(parsed.balance, 10500.5);

  assert.throws(() => {
    AccountStateSchema.parse({ ...valid, balance: -10 });
  });
});

test("PositionSchema validates positions and rejects invalid type", () => {
  const valid = {
    ticket: 99120,
    symbol: "XAUUSD",
    type: "BUY",
    volume: 0.1,
    openPrice: 2650.5,
    currentPrice: 2655.0,
    sl: 2640.0,
    tp: 2670.0,
    profit: 45.0,
    swap: -0.5,
    openTime: 1763800000,
  };
  const parsed = PositionSchema.parse(valid);
  assert.equal(parsed.symbol, "XAUUSD");

  assert.throws(() => {
    PositionSchema.parse({ ...valid, type: "HOLD" });
  });
});

test("SmcZoneSchema validates FVG, OB, IFVG with centered labels", () => {
  for (const label of ["FVG", "OB", "IFVG"] as const) {
    const zone = {
      id: `zone-${label}-1`,
      type: label,
      direction: "BULL",
      timeframe: "M5",
      symbol: "XAUUSD",
      top: 2655.0,
      bottom: 2650.0,
      startTime: 1763800000,
      endTime: null,
      status: "UNMITIGATED",
      label,
    };
    const parsed = SmcZoneSchema.parse(zone);
    assert.equal(parsed.label, label);
  }
});

test("DeviceTokenPayloadSchema rejects non-read-only scopes", () => {
  const valid = {
    sub: "device-uuid-1234",
    accountMasked: "123***56",
    scopes: ["telemetry:read"],
    iat: 1763800000,
    exp: 1763886400,
  };
  const parsed = DeviceTokenPayloadSchema.parse(valid);
  assert.equal(parsed.sub, "device-uuid-1234");

  assert.throws(() => {
    DeviceTokenPayloadSchema.parse({
      ...valid,
      scopes: ["telemetry:read", "trade:execute"],
    });
  });
});

test("Security guardrails strictly forbid mutation operations", () => {
  assert.equal(assertReadOnlyScope(["telemetry:read"]), true);

  assert.throws(() => {
    assertReadOnlyScope(["telemetry:read", "admin"]);
  });

  for (const op of FORBIDDEN_OPERATIONS) {
    assert.throws(
      () => assertOperationPermitted(op),
      /Strict Read-Only Enforcement/
    );
  }

  // Allowed read-only operation does not throw
  assert.doesNotThrow(() => assertOperationPermitted("fetch_telemetry"));
});

test("TelemetrySnapshotSchema validates complete sanitized state snapshot", () => {
  const snapshot = {
    version: 1,
    timestamp: 1763800000,
    account: {
      balance: 10000,
      equity: 10050,
      margin: 100,
      freeMargin: 9950,
      currency: "USD",
      leverage: 100,
      serverTime: 1763800000,
      accountNumber: "123456",
      syncedAt: new Date().toISOString(),
      isLive: false,
    },
    positions: [],
    recentDeals: [],
    kpis: {
      balance: 10000,
      equity: 10050,
      todayPnl: 50,
      totalProfit: 1250,
      winRate: 68.5,
      todayTradesCount: 3,
      totalDealsCount: 42,
      calculatedAt: 1763800000,
    },
    zones: {
      XAUUSD: [],
    },
  };

  const parsed = TelemetrySnapshotSchema.parse(snapshot);
  assert.equal(parsed.kpis.winRate, 68.5);
});

test("MobileStatusSchema enforces readOnlyEnforced=true and validates v1 sync contract", () => {
  const status = {
    schemaVersion: MOBILE_SYNC_SCHEMA_VERSION,
    appVersion: "1.3.4",
    botState: "RUNNING",
    mt5Connected: true,
    mt5Status: "CONNECTED",
    demoMode: true,
    broker: "JustMarkets-Demo",
    accountMasked: "200***89",
    lastHeartbeat: new Date().toISOString(),
    serverTime: new Date().toISOString(),
    readOnlyEnforced: true as const,
  };
  assert.equal(MobileStatusSchema.parse(status).readOnlyEnforced, true);
  assert.throws(() =>
    MobileStatusSchema.parse({ ...status, readOnlyEnforced: false })
  );
});

test("MobilePairingQrPayloadSchema validates 6-digit code and port bounds", () => {
  const qr = {
    v: 1 as const,
    host: "192.168.1.42",
    port: 8766,
    code: "482910",
    expiresAt: Math.floor(Date.now() / 1000) + 300,
    companionName: "DESKTOP-WIN11",
  };
  assert.equal(MobilePairingQrPayloadSchema.parse(qr).code, "482910");
  assert.throws(() =>
    MobilePairingQrPayloadSchema.parse({ ...qr, code: "ABC123" })
  );
  assert.throws(() =>
    MobilePairingQrPayloadSchema.parse({ ...qr, port: 80 })
  );
});

test("assertMobileHttpReadOnly allows GET and pair/unpair POST only, blocks all mutations", () => {
  assert.doesNotThrow(() => assertMobileHttpReadOnly("GET", "/api/mobile/v1/status"));
  assert.doesNotThrow(() => assertMobileHttpReadOnly("GET", "/api/mobile/v1/candles?symbol=XAUUSD&tf=M5"));
  assert.doesNotThrow(() => assertMobileHttpReadOnly("POST", "/api/mobile/v1/pair"));
  assert.doesNotThrow(() => assertMobileHttpReadOnly("POST", "/api/mobile/v1/unpair"));

  for (const [method, path] of [
    ["POST", "/api/engine/start"],
    ["POST", "/api/engine/stop"],
    ["POST", "/api/trades/close"],
    ["POST", "/api/mobile/v1/status"],
    ["PUT", "/api/mobile/v1/account"],
    ["PATCH", "/api/config/apply"],
    ["DELETE", "/api/mobile/v1/positions"],
  ]) {
    assert.throws(() => assertMobileHttpReadOnly(method, path), /READ_ONLY_ENFORCED/);
  }
});


test("v1.0.0 <-> v1.1.0 schema version negotiation and major version updateNeeded detection", () => {
  assert.equal(MOBILE_SYNC_SCHEMA_VERSION, "1.1.0");
  const c1 = checkSyncSchemaCompatibility("1.0.0", "1.1.0");
  assert.equal(c1.compatible, true);
  assert.equal(c1.updateNeeded, false);

  const c2 = checkSyncSchemaCompatibility("1.1.0", "1.0.0");
  assert.equal(c2.compatible, true);
  assert.equal(c2.updateNeeded, false);

  const c3 = checkSyncSchemaCompatibility("2.0.0", "1.1.0");
  assert.equal(c3.compatible, false);
  assert.equal(c3.updateNeeded, true);
  assert.match(c3.reason, /update required/i);
});

test("MobileTradesPageSchema validates empty state and v1.1.0 nextCursor", () => {
  const emptyPage = MobileTradesPageSchema.parse({
    page: 1,
    limit: 25,
    total: 0,
    hasMore: false,
    nextCursor: null,
    currency: "USD",
    summary: { count: 0, netPnl: 0, winRate: 0, wins: 0, losses: 0 },
    items: [],
  });
  assert.equal(emptyPage.summary.count, 0);
  assert.equal(emptyPage.items.length, 0);
  assert.equal(emptyPage.nextCursor, null);
});

test("MobileOrdersResponseSchema accepts additive pending order telemetry", () => {
  const parsed = MobileOrdersResponseSchema.parse({
    orders: [{
      ticket: 990001,
      symbol: "XAUUSD.m",
      canonicalSymbol: "XAUUSD",
      type: "BUY_STOP",
      direction: "BUY",
      volume: 0.02,
      price: 2700,
      sl: 2690,
      tp: 2720,
      createdAt: 1764000000,
      expiresAt: null,
    }],
  });
  assert.equal(parsed.orders[0].direction, "BUY");
  assert.equal(parsed.orders[0].status, "PENDING");
});

test("normalizeDrawingsCounts populates both camelCase and uppercase layer keys for ChartsScreen parity", () => {
  const items = [
    { type: "LIQ" },
    { type: "LIQ" },
    { type: "FVG" },
    { type: "OB" },
    { type: "SESS" },
    { type: "TRADE" },
  ];
  const counts = normalizeDrawingsCounts(items);
  assert.equal(counts.liquidity, 2);
  assert.equal(counts.LIQ, 2);
  assert.equal(counts.fvgOb, 2);
  assert.equal(counts.FVG, 1);
  assert.equal(counts.OB, 1);
  assert.equal(counts.FVG_OB, 2);
  assert.equal(counts.structure, 0);
  assert.equal(counts.STRUCT, 0);
  assert.equal(counts.sessions, 1);
  assert.equal(counts.SESS, 1);
  assert.equal(counts.trades, 1);
  assert.equal(counts.TRADE, 1);

  const parsed = MobileDrawingsResponseSchema.parse({
    schema_version: "1.1.0",
    symbol: "XAUUSD",
    timeframe: "M5",
    items: [],
    drawings: [],
    counts,
  });
  assert.equal(parsed.counts?.LIQ, 2);
  assert.equal(parsed.counts?.fvgOb, 2);
});
