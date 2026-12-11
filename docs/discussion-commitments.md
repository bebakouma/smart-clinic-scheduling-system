# Discussion Commitments

Questions and answers from the weekly capstone discussion posts (professor and
peers), captured so the commitments made publicly are carried into the
implementation. Review the relevant section before building each task.

> How to use this file: each entry records who asked, what was asked, what I
> answered, and the concrete implementation implications ("commitments"). When
> implementing a task, confirm the code matches the commitments listed here.

---

## Task 20 — Real notification integration (SendGrid / Twilio)

### Q (Prof. Hatim Alzoubi): Are you leaning toward SendGrid or Twilio, and why?
**My answer (corrected):** Leaning toward the Twilio ecosystem. Twilio owns
SendGrid, so SendGrid is used for email and Twilio for SMS under one vendor with
a shared login. They keep separate APIs, SDKs, and billing, but both offer
well-documented Node.js SDKs that fit the existing Express backend. Plan: start
with email through SendGrid, then add SMS through Twilio, keeping patient
information secure throughout.

**Commitments / implications:**
- SendGrid = email, Twilio = SMS (two separate SDKs, not one unified API). ✅ implemented as two providers.
- Email-first rollout; SMS adapter present but minimal. ✅ `twilio.provider.js` is ready but minimal.
- Keep patient info secure: credentials in env vars (never committed); send only the minimum needed. ✅ env-based keys; console provider logs channel/recipient only, never the message body.

### Q (Peer, Mia Lee): I've never heard of SendGrid or Twilio. How will they help you meet next week's goal and continue the project?
**My answer:** SendGrid sends emails, Twilio sends SMS. Example: a patient with a
10 AM appointment tomorrow automatically gets an email (SendGrid) or text
(Twilio) reminder, so staff don't contact each patient manually. Next-week goal:
create accounts, get API credentials, write code to connect to the Node.js
backend, then test the reminder process.

**Commitments / implications:**
- The reminder flow must demonstrably produce a reminder per eligible appointment. ✅ wired into `reminders.service.js`.
- Accounts/credentials are only needed for real delivery; dev/test uses the console provider (no account). ✅ default `NOTIFICATION_PROVIDER=console`.

---

## Task 21 — Scheduled reminder job (node-cron)  [DONE — see status per item]

### Q (Prof. Hatim Alzoubi): What interval are you planning for node-cron? How will you avoid duplicate reminders if a run overlaps the next scheduled trigger?
**My answer:**
- Run every 15 minutes (`*/15 * * * *`). Reminders target appointments within
  the next 24 hours, so 15 minutes is frequent enough to catch new appointments
  without unnecessary DB load.
- Duplicate prevention is at the data level: the reminder service already skips
  any appointment that already has a reminder log, so even if runs overlap or an
  appointment is picked up twice, only one reminder is recorded.
- Plan to prevent overlapping runs (a new run won't start while the previous is
  still processing).
- Will look at a database-level safeguard (e.g., a unique constraint on the
  reminder log) for the case where multiple processes run the job at once.
- Interval and an enable/disable option will be configurable via environment
  variables.

**Commitments to implement in Task 21 (status):**
1. ✅ Default cron `*/15 * * * *`, configurable via `REMINDER_CRON`. (`DEFAULT_CRON` in reminders.scheduler.js)
2. ✅ Enable/disable flag via `REMINDER_JOB_ENABLED` (default true).
3. ✅ Non-overlapping execution guard — `createGuardedRunner()` uses an in-process `isRunning` flag; an overlapping tick is skipped, not run concurrently. Covered by unit tests.
4. ✅ Data-level duplicate guard preserved — `runReminders()` still skips appointments that already have a reminder log (unchanged).
5. ⏳ DEFERRED (documented): database-level safeguard — a unique constraint on
   `ReminderLog.appointment_id` (or atomic upsert) to close the cross-process
   read-then-write race. The in-process guard handles the single-instance case
   we run today; the DB constraint is the real fix once more than one instance
   runs (deployment / Task 28+). Called out in the Task 21 code comments and
   tasks.md as a follow-up, consistent with "I'll look at a DB-level safeguard."

---

## Task 22 — Patient check-in endpoint  [DONE]

### Q (Prof. Hatim Alzoubi): For Task 22, will the checked-in status be set only by staff, or will patients also be able to trigger it themselves?
**My answer:** Starting with staff-managed check-in (authorized clinic staff update
an appointment to checked-in when a patient arrives). Patient self check-in via a
kiosk / tablet (possibly a Raspberry Pi) comes later, with the system verifying the
appointment before updating its status. Focus first on the basic endpoint, tested.

**Commitments / implications (status):**
1. ✅ Staff-managed first — `POST /api/checkin` is protected by `requireRole(['admin','staff'])`.
2. ✅ Verify the appointment before updating — check-in rejects not-found, terminal (cancelled/completed), no_show, and already-checked-in states.
3. ⏳ Patient self check-in (kiosk/tablet, possibly Raspberry Pi) deferred to Tasks 23-26. Note to self: the IoT device in Task 24 is a *software simulator* first; a Raspberry Pi is the hardware target if taken further — do not overcommit to hardware.
4. ⏳ When self check-in is added, device/kiosk requests must authenticate (device token/API key) per Task 26 — the current endpoint is staff-JWT only.

---

## Task 23 — Check-in kiosk UI  [DONE]

### Q (Prof. Hatim Alzoubi): For Task 23, how will the kiosk verify the patient's identity before matching them to an appointment?
**My answer:** The kiosk asks for the appointment confirmation code and date of
birth, and only matches an appointment when both agree. A failed attempt returns
the same generic error either way, and the confirmation screen shows only minimal
details (first name and appointment time). Since the kiosk is not a staff user, its
requests will be secured with a device token in Task 26.

**Commitments / implications (status):**
1. ✅ Code + date of birth required — `verifyKioskIdentity()` in `appointments.service.js`.
2. ✅ Same generic error for wrong code and wrong date of birth (covered by unit and integration tests).
3. ✅ Minimal response: only `first_name` and `appointment_datetime` (tests assert no last name, phone, email, notes, or date of birth).
4. ✅ Identity is verified again on the check-in call, so the server never trusts the lookup step.
5. ⏳ Device token for kiosk requests — Task 26. Until then `/api/kiosk/*` is open to anyone who has a valid code AND the matching date of birth, limited by the kiosk rate limit. Do not describe the kiosk as device-authenticated before Task 26 is done.
6. Date of birth is a lightweight check suited to self check-in, not strong identity verification.

---

## Task 25 — Real-time dashboard updates  [DONE]

### Q (Prof. Hatim Alzoubi): For Task 25, will the real-time updates use something like WebSockets, or polling the backend?
**My answer (as drafted; confirm it matches what was posted):** Polling. The dashboard
requests a small live-status endpoint every few seconds to get the checked-in patients
and the waiting-room count. Check-ins are relatively infrequent, so polling gives a near
real-time view without the extra setup WebSockets need (authenticating the connection,
configuring the web server). It reuses the existing staff login and rate limiting. If it
turns out too slow, WebSockets can come later.

**Commitments / implications (status):**
1. ✅ Polling every few seconds (5 s) against one small endpoint, `GET /api/dashboard/live`.
2. ✅ Reuses the existing staff login and roles, and rate limiting (with its own limit, because the shared limit of 300 per 15 minutes would block several dashboards on one clinic network).
3. ✅ Shows checked-in patients and the waiting-room count, as `tasks.md` requires.
4. ⏳ Upgrade path if polling proves too slow: WebSockets or server-sent events. Both need the connection authenticated (a browser cannot send an `Authorization` header on a WebSocket or EventSource) and the nginx config changed for deployment (Tasks 28 to 30).
5. Note: the staff UI still has no login page (Task 17 marked it done, but `Login.jsx` is a placeholder). Decide whether to build it before the demo in Task 27.

---

## Task 24 — Simulated IoT check-in device  [DONE]
## Task 26 — IoT security  [DONE]

### Q (Prof. Hatim Alzoubi): For Task 24, will the simulated IoT device run with no auth check at all until Task 26, or will you put a temporary placeholder check in now?
**My answer:** A temporary placeholder check now, rather than leaving the device
endpoint open. The simulated device sends a token with each request, and the
backend validates it before processing the check-in event. In Task 26 this is
replaced by unique device credentials and stronger authentication, so the IoT
integration can be tested in Task 24 with basic security in place.

**Commitments to implement in Task 24 (status: DONE):**
1. ✅ Placeholder device token check: one shared `DEVICE_TOKEN` env var, sent in the `X-Device-Token` header, compared in constant time (`middleware/deviceAuth.js`).
2. ✅ Missing or wrong token gets 401 BEFORE the body is validated or the database is touched (tests assert the database is not called, and that a wrong token plus an invalid body gives 401, not 400). It also fails closed when `DEVICE_TOKEN` is unset.
3. ✅ Token is never hardcoded, committed, or logged (tests check responses and logs; the simulator never prints it). `DEVICE_TOKEN=` is in `.env.example` with no value.
4. ✅ Tests for valid, missing, and wrong tokens, plus a staff JWT not being accepted as a device token.
5. ✅ Documented as a temporary placeholder (`docs/iot-device.md`, code comments, `tasks.md`).
6. ✅ Scope stated accurately: protects the device endpoint only; the browser kiosk is not token-protected (see `docs/iot-device.md`).

**Commitments implemented in Task 26 (status: DONE):**
1. ✅ Unique token for each device: `Device` table, admin registers with `POST /api/devices` and gets a random 256-bit token once. The shared `DEVICE_TOKEN` is gone (a test checks it is no longer accepted).
2. ✅ TLS in production: `middleware/requireTls.js` rejects plain HTTP with 403 when `NODE_ENV=production` or `REQUIRE_TLS=true`, before the token is checked. `TRUST_PROXY` makes it work behind a hosting load balancer; without it, a spoofed `X-Forwarded-Proto` is ignored (tested).
3. ✅ Tests for valid, invalid (unknown, one character longer), missing, and revoked tokens, plus a mutation check: removing each check (token, revocation, TLS, device id binding, admin-only register) makes tests fail.
4. ✅ "Stronger authentication" defined and built as: tokens stored only as a SHA-256 hash; the event is recorded under the device that owns the token, and a body `deviceId` that does not match is rejected (403); `last_seen_at` per device. Not done: tokens do not expire on their own (they last until revoked).
5. ✅ Token revocation: the posted reply did promise it. `PATCH /api/devices/:id/revoke` stops that device immediately; other devices keep working (tested end to end).
6. ⏳ Browser kiosk authentication: NOT done in Task 26, deferred. A token in a web page is not secret, so this needs a different design (for example a staff-started kiosk session). The kiosk still relies on code + date of birth + rate limit, and the docs say so.

---

## Login page and admin-only registration (from the Task 25 thread)

### Q (Prof. Hatim Alzoubi): Will the login page be a quick addition for the demo, or does it also need to tie into the role-based access?
**My answer (posted):** It ties into role-based access. The backend already issues a token with the user's role and checks it on every route, so the login page signs the user in, sends the token with each request, sends signed-out users to the login page, and offers logout. It will also hide actions a role cannot use (the backend still enforces it). Registration currently lets the caller choose their own role, so it will be restricted to admins.

### Q (Prof. Hatim Alzoubi): How will you create the first admin if only admins can assign roles?
**My answer (drafted, confirm it was posted):** The seed script creates the first admin from environment variables, skips it if an admin already exists, and refuses to run if the password is missing. After that, `POST /api/auth/register` requires an admin token. In production the variables go in the host's secret settings.

**Commitments:**
1. ✅ (Task 26) `POST /api/auth/register` requires an admin token. 401 without login, 403 for other roles, login stays public (tested).
2. ✅ (Task 26) Seed creates the first admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` (bcrypt hash, password never logged), skips if an admin exists, and stops before adding sample data if the variables are missing or the password is under 8 characters (tested). Also fixed: the seed could not find `@prisma/client` when run from `scripts/`.
3. ⏳ (Task 27) Staff login page: sign in, attach the token, redirect signed-out users, logout, hide actions a role cannot use.

---

## Notes

- Keep this file updated after each weekly discussion exchange.
- Before marking a task complete, re-read its section here and confirm every
  listed commitment is satisfied (or explicitly deferred with a reason).
