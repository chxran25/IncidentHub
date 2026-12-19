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

## 2. Features and functionality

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
- **45 automated backend tests** against an in-memory MongoDB.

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

## 4. Application architecture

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
| POST | `/api/auth/logout` | public | Clear cookie (works even with an expired token) |
| GET | `/api/auth/me` | logged in | Current user |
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

## 5. Setup and installation instructions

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

## 6. Instructions to run the application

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
      Tests  45 passed (45)
```

Covered: registration/login/logout/me (including duplicate email, role injection, identical errors for wrong password vs unknown email, tampered tokens, deleted users, logout with a broken token), concurrent edits and stable pagination, role checks (401 vs 403), validation (400), the full status workflow including illegal moves (409), PATCH bypass attempts, concurrent status changes, timeline entries, filtering and pagination, services CRUD and delete protection, and the stats aggregation including MTTR. Not covered: the React UI (tested manually, see screenshots).

**Production build of the frontend:** `cd client && npm run build` (output in `client/dist`).

## 7. Screenshots

| | |
|---|---|
| **Dashboard**: open incidents, MTTR, breakdowns ![Dashboard](docs/screenshots/dashboard.jpg) | **Incident detail**: only legal next steps are offered; timeline of every action ![Incident detail](docs/screenshots/incident-detail.jpg) |
| **Incident list**: filters, severity sort, pagination ![Incident list](docs/screenshots/incidents-list.jpg) | **Services**: deleting a service with open incidents is refused (409) ![Services](docs/screenshots/services-409.jpg) |

## 8. AI development experience: how I used Code0

I used Code0 (CodeZero) in VS Code, connected to my existing Claude Code CLI, in **Normal mode**, so every edit was shown as a diff and needed my approval. I used it for three kinds of work on the finished codebase: **reviewing**, **fixing with tests**, and **explaining**. The full log with prompts is in [CODE0_LOG.md](CODE0_LOG.md).

**What worked well**
- **Finding edge cases.** Its review of the incident service caught two real bugs I had missed: unstable pagination when many incidents share a sort key, and lost updates when two people edit the same incident at once.
- **Fixing with tests.** When asked to fix those, it wrote small, focused changes and 5 tests. One of them forces a race condition deterministically by hooking `findById`, which I wouldn't have thought of.
- **Explaining across the stack.** It traced login from the React form through the proxy, middleware, bcrypt, JWT and cookie and back, accurately, in 18 seconds.
- It followed constraints ("don't change the validation layer") and was upfront about what it hadn't read.

**Where I had to correct it or check carefully**
- **About half of its review findings were false positives.** It reviewed one file in isolation, so it reported problems that the Zod validation layer and the central error handler already prevent (for example "malformed ids cause a 500" and "PATCH can change status"). Each one has to be checked against the surrounding code and tests before acting.
- A code comment it wrote **overstated what its concurrency guard does**. The guard detects concurrent *edits*, not status changes or notes. That was safe, but the comment was wrong, so I rewrote it.
- **Passing tests aren't proof.** I checked that its new tests actually fail on the old code. Exactly the 4 bug tests did, and they pass with the fix.

**Takeaway:** Code0 is strongest as a fast second reviewer and test writer. I treat its output like a pull request from a teammate: useful, often right, and always verified against the code and the test suite before it goes in. I also used Claude Code during the project, both for building and for cross-checking Code0's findings, and the log says where.

## 9. Specific tasks where I used Code0

| # | Task | How Code0 helped | What I verified / changed | Outcome |
|---|---|---|---|---|
| 1 | **Code review** of `incident.service.js` | ~15 findings with priorities across bugs, edge cases and code quality | Checked each against the validators, error handler and tests: ~half were false positives (already handled elsewhere); 4 were real (sort tiebreaker, concurrent edits, vague assignee timeline entry, 404 vs 409) | Real findings fixed in task 2 |
| 2 | **Fix the review findings, with tests** | Added an `_id` sort tiebreaker, rewrote `updateIncident` as a conditional update (`__v` guard → 409, deleted → 404), and wrote 5 tests | 44/44 tests pass; temporarily restored the old code and confirmed exactly the 4 new bug tests fail; corrected an overstated code comment | Commit `f31d154` |
| 3 | **Explain the login flow** end to end | Accurate 7-step walkthrough from React form to cookie to per-request auth, plus known limitations | Checked every step against the code. From its explanation I found that **logout required a valid token**, so a broken session couldn't log out; fixed it and added a test (45/45 pass) | Commit `e959c7d`, and interview prep |

## Known limitations and next steps

- No password reset or email verification; admins are created by the seed script (no admin UI for roles yet).
- No real-time updates: other users see changes on refetch (window focus or navigation), not instantly. Next: Socket.io push.
- The UI has no automated tests; next: React Testing Library for the incident workflow.
- Logout clears the cookie, but an already-issued token stays valid until it expires (stateless JWT). Next: a token version on the user to revoke all sessions.
- Not deployed; next: Render (API + static client) with Atlas, Docker Compose and a GitHub Actions CI running the tests.
