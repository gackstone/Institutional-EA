import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { getDatabaseAsync, IDatabase } from '../db/db';

export type WalletCurrency = 'USD' | 'KES';
export type FinancialKind = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER';

export class WalletError extends Error {
  constructor(message: string, public status = 400, public code = 'WALLET_REQUEST_INVALID') {
    super(message);
    this.name = 'WalletError';
  }
}

export function parseAmountMinor(value: unknown): number {
  const text = String(value ?? '').trim();
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(text)) throw new WalletError('Enter a positive amount with no more than two decimal places.');
  const [whole, fraction = ''] = text.split('.');
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) throw new WalletError('Amount is outside the supported range.');
  return Number(minor);
}

export function formatAmountMinor(value: unknown): string {
  const minor = Number(value);
  if (!Number.isSafeInteger(minor)) return '0.00';
  return `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, '0')}`;
}

export function validateCurrency(value: unknown): WalletCurrency {
  if (value !== 'USD' && value !== 'KES') throw new WalletError('Wallet currency must be USD or KES.');
  return value;
}

function reference(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${randomBytes(5).toString('hex').toUpperCase()}`;
}

async function requireWallet(db: IDatabase, userId: string, walletId: string, currency?: string) {
  const wallet = await db.get<any>('SELECT * FROM wallets WHERE id = ? AND user_id = ?', [walletId, userId]);
  if (!wallet) throw new WalletError('Wallet was not found for this user.', 404, 'WALLET_NOT_FOUND');
  if (wallet.status !== 'ACTIVE') throw new WalletError('This wallet is not available for transactions.', 409, 'WALLET_NOT_ACTIVE');
  if (currency && wallet.currency !== currency) throw new WalletError('Wallet currency does not match the transaction currency.', 409, 'CURRENCY_MISMATCH');
  return wallet;
}

async function ensureWallets(db: IDatabase, userId: string) {
  for (const currency of ['USD', 'KES'] as const) {
    await db.run(
      `INSERT OR IGNORE INTO wallets (id, user_id, currency, balance_minor, reserved_minor, status)
       VALUES (?, ?, ?, 0, 0, 'ACTIVE')`,
      [uuidv4(), userId, currency]
    );
  }
}

async function insertNotification(db: IDatabase, userId: string, title: string, message: string, link = '/dashboard') {
  await db.run(
    `INSERT INTO notifications (id, user_id, title, message, type, category, priority, is_read, link, created_at)
     VALUES (?, ?, ?, ?, 'SYSTEM', 'FINANCIAL', 'NORMAL', 0, ?, CURRENT_TIMESTAMP)`,
    [uuidv4(), userId, title, message, link]
  );
}

async function addLedgerPair(db: IDatabase, args: {
  reference: string; userId: string; walletId?: string | null; currency: WalletCurrency;
  amountMinor: number; walletSide: 'DEBIT' | 'CREDIT'; memo: string;
}) {
  const counterSide = args.walletSide === 'CREDIT' ? 'DEBIT' : 'CREDIT';
  await db.run(
    `INSERT INTO financial_ledger_entries (id, reference, user_id, wallet_id, currency, side, amount_minor, account_code, memo)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'USER_WALLET', ?)`,
    [uuidv4(), args.reference, args.userId, args.walletId || null, args.currency, args.walletSide, args.amountMinor, args.memo]
  );
  await db.run(
    `INSERT INTO financial_ledger_entries (id, reference, user_id, wallet_id, currency, side, amount_minor, account_code, memo)
     VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
    [uuidv4(), args.reference, args.userId, args.currency, counterSide, args.amountMinor, args.walletSide === 'CREDIT' ? 'MANUAL_DEPOSIT_CLEARING' : 'MANUAL_PAYOUT_CLEARING', args.memo]
  );
}

export class WalletService {
  static async getWallets(userId: string) {
    const db = await getDatabaseAsync();
    await ensureWallets(db, userId);
    const wallets = await db.query<any>('SELECT * FROM wallets WHERE user_id = ? ORDER BY currency', [userId]);
    return wallets.map(wallet => ({
      id: wallet.id, currency: wallet.currency, balance: formatAmountMinor(wallet.balance_minor),
      available: formatAmountMinor(Number(wallet.balance_minor) - Number(wallet.reserved_minor)),
      reserved: formatAmountMinor(wallet.reserved_minor), status: wallet.status,
      createdAt: wallet.created_at, updatedAt: wallet.updated_at
    }));
  }

  static async getTransactions(userId: string, filters: { kind?: string; status?: string; currency?: string; from?: string; to?: string; page?: number; limit?: number }) {
    const db = await getDatabaseAsync();
    const clauses = ['t.user_id = ?'];
    const params: any[] = [userId];
    if (filters.kind && ['DEPOSIT', 'WITHDRAWAL', 'TRANSFER'].includes(filters.kind)) { clauses.push('t.kind = ?'); params.push(filters.kind); }
    if (filters.status && ['PENDING', 'UNDER_REVIEW', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED', 'FAILED', 'COMPLETED'].includes(filters.status)) { clauses.push('t.status = ?'); params.push(filters.status); }
    if (filters.currency && ['USD', 'KES'].includes(filters.currency)) { clauses.push('t.currency = ?'); params.push(filters.currency); }
    if (filters.from && !Number.isNaN(Date.parse(filters.from))) { clauses.push('t.created_at >= ?'); params.push(filters.from); }
    if (filters.to && !Number.isNaN(Date.parse(filters.to))) { clauses.push('t.created_at <= ?'); params.push(filters.to); }
    const page = Math.max(1, Math.floor(filters.page || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(filters.limit || 25)));
    const where = clauses.join(' AND ');
    const total = Number((await db.get<{ count: number }>(`SELECT COUNT(*) AS count FROM financial_transactions t WHERE ${where}`, params))?.count || 0);
    const rows = await db.query<any>(
      `SELECT t.*, sw.currency AS source_currency, dw.currency AS destination_currency
       FROM financial_transactions t
       LEFT JOIN wallets sw ON sw.id = t.source_wallet_id
       LEFT JOIN wallets dw ON dw.id = t.destination_wallet_id
       WHERE ${where} ORDER BY t.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    return {
      transactions: rows.map(row => ({
        id: row.id, reference: row.reference, kind: row.kind, status: row.status,
        currency: row.currency, amount: formatAmountMinor(row.amount_minor),
        sourceCurrency: row.source_currency, destinationCurrency: row.destination_currency,
        description: row.description, createdAt: row.created_at, updatedAt: row.updated_at
      })),
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) }
    };
  }

  static async getPaymentMethods(kind?: 'DEPOSIT' | 'WITHDRAWAL') {
    const db = await getDatabaseAsync();
    const rows = await db.query<any>(
      `SELECT * FROM wallet_payment_methods WHERE is_active = 1 AND (kind = 'BOTH' OR kind = ?) ORDER BY currency, label`,
      [kind || 'DEPOSIT']
    );
    return rows.map(row => ({
      id: row.id, code: row.code, label: row.label, instructions: row.instructions,
      currency: row.currency, kind: row.kind, minAmount: formatAmountMinor(row.min_amount_minor),
      maxAmount: row.max_amount_minor == null ? null : formatAmountMinor(row.max_amount_minor)
    }));
  }

  static async submitDeposit(userId: string, input: { currency: WalletCurrency; amountMinor: number; methodId: string; senderName: string; paymentReference: string; paymentDate: string; idempotencyKey: string }) {
    const db = await getDatabaseAsync();
    return db.transaction(async tx => {
      const previous = await tx.get<any>('SELECT * FROM financial_transactions WHERE user_id = ? AND idempotency_key = ?', [userId, input.idempotencyKey]);
      if (previous) {
        if (previous.kind !== 'DEPOSIT' || previous.currency !== input.currency || Number(previous.amount_minor) !== input.amountMinor) throw new WalletError('Idempotency key was already used for a different request.', 409, 'IDEMPOTENCY_CONFLICT');
        return { transaction: previous, duplicate: true };
      }
      await ensureWallets(tx, userId);
      const wallet = await tx.get<any>('SELECT * FROM wallets WHERE user_id = ? AND currency = ?', [userId, input.currency]);
      if (!wallet || wallet.status !== 'ACTIVE') throw new WalletError('Wallet is unavailable.', 409, 'WALLET_NOT_ACTIVE');
      const method = await tx.get<any>(`SELECT * FROM wallet_payment_methods WHERE id = ? AND is_active = 1 AND currency = ? AND kind IN ('DEPOSIT', 'BOTH')`, [input.methodId, input.currency]);
      if (!method) throw new WalletError('That deposit method is unavailable for this wallet currency.', 400, 'PAYMENT_METHOD_UNAVAILABLE');
      if (input.amountMinor < Number(method.min_amount_minor || 0) || (method.max_amount_minor != null && input.amountMinor > Number(method.max_amount_minor))) throw new WalletError('Amount is outside the configured deposit limits.');
      const id = uuidv4();
      const ref = reference('DEP');
      await tx.run(`INSERT INTO financial_transactions (id, reference, user_id, kind, status, currency, amount_minor, destination_wallet_id, idempotency_key, description)
        VALUES (?, ?, ?, 'DEPOSIT', 'PENDING', ?, ?, ?, ?, 'Manual deposit request')`, [id, ref, userId, input.currency, input.amountMinor, wallet.id, input.idempotencyKey]);
      await tx.run(`INSERT INTO wallet_deposits (id, transaction_id, payment_method_id, sender_name, payment_reference, payment_date)
        VALUES (?, ?, ?, ?, ?, ?)`, [uuidv4(), id, input.methodId, input.senderName, input.paymentReference, input.paymentDate]);
      await insertNotification(tx, userId, 'Deposit submitted', `Deposit request ${ref} is pending manual review.`, '/dashboard');
      return { transaction: { id, reference: ref, kind: 'DEPOSIT', status: 'PENDING', currency: input.currency, amount_minor: input.amountMinor }, duplicate: false };
    });
  }

  static async submitWithdrawal(userId: string, input: { currency: WalletCurrency; amountMinor: number; methodId: string; payoutDetailsEncrypted: string; idempotencyKey: string }) {
    const db = await getDatabaseAsync();
    return db.transaction(async tx => {
      const previous = await tx.get<any>('SELECT * FROM financial_transactions WHERE user_id = ? AND idempotency_key = ?', [userId, input.idempotencyKey]);
      if (previous) {
        if (previous.kind !== 'WITHDRAWAL' || previous.currency !== input.currency || Number(previous.amount_minor) !== input.amountMinor) throw new WalletError('Idempotency key was already used for a different request.', 409, 'IDEMPOTENCY_CONFLICT');
        return { transaction: previous, duplicate: true };
      }
      await ensureWallets(tx, userId);
      const wallet = await tx.get<any>('SELECT * FROM wallets WHERE user_id = ? AND currency = ?', [userId, input.currency]);
      if (!wallet) throw new WalletError('Wallet is unavailable.', 409, 'WALLET_NOT_ACTIVE');
      const method = await tx.get<any>(`SELECT * FROM wallet_payment_methods WHERE id = ? AND is_active = 1 AND currency = ? AND kind IN ('WITHDRAWAL', 'BOTH')`, [input.methodId, input.currency]);
      if (!method) throw new WalletError('That withdrawal method is unavailable for this wallet currency.', 400, 'PAYOUT_METHOD_UNAVAILABLE');
      if (input.amountMinor < Number(method.min_amount_minor || 0) || (method.max_amount_minor != null && input.amountMinor > Number(method.max_amount_minor))) throw new WalletError('Amount is outside the configured withdrawal limits.');
      const reserved = await tx.run(`UPDATE wallets SET reserved_minor = reserved_minor + ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status = 'ACTIVE' AND balance_minor - reserved_minor >= ?`, [input.amountMinor, wallet.id, userId, input.amountMinor]);
      if (reserved.changes !== 1) throw new WalletError('Insufficient available wallet balance.', 409, 'INSUFFICIENT_FUNDS');
      const id = uuidv4();
      const ref = reference('WDR');
      await tx.run(`INSERT INTO financial_transactions (id, reference, user_id, kind, status, currency, amount_minor, source_wallet_id, idempotency_key, description)
        VALUES (?, ?, ?, 'WITHDRAWAL', 'PENDING', ?, ?, ?, ?, 'Manual withdrawal request')`, [id, ref, userId, input.currency, input.amountMinor, wallet.id, input.idempotencyKey]);
      await tx.run(`INSERT INTO wallet_withdrawals (id, transaction_id, payment_method_id, payout_details)
        VALUES (?, ?, ?, ?)`, [uuidv4(), id, input.methodId, input.payoutDetailsEncrypted]);
      await insertNotification(tx, userId, 'Withdrawal submitted', `Withdrawal request ${ref} is pending manual review.`, '/dashboard');
      return { transaction: { id, reference: ref, kind: 'WITHDRAWAL', status: 'PENDING', currency: input.currency, amount_minor: input.amountMinor }, duplicate: false };
    });
  }

  static async transfer(userId: string, input: { sourceWalletId: string; destinationWalletId: string; amountMinor: number; idempotencyKey: string }) {
    const db = await getDatabaseAsync();
    return db.transaction(async tx => {
      const previous = await tx.get<any>('SELECT * FROM financial_transactions WHERE user_id = ? AND idempotency_key = ?', [userId, input.idempotencyKey]);
      if (previous) {
        if (previous.kind !== 'TRANSFER' || previous.source_wallet_id !== input.sourceWalletId || previous.destination_wallet_id !== input.destinationWalletId || Number(previous.amount_minor) !== input.amountMinor) throw new WalletError('Idempotency key was already used for a different request.', 409, 'IDEMPOTENCY_CONFLICT');
        return { transaction: previous, duplicate: true };
      }
      if (input.sourceWalletId === input.destinationWalletId) throw new WalletError('Choose two different wallets for this transfer.');
      const source = await requireWallet(tx, userId, input.sourceWalletId);
      const destination = await requireWallet(tx, userId, input.destinationWalletId);
      if (source.currency !== destination.currency) throw new WalletError('Transfers between different currencies are not supported.', 409, 'CURRENCY_MISMATCH');
      const debit = await tx.run(`UPDATE wallets SET balance_minor = balance_minor - ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status = 'ACTIVE' AND balance_minor - reserved_minor >= ?`, [input.amountMinor, source.id, userId, input.amountMinor]);
      if (debit.changes !== 1) throw new WalletError('Insufficient available wallet balance.', 409, 'INSUFFICIENT_FUNDS');
      const credit = await tx.run(`UPDATE wallets SET balance_minor = balance_minor + ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND user_id = ? AND status = 'ACTIVE'`, [input.amountMinor, destination.id, userId]);
      if (credit.changes !== 1) throw new WalletError('Destination wallet is unavailable.', 409, 'WALLET_NOT_ACTIVE');
      const id = uuidv4();
      const ref = reference('TRF');
      await tx.run(`INSERT INTO financial_transactions (id, reference, user_id, kind, status, currency, amount_minor, source_wallet_id, destination_wallet_id, idempotency_key, description)
        VALUES (?, ?, ?, 'TRANSFER', 'COMPLETED', ?, ?, ?, ?, ?, 'Internal wallet transfer')`, [id, ref, userId, source.currency, input.amountMinor, source.id, destination.id, input.idempotencyKey]);
      await tx.run(`INSERT INTO financial_ledger_entries (id, reference, user_id, wallet_id, currency, side, amount_minor, account_code, memo) VALUES (?, ?, ?, ?, ?, 'DEBIT', ?, 'USER_WALLET', 'Internal wallet transfer')`, [uuidv4(), ref, userId, source.id, source.currency, input.amountMinor]);
      await tx.run(`INSERT INTO financial_ledger_entries (id, reference, user_id, wallet_id, currency, side, amount_minor, account_code, memo) VALUES (?, ?, ?, ?, ?, 'CREDIT', ?, 'USER_WALLET', 'Internal wallet transfer')`, [uuidv4(), ref, userId, destination.id, destination.currency, input.amountMinor]);
      await insertNotification(tx, userId, 'Transfer completed', `Internal transfer ${ref} was completed.`, '/dashboard');
      return { transaction: { id, reference: ref, kind: 'TRANSFER', status: 'COMPLETED', currency: source.currency, amount_minor: input.amountMinor }, duplicate: false };
    });
  }

  static async adminQueue() {
    const db = await getDatabaseAsync();
    return db.query<any>(`SELECT t.*, u.email, u.first_name, u.last_name, d.sender_name, d.payment_reference, d.payment_date,
        d.admin_note, w.payout_details, w.payout_reference
      FROM financial_transactions t JOIN users u ON u.id = t.user_id
      LEFT JOIN wallet_deposits d ON d.transaction_id = t.id
      LEFT JOIN wallet_withdrawals w ON w.transaction_id = t.id
      WHERE t.kind IN ('DEPOSIT', 'WITHDRAWAL') ORDER BY t.created_at DESC LIMIT 500`);
  }

  static async adminSummary() {
    const db = await getDatabaseAsync();
    const wallets = await db.query<any>(`SELECT currency, COUNT(*) AS wallet_count, SUM(balance_minor) AS balance_minor, SUM(reserved_minor) AS reserved_minor
      FROM wallets GROUP BY currency ORDER BY currency`);
    const pending = await db.query<any>(`SELECT kind, status, currency, COUNT(*) AS count, SUM(amount_minor) AS amount_minor
      FROM financial_transactions WHERE kind IN ('DEPOSIT','WITHDRAWAL') GROUP BY kind, status, currency ORDER BY kind, status, currency`);
    const totals = await db.get<any>('SELECT COUNT(*) AS count FROM demo_accounts WHERE status = \'ACTIVE\'');
    return { wallets, pending, activeDemoAccounts: Number(totals?.count || 0) };
  }

  static async reviewDeposit(adminId: string, transactionId: string, input: { decision: 'UNDER_REVIEW' | 'APPROVE' | 'REJECT'; reason?: string }) {
    const db = await getDatabaseAsync();
    return db.transaction(async tx => {
      const transaction = await tx.get<any>('SELECT * FROM financial_transactions WHERE id = ? AND kind = \'DEPOSIT\'', [transactionId]);
      if (!transaction) throw new WalletError('Deposit request was not found.', 404, 'TRANSACTION_NOT_FOUND');
      if (transaction.user_id === adminId) throw new WalletError('Administrators cannot approve their own deposit requests.', 403, 'SELF_APPROVAL_FORBIDDEN');
      if (input.decision === 'UNDER_REVIEW') {
        if (!['PENDING', 'UNDER_REVIEW'].includes(transaction.status)) throw new WalletError('This deposit can no longer be reviewed.', 409, 'INVALID_TRANSACTION_STATE');
        await tx.run(`UPDATE financial_transactions SET status = 'UNDER_REVIEW', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [transactionId]);
        await tx.run(`UPDATE wallet_deposits SET admin_id = ?, admin_note = ?, reviewed_at = CURRENT_TIMESTAMP WHERE transaction_id = ?`, [adminId, input.reason || null, transactionId]);
        await this.writeAdminAudit(tx, adminId, transaction.user_id, transactionId, 'DEPOSIT_UNDER_REVIEW', transaction.status, 'UNDER_REVIEW', input.reason);
        return { status: 'UNDER_REVIEW' };
      }
      if (!['PENDING', 'UNDER_REVIEW'].includes(transaction.status)) throw new WalletError('This deposit has already been resolved.', 409, 'INVALID_TRANSACTION_STATE');
      const nextStatus = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      const changed = await tx.run(`UPDATE financial_transactions SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status IN ('PENDING','UNDER_REVIEW')`, [nextStatus, transactionId]);
      if (changed.changes !== 1) throw new WalletError('Deposit was updated by another administrator. Refresh and try again.', 409, 'CONCURRENT_REVIEW');
      await tx.run(`UPDATE wallet_deposits SET admin_id = ?, admin_note = ?, reviewed_at = CURRENT_TIMESTAMP WHERE transaction_id = ?`, [adminId, input.reason || null, transactionId]);
      if (input.decision === 'APPROVE') {
        const updated = await tx.run(`UPDATE wallets SET balance_minor = balance_minor + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND status = 'ACTIVE'`, [Number(transaction.amount_minor), transaction.destination_wallet_id, transaction.user_id]);
        if (updated.changes !== 1) throw new WalletError('Destination wallet is unavailable.', 409, 'WALLET_NOT_ACTIVE');
        await addLedgerPair(tx, { reference: transaction.reference, userId: transaction.user_id, walletId: transaction.destination_wallet_id, currency: transaction.currency, amountMinor: Number(transaction.amount_minor), walletSide: 'CREDIT', memo: 'Approved manual deposit' });
        await insertNotification(tx, transaction.user_id, 'Deposit approved', `Deposit ${transaction.reference} was approved and credited to your internal wallet.`);
      } else {
        await insertNotification(tx, transaction.user_id, 'Deposit rejected', `Deposit ${transaction.reference} was rejected. ${input.reason || 'Contact support for details.'}`);
      }
      await this.writeAdminAudit(tx, adminId, transaction.user_id, transactionId, `DEPOSIT_${input.decision}`, transaction.status, nextStatus, input.reason);
      return { status: nextStatus };
    });
  }

  static async reviewWithdrawal(adminId: string, transactionId: string, input: { decision: 'APPROVE' | 'REJECT' | 'PROCESSING' | 'PAID' | 'FAILED'; payoutReference?: string; reason?: string }) {
    const db = await getDatabaseAsync();
    return db.transaction(async tx => {
      const transaction = await tx.get<any>('SELECT * FROM financial_transactions WHERE id = ? AND kind = \'WITHDRAWAL\'', [transactionId]);
      if (!transaction) throw new WalletError('Withdrawal request was not found.', 404, 'TRANSACTION_NOT_FOUND');
      if (transaction.user_id === adminId) throw new WalletError('Administrators cannot process their own withdrawal requests.', 403, 'SELF_APPROVAL_FORBIDDEN');
      const details = await tx.get<any>('SELECT * FROM wallet_withdrawals WHERE transaction_id = ?', [transactionId]);
      if (!details) throw new WalletError('Withdrawal details were not found.', 404, 'TRANSACTION_DETAILS_NOT_FOUND');
      const allowed: Record<string, string[]> = {
        APPROVE: ['PENDING', 'UNDER_REVIEW'], REJECT: ['PENDING', 'UNDER_REVIEW', 'APPROVED'],
        PROCESSING: ['APPROVED'], PAID: ['APPROVED', 'PROCESSING'], FAILED: ['APPROVED', 'PROCESSING']
      };
      if (!allowed[input.decision]?.includes(transaction.status)) throw new WalletError('This withdrawal cannot make that status transition.', 409, 'INVALID_TRANSACTION_STATE');
      if (input.decision === 'PAID' && !input.payoutReference?.trim()) throw new WalletError('Enter the external payout reference before marking a withdrawal paid.');
      const nextStatus = input.decision === 'APPROVE' ? 'APPROVED' : input.decision === 'REJECT' ? 'REJECTED' : input.decision;
      const changed = await tx.run('UPDATE financial_transactions SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = ?', [nextStatus, transactionId, transaction.status]);
      if (changed.changes !== 1) throw new WalletError('Withdrawal was updated by another administrator. Refresh and try again.', 409, 'CONCURRENT_REVIEW');
      await tx.run(`UPDATE wallet_withdrawals SET admin_id = ?, admin_note = ?, payout_reference = COALESCE(?, payout_reference),
        reviewed_at = CURRENT_TIMESTAMP, processed_at = CASE WHEN ? IN ('PAID','FAILED') THEN CURRENT_TIMESTAMP ELSE processed_at END WHERE transaction_id = ?`,
      [adminId, input.reason || null, input.payoutReference?.trim() || null, nextStatus, transactionId]);
      if (input.decision === 'REJECT' || input.decision === 'FAILED') {
        const released = await tx.run(`UPDATE wallets SET reserved_minor = reserved_minor - ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND user_id = ? AND reserved_minor >= ?`, [Number(transaction.amount_minor), transaction.source_wallet_id, transaction.user_id, Number(transaction.amount_minor)]);
        if (released.changes !== 1) throw new WalletError('Reserved funds could not be reconciled.', 409, 'RESERVATION_MISMATCH');
      }
      if (input.decision === 'PAID') {
        const paid = await tx.run(`UPDATE wallets SET balance_minor = balance_minor - ?, reserved_minor = reserved_minor - ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND user_id = ? AND balance_minor >= ? AND reserved_minor >= ?`, [Number(transaction.amount_minor), Number(transaction.amount_minor), transaction.source_wallet_id, transaction.user_id, Number(transaction.amount_minor), Number(transaction.amount_minor)]);
        if (paid.changes !== 1) throw new WalletError('Wallet reservation could not be reconciled.', 409, 'RESERVATION_MISMATCH');
        await addLedgerPair(tx, { reference: transaction.reference, userId: transaction.user_id, walletId: transaction.source_wallet_id, currency: transaction.currency, amountMinor: Number(transaction.amount_minor), walletSide: 'DEBIT', memo: 'Manually processed withdrawal' });
      }
      const notification = input.decision === 'PAID' ? 'Withdrawal marked paid' : input.decision === 'REJECT' ? 'Withdrawal rejected' : input.decision === 'FAILED' ? 'Withdrawal failed' : `Withdrawal ${nextStatus.toLowerCase()}`;
      await insertNotification(tx, transaction.user_id, notification, `Withdrawal ${transaction.reference}: ${nextStatus.toLowerCase()}. ${input.reason || ''}`.trim());
      await this.writeAdminAudit(tx, adminId, transaction.user_id, transactionId, `WITHDRAWAL_${input.decision}`, transaction.status, nextStatus, input.reason || input.payoutReference);
      return { status: nextStatus };
    });
  }

  static async savePaymentMethod(adminId: string, input: { id?: string; code: string; label: string; instructions: string; currency: WalletCurrency; kind: string; minAmountMinor: number; maxAmountMinor?: number | null; isActive?: boolean }) {
    const db = await getDatabaseAsync();
    const code = input.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
    if (!code || !input.label.trim() || !input.instructions.trim()) throw new WalletError('Method code, display name, and payment instructions are required.');
    if (!['DEPOSIT', 'WITHDRAWAL', 'BOTH'].includes(input.kind)) throw new WalletError('Select a supported payment method type.');
    if (input.minAmountMinor < 0 || (input.maxAmountMinor != null && input.maxAmountMinor < input.minAmountMinor)) throw new WalletError('Payment limits are invalid.');
    const id = input.id || uuidv4();
    await db.transaction(async tx => {
      if (input.id) {
        const previous = await tx.get<any>('SELECT * FROM wallet_payment_methods WHERE id = ?', [input.id]);
        if (!previous) throw new WalletError('Payment method was not found.', 404, 'PAYMENT_METHOD_NOT_FOUND');
        await tx.run(`UPDATE wallet_payment_methods SET code = ?, label = ?, instructions = ?, currency = ?, kind = ?, is_active = ?, min_amount_minor = ?, max_amount_minor = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [code, input.label.trim(), input.instructions.trim(), input.currency, input.kind, input.isActive === false ? 0 : 1, input.minAmountMinor, input.maxAmountMinor ?? null, id]);
        await this.writeAdminAudit(tx, adminId, null, null, 'PAYMENT_METHOD_UPDATED', JSON.stringify({ code: previous.code, active: previous.is_active }), JSON.stringify({ code, active: input.isActive !== false }), 'Payment method configuration updated');
      } else {
        await tx.run(`INSERT INTO wallet_payment_methods (id, code, label, instructions, currency, kind, is_active, min_amount_minor, max_amount_minor, created_by)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [id, code, input.label.trim(), input.instructions.trim(), input.currency, input.kind, input.isActive === false ? 0 : 1, input.minAmountMinor, input.maxAmountMinor ?? null, adminId]);
        await this.writeAdminAudit(tx, adminId, null, null, 'PAYMENT_METHOD_CREATED', null, JSON.stringify({ code, currency: input.currency, kind: input.kind }), 'Payment method configuration created');
      }
    });
    return { id, code };
  }

  private static async writeAdminAudit(db: IDatabase, adminId: string, affectedUserId: string | null, transactionId: string | null, action: string, previousState?: string | null, newState?: string | null, reason?: string) {
    await db.run(`INSERT INTO financial_audit_logs (id, admin_id, affected_user_id, transaction_id, action, previous_state, new_state, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [uuidv4(), adminId, affectedUserId, transactionId, action, previousState || null, newState || null, reason || null]);
  }
}
