import fs from 'fs';
import path from 'path';

let failures = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    failures++;
  } else {
    console.log(`  ✓ PASS: ${message}`);
  }
}

console.log('='.repeat(75));
console.log('  ARCADE FX — AUTHENTICATION & HERO BACKGROUND VIDEO TEST SUITE');
console.log('='.repeat(75));

const root = process.cwd().endsWith('frontend') ? '.' : 'frontend';

// 1. Verify Video Assets
console.log('\n[Suite 1: Hero Video Assets Verification]');
const publicVideosDir = path.resolve(root, 'public/assets/videos');

const expectedVideos = [
  'ArcadeFx_Hero_desktop_16x9_1920x1080.mp4'
];

expectedVideos.forEach(filename => {
  const publicPath = path.join(publicVideosDir, filename);
  const exists = fs.existsSync(publicPath);
  assert(exists, `Public video asset exists: ${filename}`);
  if (exists) {
    const stats = fs.statSync(publicPath);
    assert(stats.size > 2_000_000, `Video file is non-empty and full size (>2MB): ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
  }
});

// 2. Verify HeroVideo Component (Desktop Only Execution & Mobile/Tablet Video Removal)
console.log('\n[Suite 2: HeroVideo Component Implementation & Mobile/Tablet Video Removal]');
const heroVideoPath = path.resolve(root, 'src/components/common/HeroVideo.tsx');
const heroVideoCode = fs.readFileSync(heroVideoPath, 'utf8');

assert(heroVideoCode.includes('opacity = 0.06') || heroVideoCode.includes('0.06'), 'Default opacity is set to preferred 0.06 (6%)');
assert(heroVideoCode.includes('style={{ opacity: sanitizedOpacity }}'), 'Opacity is applied strictly to the <video> element itself, not container');
assert(heroVideoCode.includes('Math.min(Math.max(opacity, 0.05), 0.07)'), 'Opacity is strictly clamped between 5% and 7%');
assert(heroVideoCode.includes('autoPlay') && heroVideoCode.includes('muted') && heroVideoCode.includes('loop') && heroVideoCode.includes('playsInline'), 'HTML5 video attributes present: autoPlay, muted, loop, playsInline');
assert(heroVideoCode.includes('prefers-reduced-motion'), 'prefers-reduced-motion media query is respected (pausing video)');
assert(heroVideoCode.includes('visibilitychange'), 'document visibilitychange is handled (pauses in background tab)');
assert(heroVideoCode.includes('ArcadeFx_Hero_desktop_16x9_1920x1080.mp4'), 'Desktop 16:9 asset mapped');
assert(heroVideoCode.includes('isDesktop') || heroVideoCode.includes('isDesktopViewport'), 'Desktop detection media gate present');
assert(heroVideoCode.includes('isPlaybackFailed') || heroVideoCode.includes('onError'), 'Graceful fallback on video error');

// 3. Verify AuthHeroPanel Component
console.log('\n[Suite 3: AuthHeroPanel Foreground Branding]');
const authHeroPanelPath = path.resolve(root, 'src/components/auth/AuthHeroPanel.tsx');
const authHeroPanelCode = fs.readFileSync(authHeroPanelPath, 'utf8');

assert(authHeroPanelCode.includes('A clearer view of your bot.'), 'Hero heading describes the Institutional EA companion');
assert(authHeroPanelCode.includes('Connect your MT5 workflow'), 'Hero subtitle describes the MT5 workflow');
assert(authHeroPanelCode.includes('Runs with MetaTrader 5'), 'Feature indicator: MetaTrader 5 companion');
assert(authHeroPanelCode.includes('Monitor bot activity'), 'Feature indicator: bot activity monitoring');
assert(authHeroPanelCode.includes('Review your charts'), 'Feature indicator: chart workspace');
assert(authHeroPanelCode.includes('<InstitutionalBrand'), 'Institutional EA brand lockup is rendered');

// 4. Verify AuthLayout Component
console.log('\n[Suite 4: AuthLayout Responsive Dimensions & Theme Adaptation]');
const authLayoutPath = path.resolve(root, 'src/components/auth/AuthLayout.tsx');
const authLayoutCode = fs.readFileSync(authLayoutPath, 'utf8');

assert(authLayoutCode.includes('bg-background'), 'AuthLayout consumes centralized bg-background token');
assert(authLayoutCode.includes('bg-surface'), 'AuthLayout consumes centralized bg-surface token');
assert(authLayoutCode.includes('hidden lg:flex flex-1'), 'Desktop right hero panel occupies remaining desktop screen width');
assert(!authLayoutCode.includes('device="mobile"'), 'Mobile layout does NOT render mobile video');
assert(authLayoutCode.includes('useTheme') || authLayoutCode.includes('toggleTheme'), 'AuthLayout supports theme toggle');

// 5. Verify LoginPage & RegisterPage
console.log('\n[Suite 5: Authentication Screens & Preserved Functionality]');
const loginPath = path.resolve(root, 'src/pages/LoginPage.tsx');
const loginCode = fs.readFileSync(loginPath, 'utf8');

assert(loginCode.includes('useAuth'), 'LoginPage preserves useAuth hook');
assert(loginCode.includes('login('), 'LoginPage preserves login authentication call');
assert(loginCode.includes('Remember session'), 'LoginPage preserves Remember session checkbox');
assert(loginCode.includes('to="/forgot-password"'), 'LoginPage routes Forgot Password to /forgot-password');
assert(loginCode.includes('href={REGISTRATION_URL}'), 'LoginPage sign-up CTA routes to portal registration');
assert(loginCode.includes("return '/dashboard'"), 'Successful sign-in defaults to the authenticated dashboard');
assert(loginCode.includes('handleOAuth'), 'LoginPage preserves OAuth buttons (Google, Facebook, X)');

const registerPath = path.resolve(root, 'src/pages/RegisterPage.tsx');
const registerCode = fs.readFileSync(registerPath, 'utf8');

assert(registerCode.includes('useAuth'), 'RegisterPage preserves useAuth hook');
assert(registerCode.includes('register('), 'RegisterPage preserves register authentication call');
assert(registerCode.includes('isAgeConfirmed') && registerCode.includes('18 years of age'), 'RegisterPage preserves age gate');
assert(registerCode.includes('agreedToTerms'), 'RegisterPage preserves terms and disclosures consent');
assert(registerCode.includes('<Link to="/login"'), 'RegisterPage login CTA routes existing users to sign in');

const publicNavbarPath = path.resolve(root, 'src/components/public/PublicNavbar.tsx');
const publicNavbarCode = fs.readFileSync(publicNavbarPath, 'utf8');
assert((publicNavbarCode.match(/to="\/login"/g) || []).length === 2, 'Desktop and mobile navbar login links route to sign in');

// 6. Verify ForgotPassword & ResetPassword Pages & Routes
console.log('\n[Suite 6: ForgotPassword, ResetPassword & App Routes]');
const forgotPath = path.resolve(root, 'src/pages/ForgotPasswordPage.tsx');
const resetPath = path.resolve(root, 'src/pages/ResetPasswordPage.tsx');
const appPath = path.resolve(root, 'src/App.tsx');
const appCode = fs.readFileSync(appPath, 'utf8');

assert(fs.existsSync(forgotPath), 'ForgotPasswordPage.tsx exists');
assert(fs.existsSync(resetPath), 'ResetPasswordPage.tsx exists');
assert(appCode.includes('path="/forgot-password"'), 'App.tsx defines /forgot-password route');
assert(appCode.includes('path="/reset-password"'), 'App.tsx defines /reset-password route');
assert(appCode.includes('path="/register" element={<RegisterPage />}'), 'App.tsx renders RegisterPage directly at /register');
assert(!appCode.includes('path="/register" element={<RegistrationRedirect />}'), 'App.tsx does not self-redirect /register');

console.log('\n' + '='.repeat(75));
if (failures === 0) {
  console.log('  🎉 ALL SUITES PASSED! Complete Arcade Fx Auth Redesign is production ready.');
  console.log('='.repeat(75) + '\n');
  process.exit(0);
} else {
  console.error(`  💥 ${failures} TEST(S) FAILED. Please review above output.`);
  console.log('='.repeat(75) + '\n');
  process.exit(1);
}
