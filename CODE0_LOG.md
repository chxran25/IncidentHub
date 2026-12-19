# Code0 Log

A running log of real tasks done with the Code0 (CodeZero) VS Code extension. Each entry is written right after the task.

### 1. Code review of the incident service, 2026-12-20
- **Goal:** Get a second opinion on `server/src/services/incident.service.js`, the core business logic (status workflow, edits, notes, listing), before submitting.
- **What I asked Code0:** "Review `server/src/services/incident.service.js` for bugs, edge cases and code quality. Be specific."
- **What it produced:** A structured review with about 15 findings plus priorities. Code0 read the service, the Incident model and `incidentStatus.js`, and said itself that it had *not* read the validation layer, controllers or error handler.
- **What I verified / changed myself:** I checked every finding against the code and the test suite, with Claude Code helping cross-reference. Roughly half were false positives, because the review looked at one file in isolation:
  - ❌ *"PATCH can change `status` / `resolvedAt`"*: already prevented. `updateIncidentSchema` is a Zod `strictObject`, so unknown keys return 400, and the test `cannot be bypassed through PATCH` covers it. Its suggested whitelist even included `service`, which PATCH deliberately doesn't accept.
  - ❌ *"Malformed ids cause a 500"*: already handled. `errorHandler` maps Mongoose `CastError` to 400, and the test `returns 400 for a malformed id` covers it.
  - ❌ *"`$push` skips the schema's maxlength"*, *"limit=0 / unsafe sort"*: already enforced by the Zod schemas (message ≤ 2000 and trimmed; limit 1–100; sort is a fixed enum).
  - ❌ *"deleteIncident doesn't check roles"*: by design. Authorization is in the route (`requireRole('admin')`).
  - ✅ **Real: no sort tiebreaker.** Sorting by severity has many ties, so offset pagination can repeat or skip incidents between pages. This was the most useful catch.
  - ✅ **Real: `updateIncident` has no concurrency guard.** Two simultaneous edits: last write wins, and the timeline's "before" value can be stale. `changeStatus` is already protected with a conditional update; edits are not.
  - ✅ Real, small: the timeline says "assignee updated" without saying who; a 404 would be more accurate than a 409 when the incident is deleted mid status change.
- **Outcome:** No code changed from the review itself; the two most important real findings were fixed by Code0 in entry 2. The main lesson: Code0's review was useful for finding concurrency and pagination edge cases, but every finding had to be checked against the surrounding layers before acting on it.

### 2. Fixing the review findings: stable pagination and safe concurrent edits, 2026-12-20
- **Goal:** Fix the two most important real issues from entry 1, with tests, without touching the validation layer.
- **What I asked Code0:** "Fix two issues from your review, with tests in `server/tests/incidents.test.js`: (1) add `_id` as a tiebreaker to the sort in `listIncidents` so pagination is stable; (2) make `updateIncident` safe against concurrent edits, using a conditional update like `changeStatus` does, and return 409 if the incident changed in the meantime. Don't change the validation layer."
- **What it produced:** I approved its diffs in Normal mode.
  - A `withIdTiebreaker()` helper: `-severity` becomes `-severity -_id`, so ties follow the direction of the main sort.
  - `updateIncident` rewritten from read, then `save()`, to a single `findOneAndUpdate({ _id, __v })` with `$inc: { __v: 1 }` and `runValidators: true`. It returns **404** if the incident was deleted meanwhile and **409** if someone else edited it.
  - 5 new tests: a forced edit race (409, and the first edit survives), deleted-mid-update (404), sequential edits still working, paging 7 equal-severity incidents 2 at a time with no repeats or gaps (all 4 sort options), and tie order by `_id` in both directions.
  - It respected the constraint and left the Zod schemas alone.
- **What I verified / changed myself** (with Claude Code helping run the checks):
  - Ran the full suite: **44/44 pass** (39 existing + 5 new).
  - Checked the tests actually catch the bugs: put the *previous* `incident.service.js` back temporarily and re-ran. Exactly the 4 bug tests failed and the other 16 passed; with Code0's version all passed. (My first attempt at this check wrongly failed 17 tests, because PowerShell re-encoded the file's `→` characters when writing it; redoing it with a byte-exact copy fixed that.)
  - Read the diff. The race test is clever: it hooks `Incident.findById` with `vi.spyOn` to land a competing edit *between* the read and the write, deterministically. The trade-off is that it depends on the service reading with `findById` first.
  - **Corrected one thing:** Code0's comment claimed the write applies "only if nobody saved the incident since we read it". Status changes and notes don't increment `__v`, so the guard only detects *other edits*. That's safe, because those writes touch different fields and `$push` is atomic, but the comment overstated it, so I rewrote it.
- **Outcome:** Commit `f31d154`. Two real bugs fixed and covered by tests.

### 3. Understanding the login flow end to end, 2026-12-20
- **Goal:** Make sure I can explain authentication from the form to the database and back (a likely interview question), and check that the code does what I think it does.
- **What I asked Code0:** "Explain how login works in this project, from the login form in the React client to the cookie, to how later API requests are authenticated."
- **What it produced:** In 18 seconds and 3 tool calls (about $0.07), it read the client (`AuthPage`, `AuthContext`, `api/client.js`, `ProtectedRoute`) and the server (routes, `auth.service`, `auth.controller`, `middleware/auth`). It gave a 7-step walkthrough:
  - the form, then `apiFetch` through the Vite proxy;
  - the rate limiter, then Zod, then bcrypt with a dummy-hash timing guard;
  - the JWT `{ sub }` in an `httpOnly` / `SameSite=Lax` cookie whose `maxAge` matches the token's `exp`;
  - the user cached under `['me']`;
  - the per-request `auth` middleware, which reloads the user from the DB;
  - refresh, expiry and logout handling;
  - and a "things to know" list: no refresh token, no server-side revocation, SameSite as the only CSRF defence.
- **What I verified / changed myself** (with Claude Code helping cross-check):
  - Checked each step against the code. Everything was accurate, including easy-to-miss details:
    - why `fetch` sends the cookie without a `credentials` option (same origin via the proxy);
    - why a page refresh shows a spinner instead of bouncing to `/login`;
    - why the cookie is cleared with the same options it was set with.
  - Its limitations list matches the README's known limitations.
  - **Found a real bug from its explanation.** It mentioned, without flagging it, that "logout goes through the `auth` middleware". That means an expired or invalid token makes logout return 401, the cookie is never cleared, and the Log out button silently does nothing. I removed `auth` from the logout route and added a test (`still logs out (and clears the cookie) when the token is invalid`). 45/45 tests pass.
- **Outcome:** Commit `e959c7d`, the logout fix. The explanation itself became my interview prep for "how does authentication work?".
