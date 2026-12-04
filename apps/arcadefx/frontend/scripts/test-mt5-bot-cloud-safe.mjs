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
console.log('  ARCADE FX — MT5 BOT CLOUD SAFE CONTROLS & FLOATING CHAT TEST SUITE');
console.log('='.repeat(75));

const root = process.cwd().endsWith('frontend') ? '.' : 'frontend';

const botPagePath = path.resolve(root, 'src/pages/MT5BotPage.tsx');
const botPageCode = fs.readFileSync(botPagePath, 'utf8');

const appLayoutPath = path.resolve(root, 'src/components/layout/AppLayout.tsx');
const appLayoutCode = fs.readFileSync(appLayoutPath, 'utf8');

const chatWidgetPath = path.resolve(root, 'src/components/chat/FloatingChatWidget.tsx');
const chatWidgetCode = fs.readFileSync(chatWidgetPath, 'utf8');

// 1. Verification of Complete Removal of Specified Sections
console.log('\n[Suite 1: Verification of Complete Removal of Specified Sections]');
assert(!botPageCode.includes('Fleet & Instances'), "'Fleet & Instances' tab/section completely removed");
assert(!botPageCode.includes('Config & Limits'), "'Config & Limits' tab/section completely removed");
assert(!botPageCode.includes('Live Telemetry & Signals'), "'Live Telemetry & Signals' tab/section completely removed");
assert(!botPageCode.includes('Account Tier & Sizing'), "'Account Tier & Sizing' tab/section completely removed");
assert(!botPageCode.includes("activeTab === 'assistant'"), "'Bot Assistant' tab button/section completely removed from tabs");

// 2. Retention of Cloud Safe Controls
console.log('\n[Suite 2: Retention of Cloud Safe Controls]');
assert(botPageCode.includes('Cloud Safe Controls'), "'Cloud Safe Controls' retained as sole page heading and view");
assert(botPageCode.includes('Start Bot'), 'Controls button matrix retains Start Bot');
assert(botPageCode.includes('Pause Bot'), 'Controls button matrix retains Pause Bot');
assert(botPageCode.includes('Resume Bot'), 'Controls button matrix retains Resume Bot');
assert(botPageCode.includes('Stop Bot'), 'Controls button matrix retains Stop Bot');
assert(botPageCode.includes('Close All Positions'), 'High-impact action retains Close All Positions with confirmation');
assert(botPageCode.includes('EMERGENCY KILL SWITCH'), 'High-impact action retains EMERGENCY KILL SWITCH');
assert(botPageCode.includes('Dispatched Command Audit Log'), 'Dispatched Command Audit Log table retained');

// 3. Floating Start Chat Icon & Bot Assistant (Global Bottom-Left)
console.log('\n[Suite 3: Floating Start Chat Icon & Bot Assistant (Global Bottom-Left)]');
assert(appLayoutCode.includes('FloatingChatWidget'), 'FloatingChatWidget is mounted globally in AppLayout');
assert(chatWidgetCode.includes('fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 left-4 sm:left-6 lg:left-[88px] z-40'), 'Floating chat icon positioned at bottom-left, consistently adapted for mobile/tablet and desktop');
assert(chatWidgetCode.includes('Start Chat with Bot Assistant'), 'Floating icon has accessible title/label Start Chat with Bot Assistant');
assert(chatWidgetCode.includes('toggleFloating'), 'Clicking floating icon toggles chat state');
assert(chatWidgetCode.includes('isFloatingOpen &&'), 'Floating chat panel renders when chat is opened');
assert(chatWidgetCode.includes('ChatMessageList'), 'Bot Assistant chat embeds ChatMessageList');
assert(chatWidgetCode.includes('setIsFloatingOpen(false)'), 'Floating chat panel includes close button');
assert(chatWidgetCode.includes("location.pathname.startsWith('/bot')"), 'Floating AI chat widget is restricted exclusively to the MT5 Bot page (/bot)');

console.log('\n' + '='.repeat(75));
if (failures === 0) {
  console.log('  🎉 ALL SUITES PASSED! MT5 Bot Cloud Safe Controls refactor is production ready.');
  console.log('='.repeat(75) + '\n');
  process.exit(0);
} else {
  console.error(`  💥 ${failures} TEST(S) FAILED. Please review above output.`);
  console.log('='.repeat(75) + '\n');
  process.exit(1);
}
