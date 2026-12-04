/**
 * ArcadeFX — Binance USDT (TRC20) Direct Wallet Payments API Routes
 * Mounts on /api/v1/payments/crypto, /v1/payments/crypto, and /api/payments/crypto.
 */

import { Router, Request, Response } from 'express';
import { TronPaymentService } from '../services/billing/tronPaymentService';
import { requireUserAuth, requireAdmin, AuthenticatedRequest } from '../middlewares/auth.middleware';

const router = Router();

/**
 * GET /config
 * Public/User: returns verified display configuration and assets
 */
router.get('/config', async (_req: Request, res: Response) => {
  try {
    const config = await TronPaymentService.getConfig();
    res.json({
      success: true,
      providerDisplay: 'Binance',
      asset: 'USDT',
      network: 'TRON (TRC20)',
      blockchain: 'TRON MAINNET',
      receivingAddress: config.receivingAddress,
      tokenContract: config.tokenContract,
      description: 'Pay USDT directly to the ArcadeFX receiving wallet using the TRON network.',
      enabled: config.enabled,
      expiryMinutes: config.invoiceExpiryMinutes,
      qrCodeUrl: config.qrCodeUrl,
      logoUrl: config.logoUrl,
      instructions: [
        'Open your Binance application.',
        'Open Binance Pay or your Spot Wallet and select the cryptocurrency withdrawal/send function.',
        'Select USDT as the withdrawal/send asset.',
        'Choose the TRON (TRC20) network (never ERC20 or BEP20).',
        'Copy the ArcadeFX receiving address or scan the displayed QR code.',
        'Enter the exact USDT amount shown on your ArcadeFX invoice.',
        'Review the destination address and network carefully.',
        'Confirm and submit the transfer.',
        'Wait for the TRON blockchain transaction to be confirmed.',
        'Copy the transaction hash (TXID).',
        'Return to ArcadeFX and paste the TXID into the payment verification field.',
        'Submit for instant verification and subscription activation.'
      ],
      warning:
        'IMPORTANT: Only send USDT using the TRON (TRC20) network. Transfers using ERC20, BEP20 or other networks are not supported by this payment option. Binance withdrawal fees apply; ensure the exact amount received equals the invoice amount.'
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /invoice
 * Authenticated User: create a new invoice for a subscription purchase
 */
router.post('/invoice', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { planCode, interval = 'month' } = req.body;
    if (!planCode) {
      return res.status(400).json({ success: false, error: 'planCode is required.' });
    }

    const invoice = await TronPaymentService.createInvoice({
      userId: req.user!.userId,
      planCode,
      interval: interval === 'year' ? 'year' : 'month'
    });

    res.json({
      success: true,
      invoice
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /invoice/:id
 * Authenticated User: retrieve invoice and live verification status
 */
router.get('/invoice/:id', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const invoice = await TronPaymentService.getInvoiceById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    // Gated to invoice owner or admin
    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    if (invoice.userId !== req.user!.userId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Unauthorized access to invoice.' });
    }

    res.json({
      success: true,
      invoice
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /invoice/:id/submit-hash
 * Authenticated User: submit transaction hash (TXID) for blockchain verification
 */
router.post('/invoice/:id/submit-hash', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { txHash } = req.body;
    if (!txHash) {
      return res.status(400).json({ success: false, error: 'Transaction hash (txHash) is required.' });
    }

    const result = await TronPaymentService.submitTransactionHash(
      req.params.id,
      req.user!.userId,
      txHash
    );

    res.json({
      success: result.success,
      message: result.message,
      invoice: result.invoice
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * GET /history
 * Authenticated User: get user crypto payment history
 */
router.get('/history', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const invoices = await TronPaymentService.getUserInvoices(req.user!.userId);
    res.json({
      success: true,
      invoices,
      count: invoices.length
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// Admin Payment Management & Reconciliation Endpoints
// =========================================================================

/**
 * GET /admin/invoices
 * Admin: retrieve list of all crypto payment invoices with status filter
 */
router.get('/admin/invoices', requireUserAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const filter = String(req.query.status || 'all');
    const invoices = await TronPaymentService.adminGetInvoices(filter);
    res.json({
      success: true,
      invoices,
      count: invoices.length
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /admin/stats
 * Admin: retrieve aggregate crypto metrics (total USDT confirmed, counts)
 */
router.get('/admin/stats', requireUserAuth, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const stats = await TronPaymentService.adminGetStats();
    res.json({
      success: true,
      stats
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /admin/config
 * Admin: retrieve full backend configuration
 */
router.get('/admin/config', requireUserAuth, requireAdmin, async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const config = await TronPaymentService.getConfig();
    res.json({
      success: true,
      config
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /admin/config
 * Admin: update payment configuration (receiving address, enabled, fee settings)
 */
router.post('/admin/config', requireUserAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ipAddress = req.ip || req.socket.remoteAddress;
    const updated = await TronPaymentService.updateConfig(req.body, req.user!.userId, ipAddress);
    res.json({
      success: true,
      message: 'Binance USDT (TRC20) configuration updated successfully.',
      config: updated
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

/**
 * POST /admin/invoices/:id/reconcile
 * Admin: reconcile exceptional payment, manual confirmation, failure, or flag
 */
router.post('/admin/invoices/:id/reconcile', requireUserAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { action, notes } = req.body;
    if (!action || !['FORCE_CONFIRM', 'FORCE_FAIL', 'FLAG_REVIEW'].includes(action)) {
      return res.status(400).json({
        success: false,
        error: 'action must be one of: FORCE_CONFIRM, FORCE_FAIL, FLAG_REVIEW.'
      });
    }

    const ipAddress = req.ip || req.socket.remoteAddress;
    const reconciled = await TronPaymentService.adminReconcileInvoice(
      req.params.id,
      action,
      notes || 'Manual administrative reconciliation',
      req.user!.userId,
      ipAddress
    );

    res.json({
      success: true,
      message: `Invoice ${req.params.id} reconciled successfully [${action}].`,
      invoice: reconciled
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

export { router as cryptoPaymentRoutes };
export default router;
