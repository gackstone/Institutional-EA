#!/usr/bin/env node
/**
 * ArcadeFX MT5-001 Companion Release Publisher
 * 
 * Secure, automated distribution tool to publish MT5-001 Companion installer
 * artifacts directly to Vercel Blob storage.
 * 
 * Features:
 * - Local executable format & PE header validation (MZ magic)
 * - Cryptographic SHA-256 integrity verification
 * - Resilient multipart upload for 100MB+ binaries
 * - Immutable versioned releases (mt5-companion/releases/<version>/...)
 * - Pre-publication HTTP verification (size, accessibility, headers)
 * - Atomic latest stable release pointer update (mt5-companion/latest.json)
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { put, head } from '@vercel/blob';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Load environment variables (supports .env.local and .env)
dotenv.config({ path: path.join(rootDir, '.env.local') });
dotenv.config({ path: path.join(rootDir, '.env') });

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    file: null,
    manifest: null,
    sums: null,
    notes: null,
    force: false,
    dryRun: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--file' || arg === '-f') {
      options.file = args[++i];
    } else if (arg.startsWith('--file=')) {
      options.file = arg.split('=')[1];
    } else if (arg === '--manifest' || arg === '-m') {
      options.manifest = args[++i];
    } else if (arg.startsWith('--manifest=')) {
      options.manifest = arg.split('=')[1];
    } else if (arg === '--sums' || arg === '-s') {
      options.sums = args[++i];
    } else if (arg.startsWith('--sums=')) {
      options.sums = arg.split('=')[1];
    } else if (arg === '--notes' || arg === '-n') {
      options.notes = args[++i];
    } else if (arg.startsWith('--notes=')) {
      options.notes = arg.split('=')[1];
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    }
  }

  return options;
}

function computeSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', data => hash.update(data));
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
    stream.on('error', err => reject(err));
  });
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

async function verifyUrl(url, expectedSize) {
  const res = await fetch(url, { method: 'HEAD' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} when accessing public URL: ${url}`);
  }
  const contentLength = res.headers.get('content-length');
  if (contentLength && parseInt(contentLength, 10) !== expectedSize) {
    throw new Error(
      `Content-Length mismatch on uploaded blob: expected ${expectedSize} bytes, got ${contentLength}`
    );
  }
  return true;
}

async function main() {
  console.log('====================================================');
  console.log(' ARCADEFX MT5-001 COMPANION RELEASE PUBLISHER');
  console.log('====================================================');

  const options = parseArgs();

  // 1. Locate Installer Binary
  const candidatePaths = [
    options.file,
    process.env.COMPANION_INSTALLER_PATH,
    path.join(rootDir, 'downloads', 'MT5-001-Companion-Setup.exe'),
    path.join(rootDir, 'downloads', 'MT5-OO1-Companion-Setup.exe'),
    path.join(rootDir, 'Alpha-Coach', 'downloads', 'MT5-OO1-Companion-Setup.exe')
  ].filter(Boolean);

  let installerPath = null;
  for (const p of candidatePaths) {
    const resolved = path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
    if (fs.existsSync(resolved)) {
      installerPath = resolved;
      break;
    }
  }

  if (!installerPath) {
    console.error('[FATAL] Installer executable not found. Checked:');
    candidatePaths.forEach(p => console.error(`  - ${p}`));
    console.error('Specify the path using: npm run release:mt5-companion -- --file <path>');
    process.exit(1);
  }

  const stat = fs.statSync(installerPath);
  console.log(`[1/8] Located installer: ${installerPath}`);
  console.log(`      Size: ${stat.size} bytes (${formatBytes(stat.size)})`);

  // 2. Validate Executable Format (PE MZ Header)
  const fd = fs.openSync(installerPath, 'r');
  const magic = Buffer.alloc(2);
  fs.readSync(fd, magic, 0, 2, 0);
  fs.closeSync(fd);

  if (magic.toString('ascii') !== 'MZ') {
    console.error('[FATAL] Invalid Windows PE executable format. File header does not start with "MZ".');
    process.exit(1);
  }
  console.log('[2/8] Validated Windows PE executable header (MZ signature verified).');

  // 3. Calculate SHA-256 Checksum
  console.log('[3/8] Calculating SHA-256 cryptographic checksum...');
  const calculatedSha = await computeSha256(installerPath);
  console.log(`      SHA-256: ${calculatedSha}`);

  // 4. Resolve and Validate Release Metadata
  const manifestPath = options.manifest
    ? path.resolve(process.cwd(), options.manifest)
    : path.join(rootDir, 'downloads', 'release-manifest.json');

  let manifest = {};
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      console.log(`[4/8] Read release manifest: ${manifestPath}`);
    } catch (e) {
      console.error(`[FATAL] Failed to parse ${manifestPath}:`, e.message);
      process.exit(1);
    }
  } else {
    console.warn(`[WARN] Manifest file not found at ${manifestPath}, generating from defaults.`);
    manifest = {
      product: 'MT5-001 Companion Cockpit',
      version: '1.2.0',
      platform: 'Windows 10 / 11 (64-bit)',
      installerFilename: 'MT5-001-Companion-Setup.exe',
      sha256: calculatedSha
    };
  }

  const version = manifest.version || '1.2.0';
  const canonicalFilename = manifest.installerFilename || 'MT5-OO1-Companion-Setup.exe';
  const aliasFilename = canonicalFilename === 'MT5-OO1-Companion-Setup.exe' ? 'MT5-001-Companion-Setup.exe' : 'MT5-OO1-Companion-Setup.exe';

  // Compare Checksum if manifest defines one
  if (manifest.sha256 && manifest.sha256.toLowerCase() !== calculatedSha) {
    console.error(`[FATAL] SHA-256 checksum mismatch!`);
    console.error(`  Manifest specified: ${manifest.sha256.toLowerCase()}`);
    console.error(`  Calculated:         ${calculatedSha}`);
    process.exit(1);
  }

  // Check SHA256SUMS.txt if present
  const sumsPath = options.sums
    ? path.resolve(process.cwd(), options.sums)
    : path.join(rootDir, 'downloads', 'SHA256SUMS.txt');
  if (fs.existsSync(sumsPath)) {
    const sumsContent = fs.readFileSync(sumsPath, 'utf-8');
    if (!sumsContent.toLowerCase().includes(calculatedSha)) {
      console.error(`[FATAL] SHA256SUMS.txt does not contain the calculated checksum (${calculatedSha})`);
      process.exit(1);
    }
    console.log(`      Checksum verified against ${sumsPath}`);
  }

  const notesPath = options.notes
    ? path.resolve(process.cwd(), options.notes)
    : path.join(rootDir, 'downloads', 'RELEASE-NOTES.md');
  const releaseNotes = fs.existsSync(notesPath)
    ? fs.readFileSync(notesPath, 'utf-8')
    : manifest.releaseNotes || 'ArcadeFX MT5-001 Companion Cockpit Release';

  if (options.dryRun) {
    console.log('====================================================');
    console.log(' [DRY RUN COMPLETE] Integrity verified successfully.');
    console.log(` Version:   ${version}`);
    console.log(` Size:      ${formatBytes(stat.size)} (${stat.size} bytes)`);
    console.log(` SHA-256:   ${calculatedSha}`);
    console.log('====================================================');
    return;
  }

  // 5. Validate Vercel Blob Token
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (!blobToken) {
    console.error('====================================================');
    console.error('[FATAL] Missing BLOB_READ_WRITE_TOKEN environment variable.');
    console.error('To obtain this token:');
    console.error('  1. Open your Vercel Dashboard -> Storage -> Blob Store.');
    console.error('  2. Copy BLOB_READ_WRITE_TOKEN.');
    console.error('  3. Place it in your local .env.local file:');
    console.error('     BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..."');
    console.error('====================================================');
    process.exit(1);
  }

  // 6. Check for Existing Version Collision or Resume
  const releasePrefix = `mt5-companion/releases/${version}`;
  const targetInstallerBlobKey = `${releasePrefix}/${canonicalFilename}`;
  let installerBlob = null;

  try {
    const existing = await head(targetInstallerBlobKey, { token: blobToken });
    if (existing && existing.size === stat.size) {
      console.log(`[5/8] Verified installer already uploaded to Vercel Blob: ${existing.url}`);
      installerBlob = existing;
    } else if (existing && !options.force) {
      console.error(`[FATAL] Release version ${version} already exists in Vercel Blob store:`);
      console.error(`  URL: ${existing.url}`);
      console.error('To overwrite an existing release explicitly, pass the --force flag.');
      process.exit(1);
    }
  } catch {
    // 404 is expected when release does not exist yet
  }

  // 7. Multipart Upload of Binary and Release Artifacts
  if (!installerBlob) {
    console.log(`[5/8] Uploading ${canonicalFilename} to Vercel Blob (multipart mode)...`);
    const installerFileStream = fs.createReadStream(installerPath);

    installerBlob = await put(targetInstallerBlobKey, installerFileStream, {
      access: 'public',
      token: blobToken,
      multipart: true,
      contentType: 'application/vnd.microsoft.portable-executable',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000 // 1 year immutable for versioned release
    });

    console.log(`      Uploaded: ${installerBlob.url}`);
  }

  // Also ensure alias filename is uploaded/mirrored
  const aliasKey = `${releasePrefix}/${aliasFilename}`;
  try {
    const existingAlias = await head(aliasKey, { token: blobToken });
    if (!existingAlias || existingAlias.size !== stat.size) {
      console.log(`      Mirroring to alias key: ${aliasKey}...`);
      await put(aliasKey, fs.createReadStream(installerPath), {
        access: 'public',
        token: blobToken,
        multipart: true,
        contentType: 'application/vnd.microsoft.portable-executable',
        addRandomSuffix: false,
        allowOverwrite: true,
        cacheControlMaxAge: 31536000
      });
    }
  } catch {
    console.log(`      Mirroring to alias key: ${aliasKey}...`);
    await put(aliasKey, fs.createReadStream(installerPath), {
      access: 'public',
      token: blobToken,
      multipart: true,
      contentType: 'application/vnd.microsoft.portable-executable',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000
    });
  }

  // Upload SHA256SUMS.txt
  console.log('[6/8] Uploading verification manifests and release notes...');
  const sumsBlob = await put(
    `${releasePrefix}/SHA256SUMS.txt`,
    `${calculatedSha}  ${canonicalFilename}\n`,
    {
      access: 'public',
      token: blobToken,
      contentType: 'text/plain; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000
    }
  );

  // Upload Release Manifest
  const manifestData = {
    product: manifest.product || 'MT5-001 Companion Cockpit',
    version,
    platform: manifest.platform || 'Windows 10 / 11 (64-bit)',
    installerFilename: canonicalFilename,
    fileSizeBytes: stat.size,
    fileSizeFormatted: formatBytes(stat.size),
    sha256: calculatedSha,
    signatureStatus: manifest.signatureStatus || 'unsigned',
    prerequisites: manifest.prerequisites || [
      'Windows 10 or Windows 11 (64-bit)',
      'MetaTrader 5 Desktop Terminal installed',
      '"Allow Algo Trading" enabled in MT5',
      'Active ArcadeFX user account'
    ],
    publishedAt: new Date().toISOString(),
    artifacts: {
      installer: installerBlob.url,
      sha256sums: sumsBlob.url
    }
  };

  const manifestBlob = await put(
    `${releasePrefix}/release-manifest.json`,
    JSON.stringify(manifestData, null, 2),
    {
      access: 'public',
      token: blobToken,
      contentType: 'application/json; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000
    }
  );

  // Upload Release Notes
  const notesBlob = await put(
    `${releasePrefix}/RELEASE-NOTES.md`,
    releaseNotes,
    {
      access: 'public',
      token: blobToken,
      contentType: 'text/markdown; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 31536000
    }
  );

  // 8. Verify Upload Accessibility and Content Length
  console.log('[7/8] Verifying public Blob availability and Content-Length...');
  await verifyUrl(installerBlob.url, stat.size);
  console.log('      Verified installer HTTP accessibility and exact byte length.');

  // 9. Update Latest Stable Release Pointer (Atomic)
  console.log('[8/8] Updating latest stable release manifest (mt5-companion/latest.json)...');
  const latestManifest = {
    ...manifestData,
    downloadUrl: installerBlob.url,
    artifacts: {
      installer: installerBlob.url,
      sha256sums: sumsBlob.url,
      manifest: manifestBlob.url,
      releaseNotes: notesBlob.url
    }
  };

  const latestBlob = await put(
    'mt5-companion/latest.json',
    JSON.stringify(latestManifest, null, 2),
    {
      access: 'public',
      token: blobToken,
      contentType: 'application/json; charset=utf-8',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 60 // 1 minute cache TTL
    }
  );

  // Write local copy to downloads/latest.json for local development fallback
  const localLatestPath = path.join(rootDir, 'downloads', 'latest.json');
  fs.writeFileSync(localLatestPath, JSON.stringify(latestManifest, null, 2), 'utf-8');

  console.log('====================================================');
  console.log(' RELEASE PUBLISHED SUCCESSFULLY');
  console.log('====================================================');
  console.log(` Product:       ${latestManifest.product}`);
  console.log(` Version:       ${latestManifest.version}`);
  console.log(` Installer URL: ${latestManifest.downloadUrl}`);
  console.log(` Latest Pointer:${latestBlob.url}`);
  console.log(` SHA-256:       ${latestManifest.sha256}`);
  console.log(` File Size:     ${latestManifest.fileSizeFormatted} (${latestManifest.fileSizeBytes} bytes)`);
  console.log('====================================================');
}

main().catch(err => {
  console.error('\n[FATAL] Release failed:', err.message);
  process.exit(1);
});
