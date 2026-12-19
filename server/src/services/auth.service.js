import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { User, SALT_ROUNDS } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

// A real bcrypt hash, made once at startup. Used when the email doesn't exist so
// login still spends the same ~100ms hashing: otherwise "unknown email" would
// answer faster than "wrong password", and the timing would reveal which
// emails are registered.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', SALT_ROUNDS);

export function signToken(user) {
  // The payload is only base64: anyone holding the token can read it.
  // So it carries an id and nothing secret. `sub` (subject) is the standard claim for "who".
  return jwt.sign({ sub: user.id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
}

export function verifyToken(token) {
  // Throws if the signature doesn't match (tampered) or the token is expired.
  return jwt.verify(token, env.JWT_SECRET);
}

export async function register({ name, email, password }) {
  // A duplicate email fails on the unique index (code 11000) and the error
  // handler turns it into 409 Conflict.
  return User.create({ name, email, password });
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  return user;
}
