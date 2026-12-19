import { Router } from 'express';
import * as incidentController from '../controllers/incident.controller.js';
import { auth } from '../middleware/auth.js';
import { requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  createIncidentSchema,
  updateIncidentSchema,
  changeStatusSchema,
  addNoteSchema,
  listIncidentsQuerySchema,
} from '../schemas/incident.schema.js';

const router = Router();

router.use(auth); // every incident route needs a logged-in user

const responder = requireRole('responder');

router.get('/', validate(listIncidentsQuerySchema, 'query'), incidentController.list);
router.post('/', responder, validate(createIncidentSchema), incidentController.create);
router.get('/:id', incidentController.get);
router.patch('/:id', responder, validate(updateIncidentSchema), incidentController.update);
router.post('/:id/status', responder, validate(changeStatusSchema), incidentController.changeStatus);
router.post('/:id/notes', responder, validate(addNoteSchema), incidentController.addNote);
router.delete('/:id', requireRole('admin'), incidentController.remove);

export default router;
