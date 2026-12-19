import jwt from 'jsonwebtoken';
import * as authService from '../services/auth.service.js';
import { AUTH_COOKIE } from '../middleware/auth.js';
import { env } from '../config/env.js';

const cookieOptions = {
  httpOnly: true, // page JavaScript can't read it, so an XSS bug can't steal the token
  sameSite: 'lax', // not sent on cross-site POSTs, the main defence against CSRF
  secure: env.NODE_ENV === 'production', // HTTPS only in production (localhost is plain HTTP)
  path: '/',
};

function setAuthCookie(res, user) {
  const token = authService.signToken(user);
  // Make the cookie live exactly as long as the token inside it.
  const { exp } = jwt.decode(token);
  res.cookie(AUTH_COOKIE, token, { ...cookieOptions, maxAge: exp * 1000 - Date.now() });
}

// Controllers only deal with HTTP: read req, call the service, send res.

export async function register(req, res) {
  const user = await authService.register(req.body);
  setAuthCookie(res, user);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await authService.login(req.body);
  setAuthCookie(res, user);
  res.json({ user });
}

export function logout(req, res) {
  // Clearing needs the same options the cookie was set with, or the browser keeps it.
  res.clearCookie(AUTH_COOKIE, cookieOptions);
  res.status(204).end();
}

export function me(req, res) {
  res.json({ user: req.user });
}
