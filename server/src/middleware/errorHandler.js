import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

// Turns any known error type into an ApiError, so the response shape is always
// { error: { code, message, details? } }.
function toApiError(err) {
  if (err instanceof ApiError) return err;

  // Malformed JSON body (thrown by express.json()).
  if (err.type === 'entity.parse.failed') {
    return ApiError.badRequest('Request body is not valid JSON');
  }

  // Mongoose schema validation failed (our second line of defence after Zod).
  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
    return new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', details);
  }

  // A value couldn't be cast to the schema type, e.g. "abc" as an ObjectId.
  if (err instanceof mongoose.Error.CastError) {
    return ApiError.badRequest(`Invalid ${err.path}: ${err.value}`);
  }

  // Unique index violation, e.g. registering an email that already exists.
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'field';
    return ApiError.conflict(`${field} already exists`);
  }

  return null; // unknown error, a real bug
}

// Express recognises an error handler by its FOUR parameters.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const apiError = toApiError(err);

  if (apiError) {
    return res.status(apiError.status).json({
      error: { code: apiError.code, message: apiError.message, details: apiError.details },
    });
  }

  // Unexpected: log the full stack for us, but never leak internals to clients
  // in production.
  console.error(err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: env.NODE_ENV === 'production' ? 'Something went wrong' : err.message,
    },
  });
}
