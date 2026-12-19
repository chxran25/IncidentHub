# IncidentHub

**A lightweight incident tracker for engineering teams.** IncidentHub gives on-call teams one place to report production incidents, drive them through a defined response workflow, record every step on a timeline, and measure how fast incidents get resolved (MTTR).

![Dashboard](docs/screenshots/dashboard.jpg)

## 1. Project name and description

When production breaks, teams lose time to scattered chat threads: nobody can see at a glance what's broken, how bad it is, who's on it and what has been tried. Afterwards nobody can measure how quickly incidents get resolved.

IncidentHub is a MERN application that solves this with:
- a **service catalog** (the systems that can break),
- **incidents** with severity, owner and a full **timeline**,
- an enforced **status workflow** (you can't jump from `open` to `resolved` without investigating),
- a **dashboard** with open incidents by severity, MTTR and the most affected services,
- **role-based access** (viewer, responder, admin).

## 2. Features

- **Authentication**: register / log in / log out; JWT stored in an `httpOnly` cookie; session survives a page refresh; login rate-limited (10 attempts / 15 min / IP).
- **Roles**: `viewer` (read only) < `responder` (report and work incidents) < `admin` (manage services, delete incidents). Enforced on the API; the UI hides actions you can't take.
- **Incidents**: report with title, description, severity (SEV1–SEV4), service and assignee; edit severity/assignee; add notes; admins can delete.
- **Status workflow (state machine)**: `open → investigating → identified → monitoring → resolved`, plus a quick fix (`investigating → resolved`), "fix didn't hold" (`monitoring → investigating`) and reopen (`resolved → investigating`). Illegal moves return **409**. The UI only shows buttons for legal next steps.
- **Concurrency-safe status changes**: if two people change the same incident at the same moment, one wins and the other gets a 409 instead of a silent overwrite.
- **Timeline**: every creation, status change (with optional message), edit and note is recorded with author and time.
- **Incident list**: filter by status, severity and service; sort by date or severity; pagination. Filters live in the URL so views can be shared.
- **Services**: admins add/remove services; a service with unresolved incidents can't be deleted (409).
- **Dashboard**: open incidents, open SEV1s, **MTTR**, incidents in the last 7 days, open-by-severity, by-status and top-services breakdowns, computed in one MongoDB aggregation.
- **Consistent errors**: every error is `{ "error": { "code", "message", "details?" } }`; validation errors list each bad field, and the forms show them next to the field.
- **39 automated backend tests** against an in-memory MongoDB.

## 3. Technologies used

| Layer | Technology | Why |
|---|---|---|
| Runtime | Node.js 24, ES modules | Current LTS; built-in `--watch` and `--env-file` replace nodemon/dotenv |
| API | Express 5 | Async errors reach the error middleware without try/catch in every route |
| Database | MongoDB Atlas + Mongoose 9 | Schemas, validation, middleware hooks, `populate` |
| Validation | Zod 4 | Validates requests before they reach business logic; unknown fields stripped or rejected |
| Auth | jsonwebtoken + bcryptjs, httpOnly cookie | Token unreadable by page JavaScript (XSS), `SameSite=Lax` (CSRF) |
| Security | helmet, cors, express-rate-limit | Security headers, single allowed origin, brute-force protection |
| Frontend | React 19 + Vite 8 | Modern, fast dev server and build |
| Routing | React Router 8 | Client-side routing and protected routes |
| Server state | TanStack Query 5 | Caching, loading/error states, cache invalidation after mutations |
| Styling | Tailwind CSS 4 | Consistent styling without separate CSS files |
| Tests | Vitest + Supertest + mongodb-memory-server | Real HTTP requests against a real, throwaway MongoDB |

## 4. Architecture overview

```
┌────────────────────┐   HTTP/JSON    ┌──────────────────────────────────────────┐     ┌──────────────┐
│  React (Vite)      │ ─────────────▶ │  Express API                             │ ──▶ │  MongoDB     │
│  pages             │  cookie: JWT   │  route → middleware → controller         │     │  Atlas       │
│  TanStack Query    │ ◀───────────── │        → service → Mongoose model        │ ◀── │              │
└────────────────────┘                └──────────────────────────────────────────┘     └──────────────┘
  In dev, Vite proxies /api → :5000, so browser and API share one origin and the cookie just works.
```

**Backend layers** (`server/src`):

| Layer | Folder | Responsibility |
|---|---|---|
| Routes | `routes/` | Map URL + method to a middleware chain and a controller |
| Middleware | `middleware/` | `auth` (who are you? → 401), `requireRole` (are you allowed? → 403), `validate` (Zod → 400), `errorHandler`, `notFound` |
| Controllers | `controllers/` | HTTP only: read `req`, call the service, pick the status code |
| Services | `services/` | Business rules: workflow, `resolvedAt`, delete protection, stats aggregation |
| Models | `models/` | Mongoose schemas and indexes |
| Config | `config/` | Env validation (the app refuses to start with missing/invalid env vars), DB connection |

`app.js` builds the Express app without listening, so tests import it directly; `server.js` connects to MongoDB, starts listening and shuts down gracefully.

**Data model**
- `User`: name, email (unique), password (bcrypt hash, never returned), role.
- `Service`: name (unique slug, e.g. `payments-api`), description, ownerTeam.
- `Incident`: title, description, severity, status, `service` / `reportedBy` / `assignee` (references), `resolvedAt`, and an **embedded** `timeline` array. The timeline is embedded because it's always read with its incident and never queried on its own; services and users are referenced because they're shared and change independently.
- Indexes: `{ status, severity }` for list filters and `{ service, createdAt }` for per-service queries.

**API**

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/health` | public | Liveness + DB status (503 if DB down) |
| POST | `/api/auth/register`, `/api/auth/login` | public | Create account / log in, sets cookie |
| POST | `/api/auth/logout` · GET `/api/auth/me` | logged in | Clear cookie · current user |
| GET | `/api/incidents` | logged in | List: `?status=&severity=&service=&page=&limit=&sort=` |
| POST | `/api/incidents` | responder+ | Report incident |
| GET | `/api/incidents/:id` | logged in | Detail with timeline |
| PATCH | `/api/incidents/:id` | responder+ | Edit title/description/severity/assignee (not status) |
| POST | `/api/incidents/:id/status` | responder+ | Change status through the state machine |
| POST | `/api/incidents/:id/notes` | responder+ | Add a timeline note |
| DELETE | `/api/incidents/:id` | admin | Delete |
| GET / POST | `/api/services` | logged in / admin | List / create |
| PATCH / DELETE | `/api/services/:id` | admin | Update / delete (409 if unresolved incidents) |
| GET | `/api/stats/summary` | logged in | Dashboard numbers |
| GET | `/api/users/assignable` | logged in | Responders and admins, for the assignee picker |

## 5. Setup instructions

**Prerequisites:** Node.js 22+ and a MongoDB database (a free [MongoDB Atlas](https://www.mongodb.com/atlas) M0 cluster works).

```bash
git clone https://github.com/chxran25/IncidentHub.git
cd IncidentHub

# API
cd server
npm install
cp .env.example .env      # then edit .env (see below)

# Frontend
cd ../client
npm install
```

Edit `server/.env`:
- `MONGODB_URI`: your connection string, with the database name before the `?`, e.g. `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/incidenthub?retryWrites=true&w=majority`. If the password contains special characters such as `@` or `:`, URL-encode them (`@` → `%40`).
- `JWT_SECRET`: a long random string: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

The server checks every variable at startup and exits with a clear message if one is missing or invalid.

Optional, load demo data (**this deletes all users, services and incidents in that database first**):

```bash
cd server
npm run seed
```

Demo accounts (password for all: `demo-password-123`):

| Role | Email |
|---|---|
| admin | admin@demo.test |
| responder | priya@demo.test, rahul@demo.test |
| viewer | viewer@demo.test |

> Free Atlas clusters pause after a long period of inactivity. If the API can't connect, resume the cluster in the Atlas UI and check that your IP is on the Network Access list.

## 6. How to run the project

Two terminals:

```bash
# Terminal 1: API on http://localhost:5000
cd server
npm run dev

# Terminal 2: frontend on http://localhost:5173
cd client
npm run dev
```

Open http://localhost:5173 and log in with a demo account (or register; new accounts are responders).

**Tests** (no Atlas needed: they use an in-memory MongoDB, downloaded automatically on the first run):

```bash
cd server
npm test
```

```
 Test Files  5 passed (5)
      Tests  39 passed (39)
```

Covered: registration/login/logout/me (including duplicate email, role injection, identical errors for wrong password vs unknown email, tampered tokens, deleted users), role checks (401 vs 403), validation (400), the full status workflow including illegal moves (409), PATCH bypass attempts, concurrent status changes, timeline entries, filtering and pagination, services CRUD and delete protection, and the stats aggregation including MTTR. Not covered: the React UI (tested manually, see screenshots).

**Production build of the frontend:** `cd client && npm run build` (output in `client/dist`).

## 7. Screenshots

| | |
|---|---|
| **Dashboard**: open incidents, MTTR, breakdowns ![Dashboard](docs/screenshots/dashboard.jpg) | **Incident detail**: only legal next steps are offered; timeline of every action ![Incident detail](docs/screenshots/incident-detail.jpg) |
| **Incident list**: filters, severity sort, pagination ![Incident list](docs/screenshots/incidents-list.jpg) | **Services**: deleting a service with open incidents is refused (409) ![Services](docs/screenshots/services-409.jpg) |

## 8. My experience using Code0

<!-- TODO (author): write this section yourself from your real Code0 use. See CODE0_LOG.md. -->
_To be written by the author from real Code0 usage. See [CODE0_LOG.md](CODE0_LOG.md)._

## 9. Tasks completed using Code0

<!-- TODO (author): 3–5 entries, each: the task, how Code0 helped, what you verified or changed, the outcome. -->
_To be written by the author from real Code0 usage. See [CODE0_LOG.md](CODE0_LOG.md)._

## Known limitations and next steps

- No password reset or email verification; admins are created by the seed script (no admin UI for roles yet).
- No real-time updates: other users see changes on refetch (window focus or navigation), not instantly. Next: Socket.io push.
- The UI has no automated tests; next: React Testing Library for the incident workflow.
- Logout clears the cookie, but an already-issued token stays valid until it expires (stateless JWT). Next: a token version on the user to revoke all sessions.
- Not deployed; next: Render (API + static client) with Atlas, Docker Compose and a GitHub Actions CI running the tests.
