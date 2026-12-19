import { ApiError } from '../utils/ApiError.js';

// validate(schema) checks req.body against a Zod schema BEFORE the controller runs.
// On success, req.body is replaced with the parsed data: trimmed, lower-cased,
// and with any unknown fields stripped (so a client can't sneak in `role: 'admin'`).
// On failure, it responds 400 with one entry per bad field.
//
// source can be 'body' or 'query'. In Express 5 req.query is read-only,
// so parsed query params go to req.validatedQuery instead.
export function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', details));
    }

    if (source === 'query') req.validatedQuery = result.data;
    else req[source] = result.data;
    next();
  };
}
