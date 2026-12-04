import { Router } from 'express';
import { requireUserAuth, AuthenticatedRequest } from '../middlewares/auth.middleware';
import { EconomicCalendarService } from '../services/economic.service';

const router = Router();

router.get('/events', requireUserAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const currency = req.query.currency as string;
    const impact = req.query.impact as any;
    const timezone = (req.query.timezone as string) || 'Africa/Nairobi';
    const goldOnly = req.query.goldOnly === 'true';

    const timeframe = req.query.timeframe as any;
    const upcomingOnly = req.query.upcomingOnly === 'true';
    const search = req.query.search as string;
    const limit = req.query.limit ? parseInt(String(req.query.limit), 10) : 500;

    const result = await EconomicCalendarService.getEvents({
      timeframe,
      startDate,
      endDate,
      currency,
      impact,
      timezone,
      goldOnly,
      search,
      limit,
      upcomingOnly
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/sync', requireUserAuth, async (_req: AuthenticatedRequest, res) => {
  try {
    const syncResult = await EconomicCalendarService.synchronize(true);
    res.json({ success: true, ...syncResult });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
