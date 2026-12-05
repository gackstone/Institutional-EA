import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = relative => fs.readFileSync(path.resolve(relative), 'utf8');
const dashboard = read('frontend/src/pages/DashboardPage.tsx');
const insights = read('frontend/src/pages/DashboardAnalyticsPage.tsx');
const app = read('frontend/src/App.tsx');

const checks = [
  ['Dashboard loads linked accounts from the authenticated account context', dashboard.includes('useAccounts()')],
  ['Legacy portfolio summaries are grouped by currency and stay unclassified', dashboard.includes('grouped.set(currency, total)') && dashboard.includes('EXTERNAL')],
  ['Account numbers are masked by default and user-toggleable', dashboard.includes('••••') && dashboard.includes('showNumbers')],
  ['Account cards use synchronized account status and timestamp', dashboard.includes('account.is_active') && dashboard.includes('last_synced_at')],
  ['Trading activity comes from the existing trades API', dashboard.includes('api.getTrades')],
  ['Account selection is applied before opening the trading page', dashboard.includes('setSelectedAccountId(account.id); navigate(\'/bot\')')],
  ['Link-account flow uses the existing MT5 bridge', dashboard.includes('to="/bridge"')],
  ['Funding forms are explicitly preview-only and not submitted', dashboard.includes('submissions unavailable') && dashboard.includes('No money movement is started')],
  ['Personal Area navigation exposes all future account and funding sections', ['overview', 'accounts', 'deposit', 'withdraw', 'transfer', 'transactions', 'platforms', 'ea'].every(section => dashboard.includes(`id: '${section}'`))],
  ['Real, demo, and unclassified external account categories are separate', dashboard.includes("'REAL' | 'DEMO' | 'EXTERNAL'") && dashboard.includes('getAccountCategory')],
  ['Funding layouts are disabled until the provider APIs are configured', dashboard.includes('Form structure prepared') && dashboard.includes('button disabled')],
  ['Previous analytics loading and watchlist implementation is preserved', insights.includes('loadDashboardData') && insights.includes('INITIAL_WATCHLIST')],
  ['Previous dashboard insights remain reachable by route', app.includes('path="/dashboard/insights"') && app.includes('DashboardAnalyticsPage')]
];

for (const [message, passed] of checks) {
  assert.ok(passed, message);
  console.log(`✓ ${message}`);
}
console.log(`\n${checks.length} dashboard checks passed.`);
