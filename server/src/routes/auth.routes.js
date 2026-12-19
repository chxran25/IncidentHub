import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as authController from '../controllers/auth.controller.js';
import { auth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { registerSchema, loginSchema } from '../schemas/auth.schema.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

// Slows down password guessing: at most 10 login attempts per IP per 15 minutes.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8', // tells clients their remaining quota via RateLimit headers
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test', // tests log in many times
  handler: (req, res, next) =>
    next(new ApiError(429, 'TOO_MANY_REQUESTS', 'Too many login attempts, try again later')),
});

const router = Router();

// Each route reads left to right: [checks...] → controller.
router.post('/register', validate(registerSchema), authController.register);
router.post('/login', loginLimiter, validate(loginSchema), authController.login);
// No `auth` here on purpose: logging out must work even with an expired or
// invalid token, otherwise the user can't clear a broken cookie.
router.post('/logout', authController.logout);
router.get('/me', auth, authController.me);

export default router;
