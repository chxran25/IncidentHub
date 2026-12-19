import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import incidentRoutes from './incident.routes.js';
import serviceRoutes from './service.routes.js';
import statsRoutes from './stats.routes.js';
import userRoutes from './user.routes.js';

// One place that lists every resource router. app.js mounts this at /api.
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/incidents', incidentRoutes);
router.use('/services', serviceRoutes);
router.use('/stats', statsRoutes);
router.use('/users', userRoutes);

export default router;
