import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

console.log('='.repeat(75));
console.log('  INSTITUTIONAL EA — LANDING RESTORATION, SVG & DEDUPLICATION SUITE');
console.log('='.repeat(75));

// 1. Verify all 4 embedded-raster transparent SVGs exist, have valid structure, and no external URLs
const expectedSvgs = [
  { file: 'forex-trading-platform.svg', width: 599, height: 600 },
  { file: 'funded-trading-platform.svg', width: 735, height: 578 },
  { file: 'cryptocurrency-wallet.svg', width: 736, height: 736 },
  { file: 'stock-trading-platform.svg', width: 736, height: 754 },
];

for (const { file, width, height } of expectedSvgs) {
  const fullPath = path.join(root, 'public/assets/illustrations', file);
  assert.ok(fs.existsSync(fullPath), `Missing SVG asset: ${file}`);
  const svg = fs.readFileSync(fullPath, 'utf8');
  assert.match(svg, new RegExp(`viewBox="0 0 ${width} ${height}"`), `${file} viewBox mismatch`);
  assert.match(svg, new RegExp(`width="${width}"`), `${file} width mismatch`);
  assert.match(svg, new RegExp(`height="${height}"`), `${file} height mismatch`);
  assert.match(svg, /href="data:image\/png;base64,[A-Za-z0-9+/=]+"/, `${file} must embed base64 PNG data URI`);
  assert.doesNotMatch(svg.replace('xmlns="http://www.w3.org/2000/svg"', ''), /https?:\/\//i, `${file} must not depend on external URLs`);

  // Verify PNG magic header & RGBA colorType (6) in IHDR chunk
  const b64Match = svg.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  assert.ok(b64Match, `${file} missing base64 payload`);
  const pngBuf = Buffer.from(b64Match[1], 'base64');
  assert.equal(pngBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} invalid PNG signature`);
  assert.equal(pngBuf.readUInt32BE(16), width, `${file} PNG IHDR width mismatch`);
  assert.equal(pngBuf.readUInt32BE(20), height, `${file} PNG IHDR height mismatch`);
  assert.equal(pngBuf[25], 6, `${file} PNG must have RGBA alpha channel (colorType=6)`);
  console.log(`  ✓ ${file}: valid SVG + embedded RGBA PNG (${width}x${height}, ${(pngBuf.length / 1024).toFixed(1)} KB)`);
}

// Confirm no duplicate copies in other asset directories
const repoRoot = path.resolve(root, '../../..');
for (const { file } of expectedSvgs) {
  assert.ok(!fs.existsSync(path.join(repoRoot, 'apps/arcadefx/public/assets/illustrations', file)), `Duplicate SVG in apps/arcadefx/public: ${file}`);
  assert.ok(!fs.existsSync(path.join(repoRoot, 'apps/web/public/assets/illustrations', file)), `Duplicate SVG in apps/web/public: ${file}`);
}

// 2. Verify LandingPage restoration, semantic SVG placement & deduplication
const landing = fs.readFileSync(path.join(root, 'src/pages/LandingPage.tsx'), 'utf8');
for (const { file, width, height } of expectedSvgs) {
  assert.ok(landing.includes(`/assets/illustrations/${file}`), `LandingPage must reference ${file}`);
  assert.ok(landing.includes(`width={${width}}`) || landing.includes(`width: ${width}`), `LandingPage must declare width ${width} for ${file}`);
  assert.ok(landing.includes(`height={${height}}`) || landing.includes(`height: ${height}`), `LandingPage must declare height ${height} for ${file}`);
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
assert.equal((footer.match(/to="\/terms"/g) || []).length, 1, 'PublicFooter must link /terms once without duplicate bottom row');
assert.equal((footer.match(/to="\/privacy"/g) || []).length, 1, 'PublicFooter must link /privacy once without duplicate bottom row');

// 4. Verify SubscriptionPricing & App route integrity
const pricing = fs.readFileSync(path.join(root, 'src/components/payments/SubscriptionPricing.tsx'), 'utf8');
assert.doesNotMatch(pricing, /REGISTRATION_URL/, 'SubscriptionPricing must preserve selected plan interval instead of redirecting blindly');
assert.match(pricing, /CloudSubscriptionCheckout/, 'SubscriptionPricing must render inline CloudSubscriptionCheckout for signed-in users');

const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
assert.doesNotMatch(app, /RegistrationRedirect/, 'App.tsx must not strip handoff parameters with RegistrationRedirect');
assert.equal((app.match(/path="\/dashboard\/:dashboardSection"/g) || []).length, 1, 'App.tsx must define /dashboard/:dashboardSection exactly once');

console.log('\n✓ All landing restoration, embedded-SVG, and UI deduplication checks passed.');
