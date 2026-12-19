import { Router } from 'express';
import * as serviceController from '../controllers/service.controller.js';
import { auth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import { createServiceSchema, updateServiceSchema } from '../schemas/service.schema.js';

const router = Router();

router.use(auth);

const admin = requireRole('admin');

router.get('/', serviceController.list);
router.post('/', admin, validate(createServiceSchema), serviceController.create);
router.patch('/:id', admin, validate(updateServiceSchema), serviceController.update);
router.delete('/:id', admin, serviceController.remove);

export default router;
