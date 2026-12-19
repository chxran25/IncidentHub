import { ROLES } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

// "Are you allowed?" Roles are ordered: viewer < responder < admin.
// requireRole('responder') lets responders AND admins through.
// Must run after `auth`, which sets req.user. Failure → 403 (we know who you
// are, you just can't do this). 401 would mean "we don't know who you are".
export function requireRole(minRole) {
  const minRank = ROLES.indexOf(minRole);
  if (minRank === -1) throw new Error(`Unknown role: ${minRole}`); // catches typos at startup

  return (req, res, next) => {
    if (ROLES.indexOf(req.user.role) < minRank) {
      return next(ApiError.forbidden());
    }
    next();
  };
}
