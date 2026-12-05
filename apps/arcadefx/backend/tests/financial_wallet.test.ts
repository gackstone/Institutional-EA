import { getDatabase, initDatabase } from '../src/db/db';
import { AuthService } from '../src/services/auth.service';
import { WalletService } from '../src/services/wallet.service';
import { DemoAccountService } from '../src/services/demoAccount.service';

describe('ArcadeFX internal wallet accounting', () => {
  let userId: string;
  let adminId: string;
  let depositMethodId: string;
  let withdrawalMethodId: string;

  beforeAll(async () => {
    await initDatabase();
    const user = await AuthService.register({ email: `wallet-user-${Date.now()}@example.test`, password: 'StrongPassword123!', firstName: 'Wallet', lastName: 'User', currency: 'USD' });
    const admin = await AuthService.register({ email: `wallet-admin-${Date.now()}@example.test`, password: 'StrongPassword123!', firstName: 'Wallet', lastName: 'Admin', currency: 'USD' });
    userId = user.user.id;
    adminId = admin.user.id;
    await getDatabase().run("UPDATE users SET role = 'ADMIN' WHERE id = ?", [adminId]);
    const deposit = await WalletService.savePaymentMethod(adminId, { code: `TEST_DEP_${Date.now()}`, label: 'Test deposit', instructions: 'Manual verification only', currency: 'USD', kind: 'DEPOSIT', minAmountMinor: 100 });
    const withdrawal = await WalletService.savePaymentMethod(adminId, { code: `TEST_WDR_${Date.now()}`, label: 'Test withdrawal', instructions: 'Manual payout only', currency: 'USD', kind: 'WITHDRAWAL', minAmountMinor: 100 });
    depositMethodId = deposit.id;
    withdrawalMethodId = withdrawal.id;
  });

  it('creates zeroed USD and KES wallets without granting funds', async () => {
    const wallets = await WalletService.getWallets(userId);
    expect(wallets.map(wallet => wallet.currency).sort()).toEqual(['KES', 'USD']);
    expect(wallets.every(wallet => wallet.balance === '0.00' && wallet.available === '0.00')).toBe(true);
  });

  it('provisions, renames, resets, and closes isolated virtual demo accounts', async () => {
    const account = await DemoAccountService.create(userId, { name: 'Practice', currency: 'USD', startingBalance: '5000', leverage: 100, accountType: 'STANDARD' });
    expect(account.balance).toBe('5000.00');
    await DemoAccountService.rename(userId, account.id, 'Practice Two');
    const reset = await DemoAccountService.reset(userId, account.id);
    expect(reset).toEqual({ balance: '5000.00', currency: 'USD' });
    const rows = await DemoAccountService.list(userId);
    expect(rows[0].name).toBe('Practice Two');
    expect(Number(rows[0].balance_minor)).toBe(500000);
    await DemoAccountService.close(userId, account.id);
    expect((await DemoAccountService.list(userId))[0].status).toBe('CLOSED');
    expect((await WalletService.getWallets(userId)).find(wallet => wallet.currency === 'USD')?.balance).toBe('0.00');
  });

  it('credits an approved deposit exactly once and blocks repeat approval', async () => {
    const request = await WalletService.submitDeposit(userId, { currency: 'USD', amountMinor: 12345, methodId: depositMethodId, senderName: 'Test Sender', paymentReference: `PAY-${Date.now()}`, paymentDate: '2026-12-05', idempotencyKey: `deposit-${Date.now()}` });
    await expect(WalletService.reviewDeposit(adminId, request.transaction.id, { decision: 'APPROVE' })).resolves.toEqual({ status: 'APPROVED' });
    await expect(WalletService.reviewDeposit(adminId, request.transaction.id, { decision: 'APPROVE' })).rejects.toMatchObject({ code: 'INVALID_TRANSACTION_STATE' });
    const wallet = (await WalletService.getWallets(userId)).find(item => item.currency === 'USD');
    expect(wallet?.balance).toBe('123.45');
    const ledger = await getDatabase().query<any>('SELECT side, amount_minor FROM financial_ledger_entries WHERE reference = ?', [request.transaction.reference]);
    expect(ledger).toHaveLength(2);
    expect(ledger.reduce((sum, row) => sum + (row.side === 'DEBIT' ? Number(row.amount_minor) : -Number(row.amount_minor)), 0)).toBe(0);
    await expect(getDatabase().run('DELETE FROM financial_ledger_entries WHERE reference = ?', [request.transaction.reference])).rejects.toThrow(/immutable/i);
  });

  it('reserves withdrawals, releases rejected funds, and finalizes paid withdrawals once', async () => {
    const first = await WalletService.submitWithdrawal(userId, { currency: 'USD', amountMinor: 2000, methodId: withdrawalMethodId, payoutDetailsEncrypted: 'test-encrypted-payload', idempotencyKey: `withdraw-reject-${Date.now()}` });
    let wallet = (await WalletService.getWallets(userId)).find(item => item.currency === 'USD');
    expect(wallet?.reserved).toBe('20.00');
    await WalletService.reviewWithdrawal(adminId, first.transaction.id, { decision: 'REJECT', reason: 'Test rejection' });
    wallet = (await WalletService.getWallets(userId)).find(item => item.currency === 'USD');
    expect(wallet?.reserved).toBe('0.00');

    const second = await WalletService.submitWithdrawal(userId, { currency: 'USD', amountMinor: 5000, methodId: withdrawalMethodId, payoutDetailsEncrypted: 'test-encrypted-payload', idempotencyKey: `withdraw-paid-${Date.now()}` });
    await WalletService.reviewWithdrawal(adminId, second.transaction.id, { decision: 'APPROVE' });
    await WalletService.reviewWithdrawal(adminId, second.transaction.id, { decision: 'PAID', payoutReference: `EXT-${Date.now()}` });
    await expect(WalletService.reviewWithdrawal(adminId, second.transaction.id, { decision: 'PAID', payoutReference: 'DUPLICATE' })).rejects.toMatchObject({ code: 'INVALID_TRANSACTION_STATE' });
    wallet = (await WalletService.getWallets(userId)).find(item => item.currency === 'USD');
    expect(wallet?.balance).toBe('73.45');
    expect(wallet?.reserved).toBe('0.00');
  });
});
