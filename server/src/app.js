import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

// Builds the Express app WITHOUT starting it. server.js calls listen();
// tests import `app` and call it directly with Supertest.
const app = express();

// Every request flows through these, top to bottom, in this order.
app.use(helmet()); // security headers (no sniffing, no framing, etc.)
app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true })); // only our frontend, with cookies
app.use(express.json({ limit: '100kb' })); // parse JSON bodies; reject huge ones
app.use(cookieParser()); // fills req.cookies (the JWT lives there from Phase 2)
if (env.NODE_ENV !== 'test') app.use(morgan('dev')); // request log: "GET /api/health 200 3ms"

app.use('/api', routes);

// Must come after the routes: only reached when nothing above responded.
app.use(notFound);
app.use(errorHandler);

export default app;
