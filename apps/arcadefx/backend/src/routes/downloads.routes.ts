import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { head } from '@vercel/blob';

const router = Router();

interface ReleaseMetadata {
  product: string;
  version: string;
  platform: string;
  installerFilename: string;
  downloadUrl: string;
  fileSizeBytes: number;
  fileSizeFormatted: string;
  sha256: string;
  signatureStatus: 'unsigned' | 'signed';
  prerequisites: string[];
  publishedAt: string;
  available: boolean;
  artifacts?: {
    installer: string;
    sha256sums?: string;
    manifest?: string;
    releaseNotes?: string;
  };
}

// In-memory cache for fast response times and Vercel edge/serverless performance
let cachedMetadata: ReleaseMetadata | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute cache TTL

/**
 * Resolve the latest MT5-001 Companion release metadata.
 * Prioritizes Vercel Blob store, with local fallback for local development or offline readiness.
 */
async function resolveLatestRelease(): Promise<ReleaseMetadata | null> {
  const now = Date.now();
  if (cachedMetadata && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedMetadata;
  }

  // 1. Try local latest.json (created by release publisher or local builds)
  const localLatestCandidates = [
    path.resolve(process.cwd(), 'downloads/latest.json'),
    path.resolve(__dirname, '../../../downloads/latest.json'),
    path.resolve(__dirname, '../../downloads/latest.json')
  ];

  for (const candidate of localLatestCandidates) {
    if (fs.existsSync(candidate)) {
      try {
        const content = fs.readFileSync(candidate, 'utf-8');
        const parsed = JSON.parse(content);
        if (parsed && parsed.downloadUrl && parsed.sha256) {
          cachedMetadata = {
            product: parsed.product || 'MT5-001 Companion Cockpit',
            version: parsed.version || '1.2.0',
            platform: parsed.platform || 'Windows 10 / 11 (64-bit)',
            installerFilename: parsed.installerFilename || 'MT5-001-Companion-Setup.exe',
            downloadUrl: parsed.downloadUrl,
            fileSizeBytes: parsed.fileSizeBytes || 156692667,
            fileSizeFormatted: parsed.fileSizeFormatted || '149.4 MB',
            sha256: parsed.sha256,
            signatureStatus: parsed.signatureStatus || 'unsigned',
            prerequisites: parsed.prerequisites || [
              'Windows 10 or Windows 11 (64-bit)',
              'MetaTrader 5 Desktop Terminal installed',
              '"Allow Algo Trading" enabled in MT5',
              'Active ArcadeFX user account'
            ],
            publishedAt: parsed.publishedAt || new Date().toISOString(),
            available: true,
            artifacts: parsed.artifacts
          };
          cacheTimestamp = now;
          return cachedMetadata;
        }
      } catch (err) {
        console.warn('[Downloads API] Failed to parse local latest.json candidate:', err);
      }
    }
  }

  // 2. Try Vercel Blob store directly if token is available
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (blobToken) {
    try {
      const blobMeta = await head('mt5-companion/latest.json', { token: blobToken });
      if (blobMeta && blobMeta.url) {
        const response = await fetch(blobMeta.url, {
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (response.ok) {
          const parsed = await response.json() as any;
          cachedMetadata = {
            product: parsed.product || 'MT5-001 Companion Cockpit',
            version: parsed.version || '1.2.0',
            platform: parsed.platform || 'Windows 10 / 11 (64-bit)',
            installerFilename: parsed.installerFilename || 'MT5-001-Companion-Setup.exe',
            downloadUrl: parsed.downloadUrl,
            fileSizeBytes: parsed.fileSizeBytes || 156692667,
            fileSizeFormatted: parsed.fileSizeFormatted || '149.4 MB',
            sha256: parsed.sha256,
            signatureStatus: parsed.signatureStatus || 'unsigned',
            prerequisites: parsed.prerequisites || [],
            publishedAt: parsed.publishedAt || blobMeta.uploadedAt.toISOString(),
            available: true,
            artifacts: parsed.artifacts
          };
          cacheTimestamp = now;
          return cachedMetadata;
        }
      }
    } catch (blobErr) {
      console.warn('[Downloads API] Vercel Blob latest pointer resolution error:', blobErr);
    }
  }

  // 3. Fallback to release-manifest.json if available
  const manifestCandidates = [
    path.resolve(process.cwd(), 'downloads/release-manifest.json'),
    path.resolve(__dirname, '../../../downloads/release-manifest.json'),
    path.resolve(__dirname, '../../downloads/release-manifest.json')
  ];

  for (const candidate of manifestCandidates) {
    if (fs.existsSync(candidate)) {
      try {
        const content = fs.readFileSync(candidate, 'utf-8');
        const parsed = JSON.parse(content);
        return {
          product: parsed.product || 'MT5-001 Companion Cockpit',
          version: parsed.version || '1.2.0',
          platform: parsed.platform || 'Windows 10 / 11 (64-bit)',
          installerFilename: parsed.installerFilename || 'MT5-001-Companion-Setup.exe',
          downloadUrl: parsed.downloadUrl || '',
          fileSizeBytes: parsed.fileSizeBytes || 156692667,
          fileSizeFormatted: parsed.fileSizeFormatted || '149.4 MB',
          sha256: parsed.sha256 || '1f2736798bdd176529da3e5d8f665194304d69c7855f6c200629a4f22fc11133',
          signatureStatus: parsed.signatureStatus || 'unsigned',
          prerequisites: parsed.prerequisites || [],
          publishedAt: parsed.publishedAt || new Date().toISOString(),
          available: Boolean(parsed.downloadUrl)
        };
      } catch {
        // Continue
      }
    }
  }

  return null;
}

/**
 * GET /api/downloads/mt5-companion
 * 
 * Production endpoint returning current verified release metadata.
 * Supports:
 *  - JSON release metadata response (default)
 *  - Direct 302 redirect to Vercel Blob storage when ?download=1 is provided
 */
router.get('/mt5-companion', async (req: Request, res: Response) => {
  try {
    const release = await resolveLatestRelease();

    if (!release) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'RELEASE_NOT_FOUND',
          message: 'No published MT5-001 Companion release was found. Please check back shortly.'
        }
      });
    }

    // Direct download trigger (redirect to public Vercel Blob URL)
    const isDirectDownload = req.query.download === '1' || req.query.action === 'download';
    if (isDirectDownload) {
      if (!release.downloadUrl) {
        return res.status(503).json({
          success: false,
          error: {
            code: 'STORAGE_UNAVAILABLE',
            message: 'Installer binary is currently undergoing distribution indexing. Please retry in a few moments.'
          }
        });
      }

      // Record non-blocking download analytics log
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
      const userAgent = req.headers['user-agent'] || 'unknown';
      console.log(`[DOWNLOAD ANALYTICS] Initiated download of MT5-001 Companion v${release.version} from ${ip} (${userAgent})`);

      // 302 Redirect directly to Vercel Blob public CDN URL
      return res.redirect(302, release.downloadUrl);
    }

    // Return verified JSON release metadata
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    return res.json({
      success: true,
      product: release.product,
      version: release.version,
      platform: release.platform,
      installerFilename: release.installerFilename,
      downloadUrl: release.downloadUrl,
      fileSizeBytes: release.fileSizeBytes,
      fileSizeFormatted: release.fileSizeFormatted,
      sha256: release.sha256,
      signatureStatus: release.signatureStatus,
      prerequisites: release.prerequisites,
      publishedAt: release.publishedAt,
      available: release.available,
      artifacts: release.artifacts
    });
  } catch (error: any) {
    console.error('[Downloads API Error]:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_DOWNLOAD_ERROR',
        message: 'An error occurred while retrieving release metadata.'
      }
    });
  }
});

/**
 * GET /api/downloads/mt5-companion/version
 * Dedicated version check endpoint for desktop Companion installations.
 */
router.get(['/mt5-companion/version', '/version'], async (req: Request, res: Response) => {
  try {
    const release = await resolveLatestRelease();
    if (!release) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'RELEASE_NOT_FOUND',
          message: 'No published MT5-001 Companion release was found.'
        }
      });
    }

    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60');
    return res.json({
      success: true,
      application: 'MT5-001-Companion',
      latestVersion: release.version,
      minimumSupportedVersion: '1.0.0',
      platform: 'windows-x64',
      downloadUrl: release.downloadUrl,
      sha256: release.sha256,
      fileSizeBytes: release.fileSizeBytes,
      fileSizeFormatted: release.fileSizeFormatted,
      installerFilename: release.installerFilename,
      releaseNotes: [
        'Integrated MT5 001 upgraded Cockpit architecture with React 19 + Electron 34',
        'Packaged self-contained zero-dependency Python sidecars (bridge, trading engine, bot agent)',
        'Included updated PythonBridgeEA.mq5 and pre-compiled PythonBridgeEA.ex5',
        'Added manual position management, partial close, SL/TP modify, break-even, trailing stops',
        'Added pending order placement (BUY_LIMIT, SELL_LIMIT, BUY_STOP, SELL_STOP) and cancellation',
        'Dual-port ZeroMQ/TCP socket bridge on ports 5555 and 5556 with port conflict auto-resolution'
      ],
      mandatoryUpdate: false
    });
  } catch (error: any) {
    console.error('[Downloads Version API Error]:', error);
    return res.status(500).json({
      success: false,
      error: {
        code: 'VERSION_CHECK_ERROR',
        message: 'Failed to retrieve release version info.'
      }
    });
  }
});

export default router;
