import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Router, Response } from 'express';
import { AuthenticatedRequest, requireAdmin, requireUserAuth } from '../middlewares/auth.middleware';
import { formatAmountMinor, parseAmountMinor, validateCurrency, WalletError, WalletService } from '../services/wallet.service';

const router = Router();
const operationsEnabled = () => process.env.NODE_ENV === 'test' || process.env.FINANCIAL_OPERATIONS_ENABLED === 'true';

function fail(res: Response, error: any) {
  const status = error instanceof WalletError ? error.status : /unique|duplicate/i.test(String(error?.message)) ? 409 : 500;
  const code = error instanceof WalletError ? error.code : status === 409 ? 'DUPLICATE_FINANCIAL_REQUEST' : 'FINANCIAL_REQUEST_FAILED';
  res.status(status).json({ success: false, error: { code, message: status === 500 ? 'Unable to complete the financial request.' : error.message } });
}

function requestKey(req: AuthenticatedRequest): string {
  const key = String(req.header('Idempotency-Key') || req.body?.idempotencyKey || '').trim();
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(key)) throw new WalletError('A unique Idempotency-Key header is required.', 400, 'IDEMPOTENCY_KEY_REQUIRED');
  return key;
}

function secureKey(): Buffer {
  const secret = process.env.WALLET_PAYOUT_ENCRYPTION_KEY;
  if (!secret || secret.length < 32) throw new WalletError('Withdrawal processing is not configured securely yet.', 503, 'PAYOUT_ENCRYPTION_NOT_CONFIGURED');
  return createHash('sha256').update(secret).digest();
}

function encryptPayoutDetails(value: unknown): string {
  const key = secureKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${ciphertext.toString('base64')}`;
}

function decryptPayoutDetails(value: string): string {
  try {
    const [version, ivText, tagText, cipherText] = value.split(':');
    if (version !== 'v1') throw new Error('Unsupported payout data format');
    const decipher = createDecipheriv('aes-256-gcm', secureKey(), Buffer.from(ivText, 'base64'));
    decipher.setAuthTag(Buffer.from(tagText, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(cipherText, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    throw new WalletError('Payout details cannot be decrypted; verify the configured encryption key.', 503, 'PAYOUT_DETAILS_UNAVAILABLE');
  }
}

function requireEnabled(res: Response): boolean {
  if (operationsEnabled()) return true;
  res.status(503).json({ success: false, error: { code: 'FINANCIAL_OPERATIONS_DISABLED', message: 'Wallet transactions are disabled until the operator enables the approved financial workflow.' } });
  return false;
}

router.get('/wallets', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try { res.json({ success: true, enabled: operationsEnabled(), wallets: await WalletService.getWallets(req.user!.userId) }); }
  catch (error) { fail(res, error); }
});

router.get('/payment-methods', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const kind = req.query.kind === 'WITHDRAWAL' ? 'WITHDRAWAL' : 'DEPOSIT';
    res.json({ success: true, methods: await WalletService.getPaymentMethods(kind) });
  } catch (error) { fail(res, error); }
});

router.get('/transactions', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await WalletService.getTransactions(req.user!.userId, {
      kind: String(req.query.kind || ''), status: String(req.query.status || ''), currency: String(req.query.currency || ''),
      from: String(req.query.from || ''), to: String(req.query.to || ''), page: Number(req.query.page), limit: Number(req.query.limit)
    });
    res.json({ success: true, ...result });
  } catch (error) { fail(res, error); }
});

router.post('/deposits', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!requireEnabled(res)) return;
  try {
    const currency = validateCurrency(req.body?.currency);
    const amountMinor = parseAmountMinor(req.body?.amount);
    const senderName = String(req.body?.senderName || '').trim().slice(0, 120);
    const paymentReference = String(req.body?.paymentReference || '').trim().slice(0, 120);
    const paymentDate = String(req.body?.paymentDate || '').trim();
    if (!senderName || !paymentReference || !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) || Number.isNaN(Date.parse(paymentDate))) throw new WalletError('Sender name, payment reference, and payment date are required.');
    const result = await WalletService.submitDeposit(req.user!.userId, {
      currency, amountMinor, methodId: String(req.body?.methodId || ''), senderName, paymentReference,
      paymentDate, idempotencyKey: requestKey(req)
    });
    res.status(result.duplicate ? 200 : 201).json({ success: true, duplicate: result.duplicate, transaction: result.transaction });
  } catch (error) { fail(res, error); }
});

router.post('/withdrawals', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!requireEnabled(res)) return;
  try {
    const currency = validateCurrency(req.body?.currency);
    const amountMinor = parseAmountMinor(req.body?.amount);
    const payoutDetails = req.body?.payoutDetails;
    if (!payoutDetails || typeof payoutDetails !== 'object' || Array.isArray(payoutDetails) || JSON.stringify(payoutDetails).length > 2000) throw new WalletError('Enter valid payout destination details.');
    const result = await WalletService.submitWithdrawal(req.user!.userId, {
      currency, amountMinor, methodId: String(req.body?.methodId || ''), payoutDetailsEncrypted: encryptPayoutDetails(payoutDetails),
      idempotencyKey: requestKey(req)
    });
    res.status(result.duplicate ? 200 : 201).json({ success: true, duplicate: result.duplicate, transaction: result.transaction });
  } catch (error) { fail(res, error); }
});

router.post('/transfers', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!requireEnabled(res)) return;
  try {
    const result = await WalletService.transfer(req.user!.userId, {
      sourceWalletId: String(req.body?.sourceWalletId || ''), destinationWalletId: String(req.body?.destinationWalletId || ''),
      amountMinor: parseAmountMinor(req.body?.amount), idempotencyKey: requestKey(req)
    });
    res.status(result.duplicate ? 200 : 201).json({ success: true, duplicate: result.duplicate, transaction: result.transaction });
  } catch (error) { fail(res, error); }
});

router.get('/admin/summary', requireUserAuth, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try { res.json({ success: true, enabled: operationsEnabled(), ...(await WalletService.adminSummary()) }); }
  catch (error) { fail(res, error); }
});

router.get('/admin/queue', requireUserAuth, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const rows = await WalletService.adminQueue();
    res.json({ success: true, requests: rows.map(row => ({
      id: row.id, transactionId: row.id, reference: row.reference, userId: row.user_id,
      userName: `${row.first_name || ''} ${row.last_name || ''}`.trim(), email: row.email,
      kind: row.kind, status: row.status, currency: row.currency, amount: formatAmountMinor(row.amount_minor),
      senderName: row.sender_name, paymentReference: row.payment_reference, paymentDate: row.payment_date,
      payoutDetails: row.payout_details ? decryptPayoutDetails(row.payout_details) : null,
      payoutReference: row.payout_reference, adminNote: row.admin_note, createdAt: row.created_at
    })) });
  } catch (error) { fail(res, error); }
});

router.post('/admin/deposits/:id/review', requireUserAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  if (!requireEnabled(res)) return;
  try {
    const decision = String(req.body?.decision || '').toUpperCase();
    if (!['UNDER_REVIEW', 'APPROVE', 'REJECT'].includes(decision)) throw new WalletError('Select UNDER_REVIEW, APPROVE, or REJECT.');
    if (decision === 'REJECT' && !String(req.body?.reason || '').trim()) throw new WalletError('A rejection reason is required.');
    res.json({ success: true, ...(await WalletService.reviewDeposit(req.user!.userId, req.params.id, { decision: decision as any, reason: String(req.body?.reason || '').trim() })) });
  } catch (error) { fail(res, error); }
});

router.post('/admin/withdrawals/:id/review', requireUserAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  if (!requireEnabled(res)) return;
  try {
    const decision = String(req.body?.decision || '').toUpperCase();
    if (!['APPROVE', 'REJECT', 'PROCESSING', 'PAID', 'FAILED'].includes(decision)) throw new WalletError('Select a supported withdrawal action.');
    if (['REJECT', 'FAILED'].includes(decision) && !String(req.body?.reason || '').trim()) throw new WalletError('A reason is required for rejected or failed withdrawals.');
    res.json({ success: true, ...(await WalletService.reviewWithdrawal(req.user!.userId, req.params.id, {
      decision: decision as any, payoutReference: String(req.body?.payoutReference || '').trim(), reason: String(req.body?.reason || '').trim()
    })) });
  } catch (error) { fail(res, error); }
});

router.post('/admin/payment-methods', requireUserAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const currency = validateCurrency(req.body?.currency);
    const minAmountMinor = parseAmountMinor(req.body?.minAmount ?? '0.01');
    const maxAmountMinor = req.body?.maxAmount ? parseAmountMinor(req.body.maxAmount) : null;
    const result = await WalletService.savePaymentMethod(req.user!.userId, {
      id: req.body?.id ? String(req.body.id) : undefined, code: String(req.body?.code || ''), label: String(req.body?.label || ''),
      instructions: String(req.body?.instructions || ''), currency, kind: String(req.body?.kind || 'DEPOSIT').toUpperCase(),
      minAmountMinor, maxAmountMinor, isActive: req.body?.isActive !== false
    });
    res.status(req.body?.id ? 200 : 201).json({ success: true, ...result });
  } catch (error) { fail(res, error); }
});

export default router;
