import { Router } from 'express';
import healthRoutes from './health.routes.js';

// One place that lists every resource router. app.js mounts this at /api.
const router = Router();

router.use('/health', healthRoutes);

export default router;
