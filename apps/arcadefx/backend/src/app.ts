import express from 'express';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

// Route Imports
import authRoutes from './routes/auth.routes';
import accountsRoutes from './routes/accounts.routes';
import mt5Routes from './routes/mt5.routes';
import tradesRoutes from './routes/trades.routes';
import analyticsRoutes from './routes/analytics.routes';
import strategiesRoutes from './routes/strategies.routes';
import sessionsRoutes from './routes/sessions.routes';
import symbolsRoutes from './routes/symbols.routes';
import riskRoutes from './routes/risk.routes';
import reviewsRoutes from './routes/reviews.routes';
import voiceRoutes from './routes/voice.routes';
import gamificationRoutes from './routes/gamification.routes';
import aiRoutes from './routes/ai.routes';
import reportsRoutes from './routes/reports.routes';
import adminRoutes from './routes/admin.routes';
import notificationsRoutes from './routes/notifications.routes';
import economicRoutes from './routes/economic.routes';
import settingsRoutes from './routes/settings.routes';
import intelligenceRoutes from './routes/intelligence.routes';
import forexRoutes from './routes/forex.routes';
import botRoutes from './routes/bot.routes';
import billingRoutes from './routes/billing.routes';
import complianceRoutes from './routes/compliance.routes';
import downloadsRoutes from './routes/downloads.routes';
import orderBookRoutes from './routes/orderbook.routes';
import cryptoPaymentRoutes from './routes/cryptoPayment.routes';
import financialRoutes from './routes/financial.routes';
import demoAccountRoutes from './routes/demoAccounts.routes';

const app = express();

// Security & Parsing Middlewares
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

// Dynamic CORS configuration for production and local development
const allowedOrigins = [
  'https://alpha-coach-nine.vercel.app',
  'https://alpha-coach-pi.vercel.app',
  'https://alpha-coach.vercel.app',
  'https://www.arcadefx.live',
  'https://arcadefx.live',
  'https://portal.arcadefx.live',
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173'
].filter(Boolean) as string[];

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, MT5 Bridge desktop app)
    if (!origin) return callback(null, true);
    if (
      process.env.NODE_ENV !== 'production' ||
      allowedOrigins.includes(origin) ||
      origin.endsWith('.vercel.app')
    ) {
      return callback(null, true);
    }
    callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-bridge-token', 'x-device-name']
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  app.use(morgan('dev'));
}

import { BUILD_INFO } from './buildInfo';
import { getDatabaseAsync, initDatabase, getDatabaseDiagnostics } from './db/db';

// Lazy DB Init middleware
let dbInitialized = false;
let dbInitPromise: Promise<any> | null = null;
app.use(async (req, res, next) => {
  if (!dbInitialized) {
    if (!dbInitPromise) {
      dbInitPromise = initDatabase().catch(err => {
        console.error('[DB Init Middleware Error]:', err);
      });
    }
    try {
      await dbInitPromise;
    } catch {
      // Allow request to proceed so health checks can report DEGRADED and routes report error
    }
    dbInitialized = true;
  }
  next();
});

// Rate Limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api', apiLimiter);

// API Health (Production Health Contract with Truthful Status & 503 on Database Failure)
app.get(['/', '/api', '/api/health', '/health', '/api/v1/health', '/v1/health'], async (req, res) => {
  const diag = await getDatabaseDiagnostics();
  const isHealthy = diag.databaseConnection === 'healthy' && diag.realQueryVerified;
  const statusCode = isHealthy ? 200 : 503;

  res.status(statusCode).json({
    success: isHealthy,
    status: isHealthy ? 'ONLINE' : 'UNAVAILABLE',
    service: "Arcade Fx Performance API",
    version: BUILD_INFO.version,
    buildVersion: BUILD_INFO.version,
    databaseProvider: diag.databaseProvider,
    databasePersistent: diag.databasePersistent,
    databaseConnection: diag.databaseConnection,
    databaseLatencyMs: diag.databaseLatencyMs,
    realQueryVerified: diag.realQueryVerified,
    supabaseConfigured: diag.supabaseConfigured,
    supabaseServiceRoleConfigured: diag.supabaseServiceRoleConfigured,
    environment: diag.environment,
    productionStorageEnforced: diag.productionStorageEnforced,
    database: {
      status: isHealthy ? 'CONNECTED' : 'DISCONNECTED',
      provider: diag.databaseProvider,
      persistent: diag.databasePersistent
    },
    authentication: {
      authority: 'SUPABASE_AUTH',
      configured: diag.supabaseConfigured
    },
    bridgeService: {
      status: 'ONLINE'
    },
    gitCommit: BUILD_INFO.gitCommit,
    buildTimestamp: BUILD_INFO.buildTimestamp,
    sourceOrigin: BUILD_INFO.sourceOrigin,
    timestamp: new Date().toISOString()
  });
});

// API v1 Endpoints (Dual-mounted for /api/v1 and /v1 to guarantee serverless route compatibility)
const routePairs = [
  ['/auth', authRoutes],
  ['/accounts', accountsRoutes],
  ['/mt5', mt5Routes],
  ['/trades', tradesRoutes],
  ['/analytics', analyticsRoutes],
  ['/strategies', strategiesRoutes],
  ['/sessions', sessionsRoutes],
  ['/symbols', symbolsRoutes],
  ['/risk', riskRoutes],
  ['/reviews', reviewsRoutes],
  ['/voice', voiceRoutes],
  ['/gamification', gamificationRoutes],
  ['/ai', aiRoutes],
  ['/reports', reportsRoutes],
  ['/admin', adminRoutes],
  ['/notifications', notificationsRoutes],
  ['/economic', economicRoutes],
  ['/settings', settingsRoutes],
  ['/intelligence', intelligenceRoutes],
  ['/forex', forexRoutes],
  ['/bot', botRoutes],
  ['/billing', billingRoutes],
  ['/compliance', complianceRoutes],
  ['/downloads', downloadsRoutes],
  ['/orderbook', orderBookRoutes],
  ['/payments/crypto', cryptoPaymentRoutes],
  ['/financial', financialRoutes],
  ['/demo-accounts', demoAccountRoutes],
  ['/crypto-payments', cryptoPaymentRoutes]
] as const;

routePairs.forEach(([prefix, router]) => {
  app.use(`/api/v1${prefix}`, router);
  app.use(`/v1${prefix}`, router);
  app.use(`/api${prefix}`, router);
});

// Top-Level Download Aliases (Ensures backward-compatible direct routes)
const bridgeCandidates = [
  process.env.BRIDGE_RELEASE_PATH,
  path.resolve(process.cwd(), 'bridge/dist/ArcadeFX-MT5-Bridge-Setup.exe'),
  'C:\\Users\\Gackstone_Baraka\\Downloads\\Alpha Coach\\bridge\\dist\\ArcadeFX-MT5-Bridge-Setup.exe'
];
const companionCandidates = [
  process.env.COMPANION_RELEASE_PATH,
  path.resolve(process.cwd(), 'downloads/MT5-OO1-Companion-Setup.exe'),
  'C:\\Users\\Gackstone_Baraka\\Downloads\\MT5 001\\companion\\release\\MT5-OO1-Companion-Setup.exe',
  'C:\\Users\\Gackstone_Baraka\\Downloads\\Alpha Coach\\downloads\\MT5-OO1-Companion-Setup.exe'
];

app.get(['/api/v1/bridge/download', '/v1/bridge/download', '/api/bridge/download', '/bridge/download'], (req, res) => {
  for (const candidate of bridgeCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      try {
        const stats = fs.statSync(candidate);
        if (stats.size > 0) {
          res.setHeader('Content-Disposition', 'attachment; filename="ArcadeFX-MT5-Bridge-Setup.exe"');
          res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
          res.setHeader('Content-Length', stats.size);
          return res.sendFile(path.resolve(candidate));
        }
      } catch {}
    }
  }
  return res.redirect(302, 'https://github.com/gackstonew-lgtm/Alpha-Coach/releases/latest/download/ArcadeFX-MT5-Bridge-Setup.exe');
});

app.get(['/api/v1/companion/download', '/v1/companion/download', '/api/companion/download', '/companion/download'], (req, res) => {
  for (const candidate of companionCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      try {
        const stats = fs.statSync(candidate);
        if (stats.size > 0) {
          const dlName = path.basename(candidate);
          res.setHeader('Content-Disposition', `attachment; filename="${dlName}"`);
          res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
          res.setHeader('Content-Length', stats.size);
          return res.sendFile(path.resolve(candidate));
        }
      } catch {}
    }
  }
  return res.redirect(302, '/api/downloads/mt5-companion?download=1');
});

// Top-level Version Check Alias
app.get(['/api/v1/companion/version', '/v1/companion/version', '/companion/version'], (req, res) => {
  return res.redirect(307, '/api/downloads/mt5-companion/version');
});

// Direct market routes (/api/candles, /api/levels, /api/conditions, /api/stream)
app.use('/api', forexRoutes);
app.use('/', forexRoutes);

// 404 Catch-All (Always return JSON, NEVER HTML)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `API route not found: ${req.method} ${req.originalUrl || req.url}`
    },
    timestamp: new Date().toISOString()
  });
});

import { logger } from './services/logger.service';

// Global Error Handler (Standardized Phase 16 JSON)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled API Exception', err, {
    method: req.method,
    url: req.originalUrl || req.url,
    ip: req.ip
  });
  res.status(err.status || 500).json({
    success: false,
    error: {
      code: err.code || 'INTERNAL_SERVER_ERROR',
      message: err.message || 'Internal Server Error'
    },
    timestamp: new Date().toISOString()
  });
});

export { app };
export default app;

