import assert from 'node:assert/strict';

// Test financial color system directly
import {
  getFinancialSign,
  getFinancialColorClass,
  getFinancialBadgeClass,
  formatSignedCurrency,
  formatSignedValue,
  getOrderTypeBadgeClass,
  getOrderTypeTextClass
} from '../src/utils/financialColors.ts';

console.log('--- RUNNING ARCADEFX FINANCIAL COLOR SYSTEM TESTS ---');

// 1. User Prompt Exact Test Cases: Positive deals MUST display GREEN (text-profit)
const positiveSamples = [2105.31, 267.40, 267.50, 136.60, 137.40, 27.57, 27.43, 0.01];
for (const val of positiveSamples) {
  assert.equal(getFinancialSign(val), 'profit', `Expected ${val} to have profit sign`);
  assert.equal(getFinancialColorClass(val), 'text-profit', `Expected ${val} to have text-profit class (GREEN)`);
  assert.ok(getFinancialBadgeClass(val).includes('text-profit'), `Badge for ${val} should include text-profit`);
  assert.ok(getFinancialBadgeClass(val).includes('bg-emerald-500/10'), `Badge for ${val} should include emerald bg`);
}
console.log('✓ PASS: All positive deals & profits display in GREEN (text-profit)');

// 2. User Prompt Exact Test Cases: Losing deals MUST display RED (text-loss)
const negativeSamples = [-120.50, -85.30, -250.00, -0.01];
for (const val of negativeSamples) {
  assert.equal(getFinancialSign(val), 'loss', `Expected ${val} to have loss sign`);
  assert.equal(getFinancialColorClass(val), 'text-loss', `Expected ${val} to have text-loss class (RED)`);
  assert.ok(getFinancialBadgeClass(val).includes('text-loss'), `Badge for ${val} should include text-loss`);
  assert.ok(getFinancialBadgeClass(val).includes('bg-rose-500/10'), `Badge for ${val} should include rose bg`);
}
console.log('✓ PASS: All losing deals display in RED (text-loss)');

// 3. Zero / Non-performance / Neutral values MUST display NEUTRAL GREY
const zeroSamples = [0, 0.00, -0.00, null, undefined, '', NaN];
for (const val of zeroSamples) {
  assert.equal(getFinancialSign(val), 'neutral', `Expected ${val} to have neutral sign`);
  assert.equal(getFinancialColorClass(val), 'text-content-muted', `Expected ${val} to have text-content-muted class`);
}
console.log('✓ PASS: Zero and neutral values display in neutral grey (text-content-muted)');

// 4. Direction Independence Rule: NEVER infer profitability from BUY or SELL
// Case A: Profitable SELL trade
const profitableSellTrade = { type: 'SELL', profit: 267.40 };
assert.equal(getOrderTypeTextClass(profitableSellTrade.type), 'text-purple-600 dark:text-purple-400');
assert.equal(getFinancialColorClass(profitableSellTrade.profit), 'text-profit', 'Profitable SELL must be GREEN');

// Case B: Losing BUY trade
const losingBuyTrade = { type: 'BUY', profit: -120.50 };
assert.equal(getOrderTypeTextClass(losingBuyTrade.type), 'text-blue-600 dark:text-blue-400');
assert.equal(getFinancialColorClass(losingBuyTrade.profit), 'text-loss', 'Losing BUY must be RED');

// Order badges must NOT use profit/loss green/red
assert.ok(!getOrderTypeBadgeClass('BUY').includes('text-profit'));
assert.ok(!getOrderTypeBadgeClass('BUY').includes('text-loss'));
assert.ok(!getOrderTypeBadgeClass('SELL').includes('text-profit'));
assert.ok(!getOrderTypeBadgeClass('SELL').includes('text-loss'));
console.log('✓ PASS: BUY and SELL directions are strictly decoupled from profit/loss');

// 5. Currency Formatting
assert.equal(formatSignedCurrency(267.40), '+$267.40');
assert.equal(formatSignedCurrency(2105.31), '+$2105.31');
assert.equal(formatSignedCurrency(-120.50), '-$120.50');
assert.equal(formatSignedCurrency(0), '$0.00');
assert.equal(formatSignedCurrency(null), '$0.00');
console.log('✓ PASS: formatSignedCurrency correctly formats signed monetary amounts');

// 6. Number formatting
assert.equal(formatSignedValue(267.40), '+267.40');
assert.equal(formatSignedValue(-120.50), '-120.50');
assert.equal(formatSignedValue(0), '0.00');
console.log('✓ PASS: formatSignedValue correctly formats signed numbers');

// 7. Trading Journal Specific Direction Color Requirements
// - BUY = Blue
// - SELL = Red
// - PROFIT = Green
// - LOSS = Red
import {
  getJournalDirectionTextClass,
  getJournalDirectionBadgeClass
} from '../src/utils/financialColors.ts';

assert.equal(getJournalDirectionTextClass('BUY'), 'text-blue-600 dark:text-blue-400');
assert.equal(getJournalDirectionTextClass('buy'), 'text-blue-600 dark:text-blue-400');
assert.equal(getJournalDirectionTextClass('SELL'), 'text-loss');
assert.equal(getJournalDirectionTextClass('sell'), 'text-loss');

assert.ok(getJournalDirectionBadgeClass('BUY').includes('text-blue-600 dark:text-blue-400'));
assert.ok(getJournalDirectionBadgeClass('BUY').includes('bg-blue-500/10'));
assert.ok(getJournalDirectionBadgeClass('SELL').includes('text-loss'));
assert.ok(getJournalDirectionBadgeClass('SELL').includes('bg-danger/10'));
console.log('✓ PASS: Trading Journal SELL is Red, BUY is Blue, isolated to JournalPage');

console.log('--- ALL FINANCIAL COLOR SYSTEM TESTS PASSED SUCCESSFULLY! ---');
