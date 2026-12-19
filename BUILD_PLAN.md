# IncidentHub: Build Plan & Learning Path

> A personal guide for the Frigga Cloud assessment. Each phase says **what we build**, **what you must understand**, **a small change you make yourself** to prove it, and **questions an interviewer may ask**.
>
> Deadline: **Sun Dec 20, ~7:45 AM**. Target: submit by **Sat Dec 19, late evening**. The rest is buffer.

---

## 0. How we'll work (read this once)

The email says: *"AI-generated code that you cannot validate or explain will not be considered a successful implementation."* So every phase follows this loop:

1. **Build**: I write the code for the phase in small, readable files.
2. **Walkthrough**: I explain each file: what it does, why it's built this way, and what the alternative was.
3. **Prove it**: you make one small change **by hand** (listed in each phase). If you can make the change, you understand the code.
4. **Commit**: you commit with a clear message. Small commits on a sensible timeline show graders you built this step by step.
5. **Code0**: in the marked phases, **you** do the task in Code0 and record it in `CODE0_LOG.md` right away (see §9).

Don't move to the next phase until you can answer that phase's interview questions in your own words.

---

## 1. The problem & the product

**Problem:** When production breaks, teams lose time to scattered Slack threads: no single place shows what's broken, how bad it is, who's on it, and what has been tried. Afterwards, nobody can measure how fast incidents get resolved.

**IncidentHub** gives a team:
- A **service catalog** (the things that can break: `payments-api`, `auth-service`…)
- **Incidents** with severity, status, an assignee, and a **timeline** of every update
- A **status workflow** that enforces a real process: you can't jump from `open` to `resolved` without investigating first
- A **dashboard**: open incidents by severity, **MTTR** (mean time to resolve), and incidents per service
- **Roles**: viewers read, responders work incidents, admins manage services

### Core user workflows
1. Register / log in
2. Admin creates services
3. Responder reports an incident → picks service + severity
4. Responders move it through the workflow and add notes → each step is logged to the timeline
5. Incident resolved → `resolvedAt` is set → MTTR updates on the dashboard
6. Anyone filters the incident list (status / severity / service)

---

## 2. Tech stack, and *why* (interviewers ask "why")

| Layer | Choice | Why this, and not the alternative |
|---|---|---|
| Runtime | Node 24, ES modules (`import`) | Modern standard; `require` is the older CommonJS system |
| API | **Express 5** | Express 5 passes errors from `async` handlers to the error middleware on its own. In Express 4 you needed try/catch or a wrapper in every route |
| DB | **MongoDB Atlas** (free tier) + **Mongoose** | Nothing to install locally (no Docker/Mongo on this machine). Mongoose adds schemas, validation, and middleware hooks on top of the raw driver |
| Validation | **Zod** | Checks request bodies *before* they reach business logic and returns clear errors. Mongoose validation is a second layer at the DB |
| Auth | **JWT in an httpOnly cookie** + **bcryptjs** | JavaScript on the page can't read an httpOnly cookie, so a cross-site scripting (XSS) bug can't steal the token, unlike `localStorage`. bcrypt is a deliberately slow hash, which makes brute-forcing stolen hashes costly |
| Security | helmet, cors, express-rate-limit | Security headers; restricting which origins may call the API; slowing down login brute-force attempts |
| Frontend | **React + Vite** | Vite is the current standard; Create React App is deprecated |
| Routing | React Router | Standard for client-side routing |
| Server state | **TanStack Query** | Handles caching, loading/error states and refetching. The alternative is hand-written `useEffect` + `useState` in every page |
| Styling | Tailwind CSS | Fast to build with and consistent; no separate CSS files to maintain |
| Charts | Recharts | Simple React chart library for the dashboard |
| Tests | **Vitest + Supertest + mongodb-memory-server** | Vitest supports ES modules without extra config (Jest still needs workarounds). Supertest calls the Express app directly. The in-memory Mongo gives every test run a clean, throwaway DB |

---

## 3. Architecture

```
┌────────────────────┐   HTTP/JSON    ┌─────────────────────────────────────────┐     ┌──────────────┐
│  React (Vite)      │ ─────────────▶ │  Express API                            │ ──▶ │  MongoDB     │
│  - pages           │  cookie: JWT   │  routes → middleware → controller       │     │  (Atlas)     │
│  - TanStack Query  │ ◀───────────── │        → service → Mongoose model       │ ◀── │              │
└────────────────────┘                └─────────────────────────────────────────┘     └──────────────┘
   dev: Vite proxies /api → :5000, so browser & API share an origin (no CORS pain, cookies just work)
```

### Backend layers (the most important thing to be able to explain)

| Layer | Job | Example |
|---|---|---|
| **Route** | Map URL + method → middleware chain → controller | `router.post('/', auth, requireRole('responder'), validate(createIncidentSchema), createIncident)` |
| **Middleware** | Cross-cutting checks | `auth` (who are you?), `requireRole` (are you allowed?), `validate` (is the input OK?) |
| **Controller** | HTTP only: read `req`, call the service, send `res` | Knows about status codes, **not** about business rules |
| **Service** | Business logic | "Is `open → resolved` allowed?" "Set `resolvedAt` on resolve." |
| **Model** | Data shape + DB access | Mongoose schemas, indexes |
| **Error handler** | One place that turns every error into a consistent JSON response | `{ error: { code, message, details } }` |

**Why separate controller and service?** You can test business rules without HTTP, swap Express out without rewriting the logic, and each file has one reason to change.

---

## 4. Data model

### User
| Field | Type | Notes |
|---|---|---|
| name | String | required |
| email | String | required, unique, lowercase |
| password | String | bcrypt hash, `select: false` (never returned by default) |
| role | enum `viewer` \| `responder` \| `admin` | default `responder` |
| timestamps | | createdAt / updatedAt |

### Service
| Field | Type | Notes |
|---|---|---|
| name | String | required, unique, slug-like (`payments-api`) |
| description | String | |
| ownerTeam | String | e.g. "Platform" |

### Incident
| Field | Type | Notes |
|---|---|---|
| title, description | String | title required |
| severity | enum `SEV1`–`SEV4` | SEV1 = most critical |
| status | enum (see §5) | default `open` |
| service | ObjectId → Service | required |
| reportedBy | ObjectId → User | set from the logged-in user, **never** from the request body |
| assignee | ObjectId → User | optional |
| resolvedAt | Date | set by the service layer on resolve |
| timeline | **embedded** array | `{ type: 'created'\|'status_change'\|'note', message, from, to, author, at }` |

**Embed vs reference (classic interview question):**
- `timeline` is **embedded**: it's always read with its incident, never queried on its own, and stays small. One read fetches everything.
- `service` / `reportedBy` are **referenced**: they're shared across many incidents and change independently. We use `.populate()` when we need the names.

**Indexes:** `{ status: 1, severity: 1 }` for the list filters, and `{ service: 1, createdAt: -1 }` for per-service queries. Without indexes, MongoDB scans every document.

---

## 5. Incident status workflow (state machine)

```
 open ──▶ investigating ──▶ identified ──▶ monitoring ──▶ resolved
               ▲    │                          │              │
               │    └──────────────────────────┼──────▶ resolved (quick fix)
               └───────────────────────────────┘ (fix didn't hold)
               ▲                                              │
               └──────────────── reopen ──────────────────────┘
```

```js
const TRANSITIONS = {
  open:          ['investigating'],
  investigating: ['identified', 'resolved'],
  identified:    ['monitoring'],
  monitoring:    ['resolved', 'investigating'],
  resolved:      ['investigating'],          // reopen
};
```

Every change goes through **one** endpoint (`POST /incidents/:id/status`). The service checks the map, appends a timeline entry, and sets or clears `resolvedAt`. An invalid move returns **409 Conflict**. Status can't be changed via the generic `PATCH`, so nobody can bypass the rules.

---

## 6. API design

All responses are JSON. Errors always look like `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`.

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/api/health` | public | Liveness + DB connectivity |
| POST | `/api/auth/register` | public | Create user, set cookie |
| POST | `/api/auth/login` | public (rate-limited) | Check password, set cookie |
| POST | `/api/auth/logout` | auth | Clear cookie |
| GET | `/api/auth/me` | auth | Current user |
| GET | `/api/services` | auth | List |
| POST | `/api/services` | admin | Create |
| PATCH / DELETE | `/api/services/:id` | admin | Update / delete (blocked if open incidents exist) |
| GET | `/api/incidents` | auth | List: `?status=&severity=&service=&page=&limit=&sort=` |
| POST | `/api/incidents` | responder+ | Create |
| GET | `/api/incidents/:id` | auth | Detail with populated refs |
| PATCH | `/api/incidents/:id` | responder+ | Edit title/description/severity/assignee |
| POST | `/api/incidents/:id/status` | responder+ | Change status (state machine) |
| POST | `/api/incidents/:id/notes` | responder+ | Add timeline note |
| DELETE | `/api/incidents/:id` | admin | Delete |
| GET | `/api/stats/summary` | auth | Dashboard aggregation |

**Status codes to know:** 200 OK · 201 Created · 204 No Content · 400 bad input · 401 not logged in · 403 logged in but not allowed · 404 not found · 409 conflict (duplicate email, bad transition) · 429 too many requests · 500 server bug.

---

## 7. Folder structure

```
Frigga/
├── server/
│   ├── src/
│   │   ├── config/        env.js (validated env vars), db.js
│   │   ├── models/        User.js, Service.js, Incident.js
│   │   ├── schemas/       Zod schemas per resource
│   │   ├── middleware/    auth.js, requireRole.js, validate.js, errorHandler.js, notFound.js
│   │   ├── services/      auth.service.js, incident.service.js, stats.service.js ...
│   │   ├── controllers/   one per resource
│   │   ├── routes/        one per resource + index.js
│   │   ├── utils/         ApiError.js, incidentStatus.js (state machine)
│   │   ├── app.js         builds the Express app (no listen → testable)
│   │   └── server.js      connects DB + app.listen
│   ├── tests/             auth.test.js, incidents.test.js, setup.js
│   └── .env.example
├── client/
│   └── src/
│       ├── api/           client.js (fetch wrapper), incidents.js, auth.js ...
│       ├── hooks/         useAuth, useIncidents ...
│       ├── components/    StatusBadge, SeverityBadge, Timeline, Layout, ProtectedRoute ...
│       ├── pages/         Login, Register, Dashboard, Incidents, IncidentDetail, NewIncident, Services
│       └── main.jsx, App.jsx
├── docs/screenshots/
├── CODE0_LOG.md           your running log (§9)
└── README.md
```

**Why `app.js` and `server.js` are split:** tests import `app` and call it with Supertest, without opening a port or connecting to the real DB.

---

## 8. Build phases & timeline

### Phase 0: Setup (Fri evening, ~45 min)
- **You:** create a free **MongoDB Atlas** cluster → database user → allow your IP → copy the connection string. Install the **Code0** extension in VS Code. Create an empty public GitHub repo.
- **We:** `git init`, the monorepo folders, `.gitignore`, `.env.example`, server + client scaffolds.
- **Understand:** why `.env` is never committed; what `.env.example` is for.
- **Commit:** `chore: scaffold monorepo`

### Phase 1: Server foundation (~1 h)
- `app.js` / `server.js`, env validation, DB connection, `/api/health`, `ApiError`, error handler, 404 handler, helmet / cors / morgan.
- **Understand:**
  - The middleware pipeline: requests flow top-down through `app.use(...)`; an error skips to the 4-argument `(err, req, res, next)` handler.
  - Why the process exits at startup if an env var is missing (fail fast).
- **Prove it:** add a `version` field to the `/api/health` response.
- **Interview Qs:** *What is middleware? How does Express know a function is an error handler? What happens if you throw inside an async route in Express 5?*

### Phase 2: Auth (~1.5 h)
- User model, register / login / logout / me, bcrypt, JWT cookie, `auth` + `requireRole` middleware, rate limit on login.
- **Understand:**
  - The JWT has three parts: header.payload.signature. The payload is **readable by anyone** (it's only base64), so never put secrets in it. The signature is what proves it wasn't tampered with.
  - Cookie flags: `httpOnly` (JS can't read it), `sameSite` (blocks cross-site requests from sending it, which defends against CSRF), `secure` (sent over HTTPS only).
  - Why login says "invalid email or password" without saying which one was wrong (so attackers can't discover which emails exist).
  - 401 vs 403.
- **Prove it:** make the token expire in 2 hours instead of 1 day.
- **Interview Qs:** *Why hash and not encrypt passwords? What's a salt? Where is the token stored and why? How would you log a user out everywhere?*

### Phase 3: Services + Incidents API (~2.5 h), the core
- Service model + CRUD. Incident model + list (filters, pagination) + create / detail / edit / notes / delete.
- State machine in `utils/incidentStatus.js`, enforced in `incident.service.js`.
- **Understand:** controller vs service split; `populate`; pagination with `skip` / `limit`; why `reportedBy` comes from `req.user`, not the body; embed vs reference.
- **Prove it:** add a new allowed transition, or a `SEV5`, and follow the change through schema → validation → UI.
- **🟣 Code0 slot A:** I build **Incidents** first. **You** build the **Services** CRUD with Code0, following the incidents pattern. Then review what it produced against our conventions and log it.
- **Interview Qs:** *How do you stop someone from skipping the workflow? Why 409? What happens to incidents if a service is deleted?*

### Phase 4: Dashboard stats (~1 h)
- `GET /api/stats/summary` using a MongoDB **aggregation pipeline**: open counts by severity, MTTR over resolved incidents, top services by incident count.
- **Understand:** `$match → $group → $project`; why the DB computes this instead of loading every document into Node.
- **Prove it:** add "incidents created in the last 7 days" to the summary.
- **Interview Qs:** *Walk me through your aggregation pipeline. How is MTTR calculated?*

### Phase 5: Backend tests (~1.5 h)
- Vitest + Supertest + in-memory Mongo. Cover: register/login, protected routes (401/403), validation (400), create incident, valid + invalid transitions (409), stats.
- **Understand:** integration vs unit tests; why the DB is wiped between tests.
- **🟣 Code0 slot B:** use Code0 to write the **services** tests, then run them and fix whatever's wrong.
- **Interview Qs:** *What do your tests cover and what don't they? How do you keep tests from touching the real DB?*

### Phase 6: Frontend (Sat, ~4–5 h)
- Vite + Tailwind + Router + TanStack Query. API client wrapper (handles cookies + error shape). Auth context + `ProtectedRoute`.
- Pages: Login, Register, Dashboard (cards + chart), Incidents list (filters), Incident detail (timeline, status buttons showing only *allowed* next states, notes), New incident form, Services (admin).
- **Understand:** server state (TanStack Query) vs UI state (`useState`); `invalidateQueries` after a mutation; how the protected route works; the Vite proxy.
- **Prove it:** add a "Sort by severity" option to the incident list.
- **🟣 Code0 slot C:** build the **Services page** (or the incident filters component) with Code0.
- **🟣 Code0 slot D:** when you hit a real bug (you will), debug it with Code0 and log it **exactly** as it happened.
- **Interview Qs:** *What happens, step by step, when I click "Resolve"? How does the frontend know I'm logged in after a refresh?*

### Phase 7: Polish, test by hand, document (Sat evening, ~2 h)
- Manual test pass through every workflow (checklist in the README). Fix bugs. Seed script with demo data. Loading / empty / error states.
- **🟣 Code0 slot E (optional):** refactor or review a messy file with Code0.
- README (all 9 required sections), screenshots, known limitations, short demo GIF/video (optional but strong).
- Push → check the repo renders → **submit**.

### Phase 8: After submitting (resume upgrades)
Docker Compose · GitHub Actions CI · deploy (Render + Atlas) · Socket.io live updates · public status page · Slack/email alerts.
> Docker isn't installed on this machine, so it's deliberately left out of the submission: shipping Docker files we never ran would be a red flag if they try them.

---

## 9. Code0 log (keep it as you go, not at the end)

Create `CODE0_LOG.md` and fill in an entry **right after** each use:

```md
### <n>. <Task title>, <date/time>
- **Goal:** what I needed
- **What I asked Code0:** (paste or summarise the prompt)
- **What it produced:** short summary
- **What I verified / changed myself:** tests run, bugs found, edits made, and why
- **Outcome:** what ended up in the codebase (commit hash)
```
These entries become README sections 8 and 9. The "what I verified" lines carry the most weight for the **15% AI-usage** and **5% understanding** marks, so be specific and honest, including where Code0 got something wrong.

---

## 10. Interview prep: be able to answer all of these

1. Walk me through the architecture, from a click in the UI down to the database and back.
2. Why MongoDB for this app? What would change in SQL?
3. How does authentication work, end to end? Where's the token? What stops XSS / CSRF?
4. How do you enforce the incident workflow? Show me the code.
5. Embed vs reference: why is the timeline embedded?
6. How is MTTR computed? Explain the aggregation pipeline.
7. How are errors handled? What does the client see for a validation error vs a crash?
8. What did you test, and how? What isn't tested?
9. Where did Code0 help, and where did you have to correct it?
10. What are the known limitations, and what would you build next?
11. How would you scale this? (indexes, pagination, a stateless API so you can run several copies behind a load balancer, caching the stats)
12. What would you change if you had another week?
