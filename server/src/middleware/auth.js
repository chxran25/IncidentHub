import { User } from '../models/User.js';
import { verifyToken } from '../services/auth.service.js';
import { ApiError } from '../utils/ApiError.js';

export const AUTH_COOKIE = 'token';

// "Who are you?" Reads the JWT from the httpOnly cookie, verifies it,
// and puts the current user on req.user. Any failure → 401.
export async function auth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw ApiError.unauthorized('Session expired or invalid, please log in again');
  }

  // Load the user on every request (one indexed lookup by _id). Trade-off:
  // a deleted user or a changed role takes effect immediately, instead of
  // waiting for the token to expire.
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('User no longer exists');

  req.user = user;
  next();
}
