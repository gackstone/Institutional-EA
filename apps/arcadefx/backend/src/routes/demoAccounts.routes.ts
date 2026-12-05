import { Router, Response } from 'express';
import { AuthenticatedRequest, requireUserAuth } from '../middlewares/auth.middleware';
import { DemoAccountService } from '../services/demoAccount.service';
import { WalletError } from '../services/wallet.service';

const router = Router();
function fail(res: Response, error: any) {
  const status = error instanceof WalletError ? error.status : 500;
  res.status(status).json({ success: false, error: { code: error.code || 'DEMO_ACCOUNT_REQUEST_FAILED', message: status === 500 ? 'Unable to complete the demo account request.' : error.message } });
}
router.get('/', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try { res.json({ success: true, accounts: await DemoAccountService.list(req.user!.userId) }); } catch (e) { fail(res, e); }
});
router.get('/:id', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try { res.json({ success: true, account: await DemoAccountService.getById(req.user!.userId, req.params.id) }); } catch (e) { fail(res, e); }
});
router.post('/', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const account = await DemoAccountService.create(req.user!.userId, { name: String(req.body?.name || ''), currency: String(req.body?.currency || ''), startingBalance: req.body?.startingBalance, leverage: Number(req.body?.leverage), accountType: String(req.body?.accountType || 'STANDARD'), description: String(req.body?.description || '') });
    res.status(201).json({ success: true, account });
  } catch (e) { fail(res, e); }
});
router.patch('/:id', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try { await DemoAccountService.rename(req.user!.userId, req.params.id, String(req.body?.name || '')); res.json({ success: true }); } catch (e) { fail(res, e); }
});
router.post('/:id/reset', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try { res.json({ success: true, ...await DemoAccountService.reset(req.user!.userId, req.params.id) }); } catch (e) { fail(res, e); }
});
router.delete('/:id', requireUserAuth, async (req: AuthenticatedRequest, res: Response) => {
  try { await DemoAccountService.close(req.user!.userId, req.params.id); res.json({ success: true }); } catch (e) { fail(res, e); }
});
export default router;
