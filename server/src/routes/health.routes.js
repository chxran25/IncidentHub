import { Router } from 'express';
import mongoose from 'mongoose';

const router = Router();

// mongoose.connection.readyState is a number; map it to something readable.
const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

// GET /api/health: used by humans, uptime monitors and load balancers to ask
// "is this instance alive and can it reach the DB?"
router.get('/', (req, res) => {
  const db = DB_STATES[mongoose.connection.readyState] ?? 'unknown';
  const healthy = db === 'connected';

  // 503 Service Unavailable tells a load balancer to stop sending traffic here.
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',version: '1.0.0',
    db,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

export default router;
