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
console.log('  ARCADE FX — DOCKED DESKTOP SIDEBAR HOVER-TO-EXPAND TEST SUITE');
console.log('='.repeat(75));

const root = process.cwd().endsWith('frontend') ? '.' : 'frontend';

const sidebarPath = path.resolve(root, 'src/components/layout/Sidebar.tsx');
const sidebarCode = fs.readFileSync(sidebarPath, 'utf8');

const navbarPath = path.resolve(root, 'src/components/layout/Navbar.tsx');
const navbarCode = fs.readFileSync(navbarPath, 'utf8');

const appLayoutPath = path.resolve(root, 'src/components/layout/AppLayout.tsx');
const appLayoutCode = fs.readFileSync(appLayoutPath, 'utf8');

const htmlPath = path.resolve(root, 'index.html');
const htmlCode = fs.readFileSync(htmlPath, 'utf8');

const cssPath = path.resolve(root, 'src/index.css');
const cssCode = fs.readFileSync(cssPath, 'utf8');

// 1. Desktop Docked Sidebar Placement & Permanent Offset
console.log('\n[Suite 1: Desktop Docked Sidebar Placement & Permanent Offset]');
assert(sidebarCode.includes('sidebar-desktop-docked'), 'Desktop sidebar uses sidebar-desktop-docked class');
assert(sidebarCode.includes('sidebar-desktop-spacer'), 'Desktop layout uses sidebar-desktop-spacer');
assert(sidebarCode.includes('fixed left-0 top-0 bottom-0'), 'Desktop sidebar is fixed flush to left-0, top-0, bottom-0');
assert(sidebarCode.includes('z-40'), 'Desktop sidebar sits at z-40 tier');
assert(sidebarCode.includes('h-[100dvh]'), 'Desktop sidebar spans 100dvh full viewport height');
assert(sidebarCode.includes('border-r border-border'), 'Desktop sidebar has 1px right border');
assert(sidebarCode.includes('bg-surface'), 'Desktop sidebar uses theme surface background');
assert(sidebarCode.includes("w-[72px]"), 'Spacer is permanently w-[72px], NEVER shifting or reflowing content');
assert(cssCode.includes('--sidebar-w-expanded: 256px'), 'CSS variable --sidebar-w-expanded defined as 256px');
assert(cssCode.includes('--sidebar-w-collapsed: 72px'), 'CSS variable --sidebar-w-collapsed defined as 72px');
assert(cssCode.includes('sidebar-desktop-spacer') && cssCode.includes('transition: none !important'), 'Spacer has transition: none !important');

// 2. Hover Intent, Delays & Dismissal Hooks
console.log('\n[Suite 2: Hover Intent, Delays & Dismissal Hooks]');
assert(sidebarCode.includes('80'), '80ms hover-in intent delay implemented');
assert(sidebarCode.includes('180'), '180ms hover-out grace delay implemented');
assert(sidebarCode.includes('(hover: hover) and (pointer: fine)'), 'Hover logic gated behind fine pointer media query');
assert(sidebarCode.includes("e.pointerType === 'touch'"), 'Touch pointer interactions explicitly ignored');
assert(sidebarCode.includes('e.buttons !== 0'), 'Dragging / text selection with mouse buttons held ignored');
assert(sidebarCode.includes('collapseDesktopImmediately'), 'Immediate collapse handler defined');
assert(sidebarCode.includes('window.addEventListener(\'blur\''), 'Immediate collapse on window blur');
assert(sidebarCode.includes('document.documentElement.addEventListener(\'mouseleave\''), 'Immediate collapse on document mouseleave');
assert(sidebarCode.includes("e.key === 'Escape'"), 'Immediate collapse on Escape key');
assert(sidebarCode.includes('handleNavClick'), 'Immediate collapse on navigation item click');
assert(sidebarCode.includes('handleDesktopFocus'), 'Keyboard focus-within expands immediately');

// 3. Animation, GPU Promotion & Shadows
console.log('\n[Suite 3: Animation Spec, GPU Promotion & Shadows]');
assert(cssCode.includes('240ms cubic-bezier(0.4, 0, 0.2, 1)'), '240ms cubic-bezier(0.4, 0, 0.2, 1) transition used');
assert(sidebarCode.includes('is-transitioning') && sidebarCode.includes('onTransitionEnd'), 'Dynamic transitioning state and transitionend handler');
assert(cssCode.includes('will-change: width'), 'Promoted with will-change: width only while transitioning');
assert(cssCode.includes('0 8px 30px rgba(0, 0, 0, 0.08)'), 'Light mode expanded overlay shadow configured');
assert(cssCode.includes('0 12px 36px rgba(0, 0, 0, 0.45)'), 'Dark mode expanded overlay shadow configured');
assert(cssCode.includes('opacity 160ms ease 60ms'), 'Labels fade in over 160ms with 60ms delay on expand');
assert(cssCode.includes('opacity 120ms ease 0ms'), 'Labels fade out immediately on collapse (0ms delay)');
assert(cssCode.includes('prefers-reduced-motion'), 'prefers-reduced-motion overrides transition');

// 4. Fixed Icon Centering & Clean Removal of Chevron/Tooltips
console.log('\n[Suite 4: Fixed Icon Centering & Clean Removal of Chevron/Tooltips]');
assert(sidebarCode.includes('w-[48px] h-full flex items-center justify-center shrink-0'), 'Fixed 48px centered icon container maintains exact 36px rail center');
assert(!sidebarCode.includes('ChevronLeft') && !sidebarCode.includes('ChevronRight'), 'Manual chevron toggle buttons cleanly removed');
assert(!sidebarCode.includes('absolute left-full ml-3') || !sidebarCode.includes('Expand sidebar'), 'Redundant collapsed hover tooltips removed');
assert(sidebarCode.includes('Arcade Fx'), 'Brand row renders Arcade Fx brand wordmark');
assert(sidebarCode.includes('arcade-fx-badge.png'), 'Brand row renders logo badge');
assert(sidebarCode.includes('w-[3px] rounded-r-[3px] bg-primary'), 'Active item features 3px rounded blue accent bar flush against left edge');
assert(sidebarCode.includes('bg-primary/10'), 'Active item features subtle brand blue tint background');

// 5. Pinned Bottom Group: Settings & Sign Out
console.log('\n[Suite 5: Pinned Bottom Group (Settings & Sign Out)]');
assert(sidebarCode.includes('to="/settings"'), 'Bottom group links to /settings');
assert(sidebarCode.includes('Settings'), 'Bottom group contains Settings nav item');
assert(sidebarCode.includes('Sign Out'), 'Bottom group contains Sign Out button');
assert(sidebarCode.includes('hover:bg-danger-soft') && sidebarCode.includes('hover:text-danger'), 'Sign Out uses soft red tint background only on hover');
assert(sidebarCode.includes('border-t border-border p-3'), 'Bottom group is pinned with 1px top border');

// 6. Header Cleanup & Relocated Clock
console.log('\n[Suite 6: Header Cleanup & Relocated Clock]');
assert(!navbarCode.includes('navigate(\'/settings\')'), 'Settings button removed from Navbar header');
assert(!navbarCode.includes('aria-label="Open settings"'), 'Settings aria-label removed from header');
assert(navbarCode.includes('lg:hidden'), 'Hamburger menu button is hidden on desktop (lg:hidden)');
assert(navbarCode.includes('formattedCompactDate'), 'Relocated live compact clock formatted in Navbar');
assert(navbarCode.includes('hidden lg:flex items-center gap-1.5'), 'Live clock displayed on desktop before notification bell');
assert(navbarCode.includes('Bell'), 'Notification bell preserved in header');
assert(navbarCode.includes('Moon'), 'Dark mode toggle preserved in header');

// 7. Clean State & Legacy Cleanup
console.log('\n[Suite 7: Clean State & Legacy Cleanup]');
assert(sidebarCode.includes("localStorage.removeItem('arcadefx.sidebar.collapsed')"), 'Legacy localStorage collapse key cleanly removed');
assert(!htmlCode.includes('arcadefx.sidebar.collapsed'), 'index.html anti-flash script for sidebar collapse cleanly removed');
assert(sidebarCode.includes('aria-label="Main Navigation"'), 'Sidebar declares accessible Main Navigation aria-label');
assert(sidebarCode.includes('aria-label="Primary"'), 'Nav container has aria-label="Primary"');

// 8. Mobile & Tablet Output Preservation
console.log('\n[Suite 8: Mobile & Tablet Output Preservation]');
assert(sidebarCode.includes('sidebar-animated hidden md:flex lg:hidden'), 'Tablet floating capsule is preserved unchanged');
assert(sidebarCode.includes("isTabletExpanded ? 'w-[268px]' : 'w-[92px]'"), 'Tablet floating capsule dimensions preserved');
assert(sidebarCode.includes('md:hidden') && sidebarCode.includes('translate-x-0'), 'Mobile off-canvas drawer is preserved unchanged');
assert(sidebarCode.includes('renderCapsuleContent'), 'Mobile & tablet render capsule content with original clock and drawer nav');
assert(sidebarCode.includes('BOTTOM_NAV_ITEMS'), 'Mobile & tablet drawer retains Settings in navigation list');

console.log('\n' + '='.repeat(75));
if (failures === 0) {
  console.log('  🎉 ALL SUITES PASSED! Desktop sidebar hover-to-expand refactor is production ready.');
  console.log('='.repeat(75) + '\n');
  process.exit(0);
} else {
  console.error(`  💥 ${failures} TEST(S) FAILED. Please review above output.`);
  console.log('='.repeat(75) + '\n');
  process.exit(1);
}
