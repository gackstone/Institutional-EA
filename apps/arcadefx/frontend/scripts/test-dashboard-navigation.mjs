import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'src/pages/DashboardPage.tsx'), 'utf8');
const wallet = fs.readFileSync(path.join(root, 'src/components/dashboard/WalletCenter.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
const expected = ['overview', 'accounts', 'wallet', 'deposit', 'withdraw', 'transfer', 'transactions', 'platforms', 'ea'];

for (const id of expected) assert.match(page, new RegExp(`id: '${id}'`), `Missing navigation section ${id}`);
assert.equal((page.match(/id: '(?:overview|accounts|wallet|deposit|withdraw|transfer|transactions|platforms|ea)'/g) || []).length, 9, 'Navigation must contain exactly nine section entries');
assert.match(page, /onClick=\{\(\) => \{ pauseNavigationAfterInteraction\(\); setSection\(item\.id\); \}\}/, 'Navigation click must change to the selected section');
assert.match(page, /document\.hidden/, 'Auto movement must pause while the page is hidden');
assert.match(page, /prefers-reduced-motion: reduce/, 'Auto movement must honor reduced motion');
assert.match(page, /onPointerEnter[\s\S]*onPointerLeave[\s\S]*onFocusCapture[\s\S]*onTouchStart[\s\S]*onTouchMove[\s\S]*onTouchEnd/, 'Pointer, keyboard and touch interactions must pause movement');
for (const [section, panel] of [['deposit', 'deposit'], ['withdraw', 'withdraw'], ['transfer', 'transfer'], ['transactions', 'history']]) {
  assert.match(page, new RegExp(`section === '${section}' \\? '${panel}'`), `Dashboard section ${section} must open the ${panel} wallet panel`);
}
assert.match(wallet, /Filter by transaction type/);
assert.match(wallet, /Filter by status/);
assert.match(wallet, /Filter by currency/);
assert.match(css, /\.dashboard-section-nav \{[^}]*scroll-behavior: smooth/s);
assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.dashboard-section-nav \{ scroll-behavior: auto; \}/);
console.log('Dashboard navigation contract passed: nine sections, wallet destinations, interaction pauses, overflow scrolling, and reduced motion.');
