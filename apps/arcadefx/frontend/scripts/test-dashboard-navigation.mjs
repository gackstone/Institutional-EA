import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'src/pages/DashboardPage.tsx'), 'utf8');
const wallet = fs.readFileSync(path.join(root, 'src/components/dashboard/WalletCenter.tsx'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
const expected = ['overview', 'accounts', 'wallet', 'deposit', 'withdraw', 'transfer', 'transactions', 'platforms', 'ea'];

for (const id of expected) assert.match(page, new RegExp(`id: '${id}'`), `Missing navigation section ${id}`);
assert.equal((page.match(/id: '(?:overview|accounts|wallet|deposit|withdraw|transfer|transactions|platforms|ea)'/g) || []).length, 9, 'Navigation must contain exactly nine section entries');
assert.match(page, /onClick=\{\(\) => \{ pauseNavigationAfterInteraction\(\); setSection\(item\.id\); \}\}/, 'Navigation click must change to the selected section');
assert.match(page, /sectionPath:[\s\S]*transfer: 'transfers'[\s\S]*platforms: 'trading-platform'[\s\S]*ea: 'institutional-ea'/, 'Sections must have distinct browser paths');
assert.match(app, /path="\/dashboard\/:dashboardSection"/, 'Section paths must load inside the protected dashboard');
assert.match(page, /showNavigation=\{section === 'wallet'\}/, 'Wallet sub-tabs must appear only on the Internal wallet screen');
assert.match(page, /section === 'platforms'[\s\S]*Refresh accounts[\s\S]*Open account/, 'Trading access must have one refresh and open-account action');
assert.match(page, /document\.hidden/, 'Auto movement must pause while the page is hidden');
assert.match(page, /prefers-reduced-motion: reduce/, 'Auto movement must honor reduced motion');
assert.match(page, /onPointerEnter[\s\S]*onPointerLeave[\s\S]*onFocusCapture[\s\S]*onTouchStart[\s\S]*onTouchMove[\s\S]*onTouchEnd/, 'Pointer, keyboard and touch interactions must pause movement');
for (const [section, panel] of [['deposit', 'deposit'], ['withdraw', 'withdraw'], ['transfer', 'transfer'], ['transactions', 'history']]) {
  assert.match(page, new RegExp(`section === '${section}' \\? '${panel}'`), `Dashboard section ${section} must open the ${panel} wallet panel`);
}
assert.match(wallet, /Filter by transaction type/);
assert.match(wallet, /Filter by status/);
assert.match(wallet, /Filter by currency/);
assert.match(wallet, /if \(panel === 'deposit'\)[\s\S]*fetchMethods\('DEPOSIT'/, 'Deposit view only loads its own payment methods');
assert.match(wallet, /else if \(panel === 'withdraw'\)[\s\S]*fetchMethods\('WITHDRAWAL'/, 'Withdrawal view only loads its own payment methods');
assert.equal((wallet.match(/api\.getWallets\(\)/g) || []).length, 1, 'Wallet endpoint must have one cached call site');
assert.equal((wallet.match(/api\.getWalletPaymentMethods\(kind\)/g) || []).length, 1, 'Payment-method endpoint must have one cached call site');
assert.equal((wallet.match(/api\.getWalletTransactions\(params\)/g) || []).length, 1, 'Transaction endpoint must have one cached call site');
assert.match(wallet, /error \? <div role="alert"[\s\S]*: message \? <div role="status"[\s\S]*: loading \? <div role="status"[\s\S]*: !enabled && <div role="status"/, 'Wallet screen must show at most one banner');
assert.match(wallet, /showNavigation &&[\s\S]*Wallet balances are ArcadeFX records, not broker-held funds/, 'Wallet legal notice must appear only on the internal wallet screen');
assert.match(wallet, /showNavigation && <><p[\s\S]*aria-label="Wallet actions"/, 'Wallet sub-tabs must be gated by the Internal wallet view');
assert.doesNotMatch(page, /DashboardFinancialSummary/, 'Overview must not repeat wallet and demo account summaries');
assert.match(css, /\.dashboard-section-nav \{[^}]*scroll-behavior: smooth/s);
assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.dashboard-section-nav \{ scroll-behavior: auto; \}/);
console.log('Dashboard navigation contract passed: nine sections, wallet destinations, interaction pauses, overflow scrolling, and reduced motion.');
