import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

console.log('='.repeat(75));
console.log('  INSTITUTIONAL EA — LANDING ILLUSTRATION, CLEANUP & DEDUPLICATION SUITE');
console.log('='.repeat(75));

// 1. Verify landing & brand SVG/WebP assets
const expectedSvgAssets = [
  { file: 'assets/illustrations/trading-workstation-hero.svg', width: 736, height: 597 },
  { file: 'assets/arcadefx-logo.svg', width: 1024, height: 702 },
  { file: 'assets/arcadefx-mark.svg', width: 512, height: 512 },
];

const expectedWebpAssets = [
  { file: 'funded-trading-platform.webp', width: 735, height: 578 },
  { file: 'cryptocurrency-wallet.webp', width: 736, height: 736 },
  { file: 'stock-trading-platform.webp', width: 768, height: 786 },
];

for (const { file, width, height } of expectedSvgAssets) {
  const fullPath = path.join(root, 'public', file);
  assert.ok(fs.existsSync(fullPath), `Missing SVG asset: ${file}`);
  const svg = fs.readFileSync(fullPath, 'utf8');
  assert.match(svg, new RegExp(`viewBox="0 0 ${width} ${height}"`), `${file} viewBox mismatch`);
  assert.match(svg, new RegExp(`width="${width}"`), `${file} width mismatch`);
  assert.match(svg, new RegExp(`height="${height}"`), `${file} height mismatch`);
  assert.match(svg, /href="data:image\/webp;base64,[A-Za-z0-9+/=]+"/, `${file} must embed base64 WebP data URI`);
  assert.doesNotMatch(svg.replace('xmlns="http://www.w3.org/2000/svg"', ''), /https?:\/\//i, `${file} must not depend on external URLs`);
  const b64Match = svg.match(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/);
  assert.ok(b64Match, `${file} missing WebP payload`);
  const buf = Buffer.from(b64Match[1], 'base64');
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${file} invalid RIFF header`);
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${file} invalid WEBP header`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'VP8X', `${file} embedded WebP must use VP8X alpha`);
  assert.ok((buf[20] & 0x10) !== 0, `${file} embedded WebP VP8X alpha flag must be set`);
  console.log(`  ✓ ${file}: valid SVG + embedded alpha WebP (${width}x${height}, ${(svg.length / 1024).toFixed(1)} KB)`);
}

assert.ok(fs.existsSync(path.join(root, 'public/favicon.svg')), 'Missing favicon.svg');

assert.ok(
  !fs.existsSync(path.join(root, 'public/assets/illustrations/forex-trading-platform.webp')),
  'Old forex-trading-platform.webp hero illustration should be removed after replacement'
);

for (const { file, width, height } of expectedWebpAssets) {
  const fullPath = path.join(root, 'public/assets/illustrations', file);
  assert.ok(fs.existsSync(fullPath), `Missing WebP illustration: ${file}`);
  const legacySvg = fullPath.replace(/\.webp$/, '.svg');
  assert.ok(!fs.existsSync(legacySvg), `Legacy bloated SVG wrapper should be removed: ${path.basename(legacySvg)}`);

  const buf = fs.readFileSync(fullPath);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${file} invalid RIFF header`);
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${file} invalid WEBP header`);
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'VP8X', `${file} must use extended VP8X container for alpha`);
  const vp8xFlags = buf[20];
  assert.ok((vp8xFlags & 0x10) !== 0, `${file} VP8X alpha flag must be set`);

  const parsedWidth = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
  const parsedHeight = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
  assert.equal(parsedWidth, width, `${file} WebP width mismatch`);
  assert.equal(parsedHeight, height, `${file} WebP height mismatch`);
  console.log(`  ✓ ${file}: valid alpha WebP (${width}x${height}, ${(buf.length / 1024).toFixed(1)} KB)`);
}

// Confirm no duplicate copies in other asset directories
const repoRoot = path.resolve(root, '../../..');
const allAssets = [
  { file: 'trading-workstation-hero.svg', width: 736, height: 597 },
  ...expectedWebpAssets,
];
for (const { file } of allAssets) {
  assert.ok(!fs.existsSync(path.join(repoRoot, 'apps/arcadefx/public/assets/illustrations', file)), `Duplicate asset in apps/arcadefx/public: ${file}`);
  assert.ok(!fs.existsSync(path.join(repoRoot, 'apps/web/public/assets/illustrations', file)), `Duplicate asset in apps/web/public: ${file}`);
}

// 2. Verify LandingPage asset placement, ArcadeFX rebrand, removed feature grid & deduplication
const landing = fs.readFileSync(path.join(root, 'src/pages/LandingPage.tsx'), 'utf8');
assert.ok(!landing.includes('forex-trading-platform'), 'LandingPage must no longer reference replaced forex-trading-platform asset');
assert.ok(!landing.includes('Institutional EA'), 'LandingPage must be rebranded to ArcadeFX');
assert.ok(landing.includes('ArcadeFX'), 'LandingPage must render ArcadeFX branding');
for (const { file, width, height } of allAssets) {
  assert.ok(landing.includes(`/assets/illustrations/${file}`), `LandingPage must reference ${file}`);
  assert.ok(landing.includes(`width={${width}}`) || landing.includes(`width: ${width}`), `LandingPage must declare width ${width} for ${file}`);
  assert.ok(landing.includes(`height={${height}}`) || landing.includes(`height: ${height}`), `LandingPage must declare height ${height} for ${file}`);
}
for (const removedCopy of [
  'Engineered For Modern Traders',
  'Trading Operating System',
  'Unified MetaTrader 5 analytics, interactive charting, and multi-account risk tracking.',
  'Edge Analytics',
  'Trade Reconstruction',
  'Discipline Rewards',
]) {
  assert.ok(!landing.includes(removedCopy), `LandingPage must not render removed copy: ${removedCopy}`);
}
assert.doesNotMatch(landing, /REGISTRATION_URL/, 'LandingPage must not hardcode external REGISTRATION_URL duplicates');
assert.doesNotMatch(landing, /platform-download-card/, 'LandingPage must not render 4 duplicate registration download cards');
assert.equal((landing.match(/to=\{user \? '\/dashboard' : '\/register'\}/g) || []).length, 1, 'LandingPage must have one consolidated primary Start Free / Dashboard CTA');

// 3. Verify PublicNavbar & PublicFooter deduplication
const navbar = fs.readFileSync(path.join(root, 'src/components/public/PublicNavbar.tsx'), 'utf8');
assert.doesNotMatch(navbar, /REGISTRATION_URL/, 'PublicNavbar must route internally without external REGISTRATION_URL');
assert.equal((navbar.match(/toggleTheme/g) || []).length, 2, 'PublicNavbar must render one shared theme toggle button (import + single onClick)');
assert.equal((navbar.match(/<InstitutionalBrand/g) || []).length, 1, 'PublicNavbar must render one InstitutionalBrand logo instance');
assert.equal((navbar.match(/to="\/methodology"/g) || []).length, 2, 'Methodology must appear once in desktop nav and once in mobile nav (no duplicate Docs link)');

const footer = fs.readFileSync(path.join(root, 'src/components/public/PublicFooter.tsx'), 'utf8');
assert.doesNotMatch(footer, /REGISTRATION_URL/, 'PublicFooter Product OS links must use distinct internal routes');
assert.doesNotMatch(footer, /\[GOVERNING JURISDICTION\]/, 'PublicFooter must not contain raw template placeholders');
assert.ok(!footer.includes('Institutional EA'), 'PublicFooter must be rebranded to ArcadeFX');
assert.ok(footer.includes('ArcadeFX'), 'PublicFooter must display ArcadeFX branding');
assert.equal((footer.match(/to="\/terms"/g) || []).length, 1, 'PublicFooter must link /terms once without duplicate bottom row');
assert.equal((footer.match(/to="\/privacy"/g) || []).length, 1, 'PublicFooter must link /privacy once without duplicate bottom row');

const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(!indexHtml.includes('Institutional EA'), 'index.html must be rebranded to ArcadeFX');
assert.ok(indexHtml.includes('ArcadeFX') && indexHtml.includes('/favicon.svg'), 'index.html must reference ArcadeFX and favicon.svg');

// 4. Verify SubscriptionPricing & App route integrity
const pricing = fs.readFileSync(path.join(root, 'src/components/payments/SubscriptionPricing.tsx'), 'utf8');
assert.doesNotMatch(pricing, /REGISTRATION_URL/, 'SubscriptionPricing must preserve selected plan interval instead of redirecting blindly');
assert.match(pricing, /CloudSubscriptionCheckout/, 'SubscriptionPricing must render inline CloudSubscriptionCheckout for signed-in users');

const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
assert.doesNotMatch(app, /RegistrationRedirect/, 'App.tsx must not strip handoff parameters with RegistrationRedirect');
assert.equal((app.match(/path="\/dashboard\/:dashboardSection"/g) || []).length, 1, 'App.tsx must define /dashboard/:dashboardSection exactly once');

console.log('\n✓ All landing restoration, embedded-SVG, and UI deduplication checks passed.');
