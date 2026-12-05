import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const page = fs.readFileSync(path.join(root, 'src/pages/DashboardPage.tsx'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
const expected = ['overview', 'accounts'];

for (const id of expected) assert.match(page, new RegExp(`id: '${id}'`), `Missing navigation section ${id}`);
assert.equal((page.match(/id: '(?:overview|accounts)'/g) || []).length, 2, 'Navigation must retain only Overview and My accounts');
for (const label of ['Trading Platform', 'Institutional EA', 'Internal wallet', 'Deposit', 'Transfers', 'Transactions']) {
  assert.ok(!page.includes(`label: '${label}'`), `Removed dashboard tab ${label} must not remain`);
}
assert.match(page, /Trading access/);
assert.match(page, /provider setup placeholder/);
for (const route of ['/wallet', '/deposit', '/withdraw', '/transfers', '/transactions', '/platforms', '/trading-platform', '/institutional-ea']) {
  assert.match(app, new RegExp(`path="${route}" element=\{<Navigate to="/dashboard" replace \/>\}`), `Legacy route ${route} should redirect to the dashboard`);
}
assert.match(page, /accountsError[\s\S]*Retry/);
assert.match(css, /\.dashboard-section-nav \{[^}]*scroll-behavior: smooth/s);
assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.dashboard-section-nav \{ scroll-behavior: auto; \}/);
console.log('Dashboard navigation contract passed: retained sections, retired-route redirects, Withdraw placeholder, account retry, and responsive nav styling.');
