import { Router } from 'express';
import { auth } from '../middleware/auth.js';
import { User } from '../models/User.js';

const router = Router();

// People who can be assigned an incident (responders and admins).
// Used by the assignee dropdown. Only name/role are exposed.
router.get('/assignable', auth, async (req, res) => {
  const users = await User.find({ role: { $in: ['responder', 'admin'] } })
    .select('name role')
    .sort('name');
  res.json({ users });
});

export default router;
