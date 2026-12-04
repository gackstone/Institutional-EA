import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('Testing TradingView Charts, Workspace Persistence, Light/Dark Themes & Responsive Navigation/Header...');

const root = process.cwd().endsWith('frontend') ? '.' : 'frontend';

// File contents
const tvSymbolsPath = path.resolve(root, 'src/config/tradingViewSymbols.ts');
const workspaceStoragePath = path.resolve(root, 'src/utils/chartWorkspaceStorage.ts');
const chartsPagePath = path.resolve(root, 'src/pages/ChartsPage.tsx');
const tvChartPath = path.resolve(root, 'src/components/chart/TradingViewAdvancedChart.tsx');
const mt5ChartPath = path.resolve(root, 'src/components/chart/TradingChart.tsx');
const indexCssPath = path.resolve(root, 'src/index.css');
const themeContextPath = path.resolve(root, 'src/context/ThemeContext.tsx');
const mobileNavPath = path.resolve(root, 'src/components/layout/MobileBottomNav.tsx');
const navbarPath = path.resolve(root, 'src/components/layout/Navbar.tsx');

const tvSymbolsContent = fs.readFileSync(tvSymbolsPath, 'utf8');
const workspaceStorageContent = fs.readFileSync(workspaceStoragePath, 'utf8');
const chartsPageContent = fs.readFileSync(chartsPagePath, 'utf8');
const tvChartContent = fs.readFileSync(tvChartPath, 'utf8');
const mt5ChartContent = fs.readFileSync(mt5ChartPath, 'utf8');
const indexCssContent = fs.readFileSync(indexCssPath, 'utf8');
const themeContextContent = fs.readFileSync(themeContextPath, 'utf8');
const mobileNavContent = fs.readFileSync(mobileNavPath, 'utf8');
const navbarContent = fs.readFileSync(navbarPath, 'utf8');

// 1. Verify XAUUSD defaults to OANDA:XAUUSD
assert.ok(tvSymbolsContent.includes("'OANDA:XAUUSD'"), 'XAUUSD must map to OANDA:XAUUSD');

// 2. Verify EURUSD defaults to FX:EURUSD
assert.ok(tvSymbolsContent.includes("'FX:EURUSD'"), 'EURUSD must map to FX:EURUSD');

// 3. Verify USDJPY defaults to FX:USDJPY
assert.ok(tvSymbolsContent.includes("'FX:USDJPY'"), 'USDJPY must map to FX:USDJPY');

// 4. Verify GBPUSD defaults to FX:GBPUSD
assert.ok(tvSymbolsContent.includes("'FX:GBPUSD'"), 'GBPUSD must map to FX:GBPUSD');

// 5. Verify US30 defaults to FOREXCOM:DJI or TVC:DJI
assert.ok(
  tvSymbolsContent.includes("'FOREXCOM:DJI'") || tvSymbolsContent.includes("'TVC:DJI'"),
  'US30 must map to FOREXCOM:DJI or TVC:DJI'
);

// 6. Verify NAS100 defaults to FOREXCOM:NSXUSD or NASDAQ:NDX
assert.ok(
  tvSymbolsContent.includes("'FOREXCOM:NSXUSD'") || tvSymbolsContent.includes("'NASDAQ:NDX'"),
  'NAS100 must map to FOREXCOM:NSXUSD or NASDAQ:NDX'
);

// 7. Verify SPX500 defaults to FOREXCOM:SPXUSD or SP:SPX
assert.ok(
  tvSymbolsContent.includes("'FOREXCOM:SPXUSD'") || tvSymbolsContent.includes("'SP:SPX'"),
  'SPX500 must map to FOREXCOM:SPXUSD or SP:SPX'
);

// 8. Verify BTCUSD defaults to BINANCE:BTCUSDT or COINBASE:BTCUSD
assert.ok(
  tvSymbolsContent.includes("'BINANCE:BTCUSDT'") || tvSymbolsContent.includes("'COINBASE:BTCUSD'"),
  'BTCUSD must map to BINANCE:BTCUSDT or COINBASE:BTCUSD'
);

// 9. Verify Complete Removal of Market Catalog Left Column in ChartsPage.tsx
assert.ok(!chartsPageContent.includes('lg:grid-cols-12'), 'Obsolete 12-column catalog grid split must be removed');
assert.ok(!chartsPageContent.includes('lg:col-span-3'), 'Obsolete 3-column Market Catalog rail must be removed');
assert.ok(!chartsPageContent.includes('lg:col-span-9'), 'Obsolete 9-column chart restriction must be removed');
assert.ok(!chartsPageContent.includes('item.spread'), 'Catalog spread cards must be removed from ChartsPage');

// 10. Verify Full-Workspace Chart Expansion & Pure TradingView Experience in ChartsPage.tsx
assert.ok(chartsPageContent.includes('TradingViewAdvancedChart'), 'ChartsPage must import TradingViewAdvancedChart');
assert.ok(chartsPageContent.includes('<TradingViewAdvancedChart'), 'ChartsPage must render <TradingViewAdvancedChart');
assert.ok(chartsPageContent.includes('height="100%"'), 'ChartsPage must expand chart height to 100% of workspace');
assert.ok(chartsPageContent.includes('100dvh'), 'ChartsPage must size workspace container relative to dynamic viewport height');
assert.ok(!chartsPageContent.includes('Select trading instrument'), 'ChartsPage must remove external symbol selector dropdown');
assert.ok(!chartsPageContent.includes('Indicators & Workspace'), 'ChartsPage must remove external Indicators & Workspace controls');
assert.ok(!chartsPageContent.includes('MT5 Trades'), 'ChartsPage must remove external MT5 Trades button');
assert.ok(chartsPageContent.includes('useTheme()'), 'ChartsPage must synchronize theme via useTheme()');

// 11. Verify Session & Cookie Persistence for Workspace, Indicators, and Drawings
assert.ok(
  workspaceStorageContent.includes("WORKSPACE_COOKIE_NAME = 'arcadefx_chart_workspace'"),
  'Must persist workspace state in arcadefx_chart_workspace cookie'
);
assert.ok(
  workspaceStorageContent.includes("WORKSPACE_STORAGE_KEY = 'arcadefx_chart_workspace_v1'"),
  'Must persist workspace state in localStorage'
);
assert.ok(
  workspaceStorageContent.includes('loadSymbolDrawings') && workspaceStorageContent.includes('saveSymbolDrawings'),
  'Must persist per-symbol drawings in localStorage and cookies'
);
assert.ok(
  mt5ChartContent.includes('loadSymbolDrawings') && mt5ChartContent.includes('saveSymbolDrawings'),
  'TradingChart must load and save per-symbol drawings across sessions'
);

// 12. Verify TradingViewAdvancedChart.tsx availability and indicator persistence
assert.ok(
  tvChartContent.includes('https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'),
  'Must use official TradingView embed script'
);
assert.ok(
  tvChartContent.includes('https://www.tradingview-widget.com/embed-widget/advanced-chart/'),
  'Must include official TradingView widget iframe fallback URL'
);
assert.ok(
  !tvChartContent.includes("widgetInner.querySelector('iframe')"),
  'REGRESSION: Must never query iframe on detached widgetInner'
);
assert.ok(
  tvChartContent.includes("widgetContainer.querySelector('iframe')"),
  'Must query iframe on widgetContainer where TradingView mounts the iframe'
);
assert.ok(tvChartContent.includes('resolveTradingViewStudies'), 'Must pass persisted studies to TradingView widget');

// 13. Verify Centralized TradingView Light & Dark Theme Tokens in index.css, ThemeContext, and Chart Components
const requiredCssTokens = [
  '--app-background: #ffffff',
  '--chart-background: #ffffff',
  '--surface-secondary: #f0f3fa',
  '--text-primary: #131722',
  '--text-heading: #111827',
  '--text-body: #1f2937',
  '--text-secondary: #374151',
  '--text-muted: #374151',
  '--text-subtle: #4b5563',
  '--text-label: #374151',
  '--text-input: #111827',
  '--text-placeholder: #4b5563',
  '--text-nav: #1f2937',
  '--text-table: #1f2937',
  '--text-disabled: #6b7280',
  '--border-color: #e0e3eb',
  '--chart-grid: #e6e8ef',
  '--candle-bullish: #089981',
  '--candle-bearish: #f23645',
  '--app-background: #000000',
  '--chart-background: #000000',
  '--surface-secondary: #131722',
  '--text-primary: #d1d4dc',
  '--text-secondary: #9ca3af',
  '--text-muted: #8a919e',
  '--border-color: #2a2e39',
  '--chart-grid: #1c1f26'
];
for (const token of requiredCssTokens) {
  assert.ok(indexCssContent.toLowerCase().includes(token), `index.css must define TradingView token: ${token}`);
}

assert.ok(tvChartContent.includes('TV_THEME_PALETTE'), 'TradingViewAdvancedChart must define TV_THEME_PALETTE');
assert.ok(
  tvChartContent.includes('backgroundColor: activePalette.backgroundColor') &&
    tvChartContent.includes('gridColor: activePalette.gridColor'),
  'TradingViewAdvancedChart must pass explicit backgroundColor and gridColor to TradingView widget'
);
assert.ok(
  mt5ChartContent.includes('useTheme()') && mt5ChartContent.includes('#089981') && mt5ChartContent.includes('#f23645'),
  'TradingChart must synchronize with useTheme() and use TradingView candle colors (#089981 / #f23645)'
);
assert.ok(
  themeContextContent.includes("root.setAttribute('data-theme'"),
  'ThemeContext must synchronize both .dark class and data-theme attribute'
);

// 14. Verify Mobile/Tablet Bottom Navigation (Home, Charts, MT5 Bot, News, Journal in exact order, no More, no backdrop-blur)
const homeIdx = mobileNavContent.indexOf("label: 'Home'");
const chartsIdx = mobileNavContent.indexOf("label: 'Charts'");
const botIdx = mobileNavContent.indexOf("label: 'MT5 Bot'");
const newsIdx = mobileNavContent.indexOf("label: 'News'");
const journalIdx = mobileNavContent.indexOf("label: 'Journal'");
assert.ok(
  homeIdx > -1 && chartsIdx > homeIdx && botIdx > chartsIdx && newsIdx > botIdx && journalIdx > newsIdx,
  'MobileBottomNav must render Home, Charts, MT5 Bot, News, and Journal in exact order'
);
assert.ok(mobileNavContent.includes("to: '/bot'"), 'MT5 Bot tab must route to /bot');
assert.ok(mobileNavContent.includes("to: '/journal'"), 'Journal tab must route to /journal');
assert.ok(!mobileNavContent.includes('<span>More</span>'), 'More tab must be replaced by Journal');
assert.ok(!mobileNavContent.includes('backdrop-blur'), 'MobileBottomNav must not use backdrop-blur glassmorphism');
assert.ok(mobileNavContent.includes("backdropFilter: 'none'"), 'MobileBottomNav must explicitly disable backdropFilter');

// 15. Verify Header Redesign (Menu, Search on left; Notifications, Theme Toggle on right; no backdrop-blur)
const menuBtnIdx = navbarContent.indexOf('aria-label="Toggle navigation menu"');
const searchBtnIdx = navbarContent.indexOf('aria-label="Open global search"');
const notifBtnIdx = navbarContent.indexOf('aria-label="Open notifications"');
const themeBtnIdx = navbarContent.indexOf('onClick={toggleTheme}');
assert.ok(
  menuBtnIdx > -1 &&
    searchBtnIdx > menuBtnIdx &&
    notifBtnIdx > searchBtnIdx &&
    themeBtnIdx > notifBtnIdx,
  'Navbar must render Menu, Search, Notifications, and Theme Toggle in exact order'
);
assert.ok(!navbarContent.includes('backdrop-blur'), 'Navbar must not use backdrop-blur glassmorphism');
assert.ok(navbarContent.includes('aria-label="Global Search"'), 'Navbar must include functional Global Search dialog');

// 16. Verify High-Contrast Light-Mode Typography Hierarchy & WCAG 2.2 AA Contrast Ratios (>= 4.5:1)
function srgbToLinear(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function luminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}
function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const brightest = Math.max(l1, l2);
  const darkest = Math.min(l1, l2);
  return (brightest + 0.05) / (darkest + 0.05);
}

const lightModeTextTokens = [
  { name: '--text-primary', hex: '#131722', minRatio: 15.0 },
  { name: '--text-heading', hex: '#111827', minRatio: 15.0 },
  { name: '--text-body', hex: '#1f2937', minRatio: 12.0 },
  { name: '--text-secondary', hex: '#374151', minRatio: 7.0 },
  { name: '--text-muted', hex: '#374151', minRatio: 7.0 },
  { name: '--text-label', hex: '#374151', minRatio: 7.0 },
  { name: '--text-input', hex: '#111827', minRatio: 15.0 },
  { name: '--text-placeholder', hex: '#4b5563', minRatio: 4.5 },
  { name: '--text-subtle', hex: '#4b5563', minRatio: 4.5 },
  { name: '--text-nav', hex: '#1f2937', minRatio: 12.0 },
  { name: '--text-table', hex: '#1f2937', minRatio: 12.0 },
  { name: '--text-disabled', hex: '#6b7280', minRatio: 4.5 }
];

for (const token of lightModeTextTokens) {
  const ratioWhite = contrastRatio(token.hex, '#FFFFFF');
  const ratioSecondary = contrastRatio(token.hex, '#F0F3FA');
  assert.ok(
    ratioWhite >= token.minRatio,
    `Light-mode ${token.name} (${token.hex}) must have >= ${token.minRatio}:1 contrast on #FFFFFF (got ${ratioWhite.toFixed(2)}:1)`
  );
  if (token.name !== '--text-disabled') {
    assert.ok(
      ratioSecondary >= 4.5,
      `Light-mode ${token.name} (${token.hex}) must exceed WCAG AA 4.5:1 contrast on #F0F3FA (got ${ratioSecondary.toFixed(2)}:1)`
    );
  }
}

assert.ok(
  tvChartContent.includes("secondaryTextColor: '#374151'"),
  'TradingViewAdvancedChart light palette must use #374151 for high-contrast secondaryTextColor'
);

console.log('✓ All 16 TradingView Chart, Workspace Persistence, Theme, Navigation & Light-Mode Typography Contrast checks passed!');
