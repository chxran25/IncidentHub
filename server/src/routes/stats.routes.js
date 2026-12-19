import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { getSummary } from '../services/stats.service.js';

const router = Router();

// Small enough that a separate controller file would add nothing.
router.get('/summary', auth, async (req, res) => {
  res.json(await getSummary());
});

export default router;
