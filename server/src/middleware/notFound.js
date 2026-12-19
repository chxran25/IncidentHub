import { ApiError } from '../utils/ApiError.js';

// Runs only if no route matched. Passing the error to next() sends it
// to the error handler, so 404s get the same JSON shape as every other error.
export function notFound(req, res, next) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}
