/**
 * ArcadeFX — Order Book & Market Microstructure Intelligence API Routes
 * Mounts on /api/v1/orderbook, /v1/orderbook, and /api/orderbook.
 */

import { Router, Request, Response } from 'express';
import { ForexOrderBookDataService } from '../services/orderbook/forexOrderBookDataService';
import { requireBridgeOrUserAuth, requireUserAuth, AuthenticatedRequest } from '../middlewares/auth.middleware';
import { IngestBookPayload } from '../services/orderbook/orderbook.types';

const router = Router();

/**
 * GET /symbols
 * Returns list of supported instruments and their market-depth capabilities
 */
router.get('/symbols', (_req: Request, res: Response) => {
  try {
    const symbols = Object.values(ForexOrderBookDataService.SUPPORTED_SYMBOLS).map(meta => ({
      symbol: meta.symbol,
      name: meta.name,
      digits: meta.digits,
      pipSize: meta.pipSize,
      baseSpread: meta.baseSpread,
      brokerDepthCapable: meta.brokerDepthCapable
    }));

    res.json({
      success: true,
      symbols,
      count: symbols.length,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SYMBOLS_FETCH_ERROR',
        message: err.message || 'Failed to fetch supported order-book symbols'
      }
    });
  }
});

/**
 * GET /depth
 * Returns live Depth of Market snapshot for an instrument
 */
router.get('/depth', (req: Request, res: Response) => {
  try {
    const symbol = String(req.query.symbol || 'EURUSD').toUpperCase();
    const depth = ForexOrderBookDataService.getDepth(symbol);

    res.json({
      success: true,
      depth
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'DEPTH_FETCH_ERROR',
        message: err.message || 'Failed to fetch depth of market'
      }
    });
  }
});

/**
 * GET /analytics
 * Returns comprehensive market microstructure analytics (OBI, delta, sweeps, absorptions, POC/VAH/VAL)
 */
router.get('/analytics', (req: Request, res: Response) => {
  try {
    const symbol = String(req.query.symbol || 'EURUSD').toUpperCase();
    const analytics = ForexOrderBookDataService.getAnalytics(symbol);

    res.json({
      success: true,
      analytics
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'ANALYTICS_FETCH_ERROR',
        message: err.message || 'Failed to fetch microstructure analytics'
      }
    });
  }
});

/**
 * GET /intelligence
 * Returns synthesized market bias, key liquidity support/resistance, and scenario planning
 */
router.get('/intelligence', (req: Request, res: Response) => {
  try {
    const symbol = String(req.query.symbol || 'EURUSD').toUpperCase();
    const intelligence = ForexOrderBookDataService.getIntelligence(symbol);

    res.json({
      success: true,
      intelligence
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'INTELLIGENCE_FETCH_ERROR',
        message: err.message || 'Failed to fetch trading intelligence'
      }
    });
  }
});

/**
 * GET /heatmap
 * Returns historical depth slices for visualization
 */
router.get('/heatmap', (req: Request, res: Response) => {
  try {
    const symbol = String(req.query.symbol || 'EURUSD').toUpperCase();
    const slices = ForexOrderBookDataService.getHeatmap(symbol);

    res.json({
      success: true,
      slices,
      count: slices.length
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'HEATMAP_FETCH_ERROR',
        message: err.message || 'Failed to fetch liquidity heatmap'
      }
    });
  }
});

/**
 * GET /scanner
 * Returns multi-instrument scanner rankings
 */
router.get('/scanner', (_req: Request, res: Response) => {
  try {
    const rankings = ForexOrderBookDataService.getScanner();

    res.json({
      success: true,
      rankings,
      count: rankings.length,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'SCANNER_FETCH_ERROR',
        message: err.message || 'Failed to run microstructure scanner'
      }
    });
  }
});

/**
 * GET /stream
 * Real-time Server-Sent Events (SSE) streaming endpoint
 */
router.get('/stream', (req: Request, res: Response) => {
  const symbol = String(req.query.symbol || 'EURUSD').toUpperCase();

  // Set SSE Headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  res.write(': connected\n\n');
  ForexOrderBookDataService.addStreamClient(symbol, res);
});

/**
 * POST /ingest
 * Protected endpoint for MT5 Companion bridge to ingest real MarketBookGet snapshots
 */
router.post('/ingest', requireBridgeOrUserAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const payload = req.body as IngestBookPayload;

    if (!payload || !payload.symbol || !Array.isArray(payload.bids) || !Array.isArray(payload.asks)) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_PAYLOAD',
          message: 'Payload must contain symbol, bids array, and asks array.'
        }
      });
    }

    const snapshot = ForexOrderBookDataService.ingestMT5Book(payload);

    res.json({
      success: true,
      message: `Ingested ${payload.bids.length} bids and ${payload.asks.length} asks for ${payload.symbol}`,
      snapshot
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: {
        code: 'INGEST_ERROR',
        message: err.message || 'Failed to ingest MT5 market book snapshot'
      }
    });
  }
});

export { router as orderBookRoutes };
export default router;
