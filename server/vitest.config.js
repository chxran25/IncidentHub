import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.js'],
    // Env vars for tests, set BEFORE src/config/env.js validates them.
    // MONGODB_URI only has to pass validation: setup.js connects to an
    // in-memory MongoDB instead, so tests never touch Atlas.
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://in-memory-placeholder',
      JWT_SECRET: 'test-secret-that-is-at-least-32-characters-long',
      JWT_EXPIRES_IN: '1h',
    },
    fileParallelism: false, // one in-memory DB at a time keeps runs predictable
    hookTimeout: 120_000, // first run downloads the mongod binary
  },
});
