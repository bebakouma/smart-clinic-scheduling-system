# Implementation Plan: Smart Clinic Scheduling System

## Overview

This plan implements the Smart Clinic Scheduling System using React, Node.js/Express, PostgreSQL, and Prisma. Tasks are ordered so each step builds on the previous one, with no orphaned code. Property-based tests use fast-check, unit/integration tests use Jest + Supertest. All tasks including tests are required.

The plan spans three courses:

- **Tasks 1–15 — SWE-540 (MVP build):** Core scheduling system, modules, tests, frontend, and deployment planning. (Complete except remaining test tasks.)
- **Tasks 16–19 — SWE-550 (Security):** Authentication, RBAC, hardening, and security testing.
- **Tasks 20–27 — SWE-570 (IoT & Embedded):** Real notifications, patient check-in kiosk, simulated IoT device, and real-time updates.
- **Tasks 28–35 — SWE-590 (Capstone):** Live deployment, production hardening, a smart feature, end-to-end testing, and final presentation.

See `docs/roadmap.md` for the week-by-week schedule mapping each task to a course week.

## Task Dependency Graph

Tasks are executed sequentially; each phase depends on the completion of the previous one. Within the MVP, module tasks (3, 4, 6, 7, 8, 9) precede their checkpoints (5, 10) and the serialization tests (11).

```mermaid
graph TD
    T1[1. Project setup] --> T2[2. Prisma schema]
    T2 --> T3[3. Patient module]
    T2 --> T4[4. Appointment module]
    T3 --> T5[5. Checkpoint]
    T4 --> T5
    T5 --> T6[6. Waitlist module]
    T5 --> T7[7. Reminder module]
    T5 --> T8[8. Intake module]
    T5 --> T9[9. Dashboard module]
    T6 --> T10[10. Backend checkpoint]
    T7 --> T10
    T8 --> T10
    T9 --> T10
    T10 --> T11[11. Serialization tests]
    T11 --> T15[15. Final checkpoint]
    T12[12. Frontend init] --> T13[13. Frontend pages]
    T13 --> T14[14. Seed & finalize]
    T14 --> T15

    T15 --> T16[16. Auth foundation]
    T16 --> T17[17. Wire auth + RBAC]
    T17 --> T18[18. Security hardening]
    T18 --> T19[19. Security test suite]

    T19 --> T20[20. Real notifications]
    T20 --> T21[21. Scheduled reminders]
    T21 --> T22[22. Check-in endpoint]
    T22 --> T23[23. Kiosk UI]
    T23 --> T24[24. IoT device sim]
    T24 --> T25[25. Real-time dashboard]
    T25 --> T26[26. IoT security]
    T26 --> T27[27. IoT integration tests]

    T27 --> T28[28. Deployment setup]
    T28 --> T29[29. Deploy backend + DB]
    T29 --> T30[30. Deploy frontend]
    T30 --> T31[31. Production hardening]
    T31 --> T32[32. Smart feature]
    T32 --> T33[33. E2E testing]
    T33 --> T34[34. Documentation]
    T34 --> T35[35. Presentation]
```

Execution waves (each wave depends on the previous; tasks within a wave may proceed in order):

```json
{
  "waves": [
    { "wave": 1, "tasks": ["1", "2"] },
    { "wave": 2, "tasks": ["3", "4", "12"] },
    { "wave": 3, "tasks": ["5", "13"] },
    { "wave": 4, "tasks": ["6", "7", "8", "9", "14"] },
    { "wave": 5, "tasks": ["10", "11", "15"] },
    { "wave": 6, "tasks": ["16"] },
    { "wave": 7, "tasks": ["17"] },
    { "wave": 8, "tasks": ["18"] },
    { "wave": 9, "tasks": ["19"] },
    { "wave": 10, "tasks": ["20"] },
    { "wave": 11, "tasks": ["21"] },
    { "wave": 12, "tasks": ["22"] },
    { "wave": 13, "tasks": ["23"] },
    { "wave": 14, "tasks": ["24"] },
    { "wave": 15, "tasks": ["25"] },
    { "wave": 16, "tasks": ["26"] },
    { "wave": 17, "tasks": ["27"] },
    { "wave": 18, "tasks": ["28"] },
    { "wave": 19, "tasks": ["29"] },
    { "wave": 20, "tasks": ["30"] },
    { "wave": 21, "tasks": ["31"] },
    { "wave": 22, "tasks": ["32"] },
    { "wave": 23, "tasks": ["33"] },
    { "wave": 24, "tasks": ["34"] },
    { "wave": 25, "tasks": ["35"] }
  ]
}
```

## Tasks

- [x] 1. Initialize project structure and configure backend
  - Create `backend/package.json` with Express, Prisma, Joi, cors, dotenv dependencies
  - Create `backend/src/app.js` with Express app setup, JSON parsing, CORS, and route mounting
  - Create `backend/src/server.js` entry point
  - Create `backend/src/middleware/errorHandler.js` global error handler returning JSON error envelope
  - Create `backend/src/middleware/responseEnvelope.js` helper for wrapping success responses in `{ data: ... }`
  - Create `.env.example` with DATABASE_URL placeholder
  - Create `docker-compose.yml` with PostgreSQL service
  - _Requirements: 10.1, 10.4, 11.1, 11.2_

- [x] 2. Define Prisma schema and generate client
  - Create `backend/prisma/schema.prisma` with Patient, Appointment, ReminderLog, WaitlistEntry, IntakeForm models as defined in the design
  - Run `npx prisma generate` to generate the Prisma client
  - Create `backend/src/config/database.js` exporting a shared PrismaClient instance
  - _Requirements: All data model requirements_

- [x] 3. Implement Patient module
  - [x] 3.1 Create patient repository, service, validator, controller, and routes
    - `backend/src/repositories/patients.repository.js` — Prisma CRUD operations
    - `backend/src/services/patients.service.js` — required field validation, delegates to repository
    - `backend/src/validators/patients.validator.js` — Joi schema for create/update
    - `backend/src/controllers/patients.controller.js` — request handling with response envelope
    - `backend/src/routes/patients.routes.js` — wire GET, POST, PUT, DELETE endpoints
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 3.2 Write property tests for Patient module
    - **Property 1: Patient creation round-trip**
    - **Validates: Requirements 1.1, 1.3**
    - **Property 2: Patient required field validation**
    - **Validates: Requirements 1.6**

  - [x] 3.3 Write unit tests for Patient service
    - Test required field validation logic
    - Test edge cases: empty strings, missing fields
    - _Requirements: 1.1, 1.6_

- [x] 4. Implement Appointment module
  - [x] 4.1 Create appointment repository, service, validator, controller, and routes
    - `backend/src/repositories/appointments.repository.js` — Prisma CRUD with filtering
    - `backend/src/services/appointments.service.js` — future date validation, status transitions, patient existence check
    - `backend/src/validators/appointments.validator.js` — Joi schemas for create/update/status
    - `backend/src/controllers/appointments.controller.js` — request handling
    - `backend/src/routes/appointments.routes.js` — wire GET, POST, PUT, PATCH, DELETE endpoints
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.3, 4.1, 4.3, 5.1, 5.2, 5.3_

  - [x] 4.2 Write property tests for Appointment module
    - **Property 3: Appointment creation defaults to scheduled**
    - **Validates: Requirements 2.1**
    - **Property 4: Past date rejection**
    - **Validates: Requirements 2.4, 3.2**
    - **Property 5: Reschedule preserves non-date fields**
    - **Validates: Requirements 3.1**
    - **Property 6: Terminal status appointments cannot be modified**
    - **Validates: Requirements 3.3, 4.3**
    - **Property 8: Status update validation and persistence**
    - **Validates: Requirements 5.1, 5.2, 5.3**

  - [x] 4.3 Write unit tests for Appointment service
    - Test future date validation
    - Test status transition logic
    - Test patient existence check
    - _Requirements: 2.4, 3.3, 5.1_

- [x] 5. Checkpoint - Ensure patient and appointment modules work
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement Waitlist module
  - [x] 6.1 Create waitlist repository, service, validator, controller, and routes
    - `backend/src/repositories/waitlist.repository.js` — Prisma CRUD with matching query
    - `backend/src/services/waitlist.service.js` — add entry, match on cancellation (by type and date, oldest first)
    - `backend/src/validators/waitlist.validator.js` — Joi schema for waitlist entry
    - `backend/src/controllers/waitlist.controller.js` — request handling
    - `backend/src/routes/waitlist.routes.js` — wire GET, POST, PATCH endpoints
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 6.2 Integrate waitlist processing into appointment cancellation
    - Update `appointments.service.js` to call `waitlist.service.processCancellation()` when an appointment is cancelled
    - _Requirements: 4.2, 7.2, 7.3_

  - [x] 6.3 Write property tests for Waitlist module
    - **Property 7: Cancellation sets status and triggers waitlist**
    - **Validates: Requirements 4.1, 4.2, 7.3**
    - **Property 11: Waitlist entry creation defaults to waiting**
    - **Validates: Requirements 7.1**

  - [x] 6.4 Write unit tests for Waitlist service
    - Test matching logic: type match, date match, oldest-first selection
    - Test no-match scenario
    - _Requirements: 7.2, 7.3, 7.5_

- [ ] 7. Implement Reminder module
  - [x] 7.1 Create reminder repository, service, controller, and routes
    - `backend/src/repositories/reminders.repository.js` — Prisma queries for reminder_logs
    - `backend/src/services/reminders.service.js` — find eligible appointments (within 24h, not cancelled, not already reminded), create log entries
    - `backend/src/controllers/reminders.controller.js` — request handling
    - `backend/src/routes/reminders.routes.js` — wire GET, POST endpoints
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 7.2 Write property tests for Reminder module
    - **Property 9: Reminder eligibility filtering**
    - **Validates: Requirements 6.1, 6.3**
    - **Property 10: Reminder log completeness**
    - **Validates: Requirements 6.2**

  - [x] 7.3 Write unit tests for Reminder service
    - Test 24-hour window filtering
    - Test cancelled appointment exclusion
    - Test duplicate reminder prevention
    - _Requirements: 6.1, 6.3_

- [x] 8. Implement Intake module
  - [x] 8.1 Create intake repository, service, validator, controller, and routes
    - `backend/src/repositories/intake.repository.js` — Prisma CRUD
    - `backend/src/services/intake.service.js` — validate appointment exists, link to patient
    - `backend/src/validators/intake.validator.js` — Joi schema for intake form
    - `backend/src/controllers/intake.controller.js` — request handling
    - `backend/src/routes/intake.routes.js` — wire GET, POST, PUT endpoints
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [x] 8.2 Write property tests for Intake module
    - **Property 13: Intake form round-trip**
    - **Validates: Requirements 8.1, 8.2**

  - [x] 8.3 Write unit tests for Intake service
    - Test appointment existence validation
    - Test intake form creation and retrieval
    - _Requirements: 8.1, 8.4_

- [x] 9. Implement Dashboard module
  - [x] 9.1 Create dashboard service, controller, and routes
    - `backend/src/services/dashboard.service.js` — aggregate counts: today's appointments, upcoming, cancelled, no-shows, active waitlist
    - `backend/src/controllers/dashboard.controller.js` — request handling
    - `backend/src/routes/dashboard.routes.js` — wire GET endpoints
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 9.2 Write property tests for Dashboard module
    - **Property 12: Dashboard summary accuracy**
    - **Validates: Requirements 9.1, 9.2, 9.3**

- [x] 10. Checkpoint - Ensure all backend modules work
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Write serialization property tests
  - [x] 11.1 Write property tests for API envelope and serialization
    - **Property 14: API response envelope consistency**
    - **Validates: Requirements 11.1, 11.2**
    - **Property 15: Domain object JSON serialization round-trip**
    - **Validates: Requirements 11.3**

- [x] 12. Initialize frontend application
  - Create React app in `frontend/` with Vite
  - Install Tailwind CSS, React Router, and configure base layout
  - Create `frontend/src/services/api.js` base fetch wrapper
  - Create shared layout component with sidebar navigation
  - _Requirements: All frontend-related_

- [ ] 13. Implement frontend pages
  - [x] 13.1 Create Dashboard page
    - Display summary cards (today, upcoming, cancelled, no-shows, waitlist count)
    - Display today's appointment list
    - Fetch from `/api/dashboard/summary` and `/api/dashboard/today`
    - _Requirements: 9.1, 9.2_

  - [x] 13.2 Create Patients page
    - Patient list table with create/edit modal
    - Fetch from `/api/patients`, POST/PUT for create/update
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [x] 13.3 Create Appointments page
    - Appointment list with status/date filters
    - Create, reschedule, cancel, and status-change actions
    - Fetch from `/api/appointments`
    - _Requirements: 2.1, 2.2, 3.1, 4.1, 5.1_

  - [x] 13.4 Create Waitlist page
    - Waitlist entries table with add-to-waitlist form
    - Fetch from `/api/waitlist`
    - _Requirements: 7.1, 7.4_

  - [x] 13.5 Create Intake Form page
    - Intake submission form linked to an appointment
    - Fetch from `/api/intake`
    - _Requirements: 8.1, 8.2_

  - [x] 13.6 Create Reminder Logs page
    - Read-only table of reminder log entries
    - Fetch from `/api/reminders/logs`
    - _Requirements: 6.4_

- [x] 14. Create seed script and finalize
  - Create `scripts/seed.js` to populate database with sample patients, appointments, waitlist entries, and intake forms
  - Create `README.md` with project description, tech stack, setup instructions, and feature list
  - _Requirements: All_

- [ ] 15. Final checkpoint - Full system verification
  - Ensure all tests pass, ask the user if questions arise.

---

# Phase 2: Security (SWE-550)

Harden the application: authentication, authorization, defensive programming, and security testing. Builds on the completed MVP.

- [x] 16. Implement authentication foundation
  - Add `User` model to `backend/prisma/schema.prisma` (id, email, password_hash, role, name, created_at, updated_at) and run migration
  - Create `backend/src/repositories/users.repository.js` — Prisma CRUD for users
  - Create `backend/src/services/auth.service.js` — register (hash password with bcrypt), login (verify password, issue JWT)
  - Create `backend/src/validators/auth.validator.js` — Joi schemas for register/login
  - Create `backend/src/controllers/auth.controller.js` and `backend/src/routes/auth.routes.js` — wire `POST /api/auth/register`, `POST /api/auth/login`
  - Write unit tests for auth service (password hashing, login success/failure, token issuance)
  - _Requirements: Security design — Authentication_

- [x] 17. Wire authentication and RBAC to all routes
  - Apply `authMiddleware` (JWT verify) to all `/api/*` routes except auth endpoints
  - Apply `requireRole` per the role-permission matrix (Admin, Staff, Provider, Read-Only)
  - Update frontend `api.js` to attach the JWT token and add a login page
  - Write integration tests confirming protected routes reject unauthenticated/unauthorized requests
  - _Requirements: Security design — RBAC, Role-Permission Matrix_

- [x] 18. Security hardening (defensive programming)
  - Add `express-rate-limit` on `/api/*` routes
  - Restrict CORS `allowedOrigins` to the known frontend domain via env config
  - Add request body size limits
  - Ensure logs never contain patient PII or request bodies
  - _Requirements: Security design — API Security Controls_

- [x] 19. Security test suite
  - RBAC tests: unauthenticated (401), wrong role (403), expired token, tampered signature
  - PII-leak tests: error responses and logs contain no patient data
  - Input-validation security tests: SQL injection, XSS payload, oversized body, invalid IDs
  - Run `npm audit` and document dependency risk review
  - _Requirements: Security Test Plan (design.md)_
  - Added `tests/integration/security.jwt.test.js` (expired/tampered/forged tokens, malformed headers)
  - Added `tests/integration/security.pii.test.js` (generic 500s, no stack/PII in responses, no body in logs, no password hash)
  - Added `tests/integration/security.input-validation.test.js` (injection in params, XSS payload, invalid IDs, oversized body)
  - Documented the `npm audit` dependency risk review in `docs/security-audit.md`

---

# Phase 3: IoT & Embedded (SWE-570)

Extend the secured application with a real notification pipeline, patient self check-in, and a simulated IoT device with real-time dashboard updates.

- [x] 20. Real notification integration
  - Integrate an email/SMS provider (SendGrid or Twilio) behind a notification service abstraction
  - Replace the simulated reminder send with real delivery; record provider status in `ReminderLog`
  - Keep a test/dev mode that logs instead of sending
  - _Requirements: Future enhancement — real notifications_
  - Added `src/services/notifications/notification.service.js` (provider abstraction, env-driven selection, console fallback)
  - Added providers: `console.provider.js` (dev/test default, logs only), `sendgrid.provider.js` (email), `twilio.provider.js` (SMS)
  - Wired `reminders.service.js` to deliver via the notification service and record the returned provider status in `ReminderLog`
  - Added env vars to `.env.example` (`NOTIFICATION_PROVIDER`, SendGrid/Twilio keys) and optional deps `@sendgrid/mail`, `twilio`
  - Added `tests/unit/notification.service.test.js`; email-first, SMS adapter ready for rollout

- [x] 21. Scheduled reminder job
  - Add a scheduled job (node-cron) that runs the reminder process automatically on an interval
  - Make interval and enable/disable configurable via env
  - _Requirements: Known limitation — manual reminder trigger_
  - Added `src/services/reminders.scheduler.js`: node-cron job, default `*/15 * * * *`, env-configurable interval and enable/disable
  - Non-overlapping execution guard so a new run is skipped while the previous run is still in progress
  - Preserves the existing data-level duplicate guard (skip appointments that already have a reminder log)
  - Wired into `server.js` startup; added `REMINDER_JOB_ENABLED` and `REMINDER_CRON` to `.env.example`
  - Added `tests/unit/reminders.scheduler.test.js` (config, non-overlap guard, error-release)
  - Follow-up noted: DB-level unique constraint on `ReminderLog.appointment_id` for multi-process safety

- [x] 22. Patient check-in endpoint
  - Add a `checked_in` state and `checked_in_at` to the `Appointment` model; run migration
  - Create `POST /api/checkin` (by appointment or confirmation code) that transitions the appointment to checked-in
  - Write unit tests for check-in rules (only valid, non-terminal appointments can check in)
  - _Requirements: IoT feature — self check-in_
  - Schema: added `checked_in` (Boolean, default false), `checked_in_at` (DateTime?), and `confirmation_code` (unique) to `Appointment`; regenerated Prisma client (run `prisma migrate dev` at deployment)
  - Added `appointments.service.checkIn()` — lookup by appointmentId or confirmationCode; rejects terminal/no_show and already-checked-in; sets `status='checked_in'`, `checked_in=true`, `checked_in_at=now`
  - Added `checkinSchema` validator, `findByConfirmationCode` repo method, `POST /api/checkin` route (staff-managed: `requireRole(['admin','staff'])`)
  - Added `tests/unit/checkin.service.test.js` (10) and `tests/integration/checkin.endpoint.test.js` (6: 401/403/400/200/409/404)
  - Staff-managed check-in now; patient self check-in via kiosk/IoT device comes in Tasks 23-26 (will use device auth)

- [x] 23. Check-in kiosk UI
  - Create a tablet-style kiosk page in the frontend for patient self check-in
  - Simple flow: enter confirmation code / lookup, confirm, show success
  - _Requirements: IoT feature — self check-in_
  - Frontend: `pages/Kiosk.jsx` at `/kiosk` (full screen, no staff sidebar). Steps: enter code + date of birth, confirm appointment, success. Clears itself after success (8s) and after 30s of inactivity on the confirm screen
  - Backend: `POST /api/kiosk/lookup` (verify and show, no change) and `POST /api/kiosk/checkin` (verify again, then check in). No staff login; identity is confirmation code + date of birth
  - Privacy: wrong code and wrong date of birth return the same generic 404; the response contains only first name and appointment time; a stricter rate limit (`KIOSK_RATE_LIMIT_MAX`, default 60 per 15 min)
  - Confirmation codes: appointments now get an 8-character code on creation (`utils/confirmationCode.js`, no look-alike characters); the reminder message includes it
  - Check-in rules from Task 22 are shared by staff and kiosk check-in (`assertCanCheckIn`)
  - Tests: `kiosk.service.test.js` (unit) and `kiosk.endpoint.test.js` (integration)
  - Known limits (interim until Task 26): kiosk routes have no device authentication yet; appointments created before this task have no code, so those patients check in with staff; the page was verified by a production build, not yet exercised in a browser

- [x] 24. Simulated IoT check-in device
  - Create a standalone device simulator (Node script) that sends check-in / occupancy events to the backend over HTTP or MQTT
  - Document how to run the simulator
  - _Requirements: IoT feature — embedded device_
  - Simulator: `scripts/iot-device-simulator.js` (no dependencies, Node 18+). Commands `checkin <CODE>`, `occupancy <COUNT>`, `run` (a short session where each successful scan raises the waiting-room count). Token only from `DEVICE_TOKEN`, never printed; codes masked in output; exit codes 0 / 1 / 2
  - Backend: `POST /api/device/events` for `checkin` (by scanned confirmation code, reuses the Task 22 check-in rules, no patient details returned) and `occupancy` (latest count per device, in memory until Task 25)
  - Temporary placeholder device token (`middleware/deviceAuth.js`): shared `DEVICE_TOKEN` in the `X-Device-Token` header, constant-time compare, 401 before validation or any database work, fails closed when unset. Replaced in Task 26
  - Transport: HTTP (MQTT needs a separate broker)
  - Docs: `docs/iot-device.md` (how to run, event format, security limits). Added `DEVICE_TOKEN` to `.env.example`
  - Tests: `deviceAuth.middleware.test.js`, `device.service.test.js`, `device.endpoint.test.js`, `iot-simulator.test.js` (includes the simulator running against the real app over HTTP). Checked that the tests fail when the token check is removed
  - Known limits (until Task 26): one shared token, so `deviceId` is a label and one device cannot be revoked; no TLS; occupancy is lost on restart

- [x] 25. Real-time dashboard updates
  - Push check-in and occupancy events to the staff dashboard live (WebSocket or polling)
  - Show checked-in patients and waiting-room count on the dashboard
  - _Requirements: IoT feature — real-time updates_
  - Approach: polling (answer given in the class discussion). The dashboard asks `GET /api/dashboard/live` every 5 seconds (`VITE_LIVE_POLL_MS` to change)
  - Backend: `dashboardService.getLive()` returns today's checked-in patients still waiting (name, provider, times) and the latest waiting-room count from the IoT device, marked `stale` after `OCCUPANCY_STALE_SECONDS` (default 120). Same staff login and roles as the other dashboard routes; `Cache-Control: no-store`; only the fields the dashboard shows
  - Rate limits: the live endpoint has its own limit (`LIVE_RATE_LIMIT_MAX`, default 1200 per 15 min) and is excluded from the shared limit of 300, so several dashboards on one clinic network cannot lock each other out
  - Frontend: "Live status" section on the Dashboard (`pages/Dashboard.jsx`, `hooks/useLiveStatus.js`). The next poll starts only after the previous one finishes; polling pauses while the tab is hidden; it slows down on a 429 and stops on 401/403; the summary cards and today's list refresh when someone checks in; banners for interrupted updates and for being signed out
  - Tests: `dashboard.live.test.js` (unit), `dashboard.live.endpoint.test.js`, `dashboard.live.ratelimit.test.js` (integration). Checked that the rate-limit test fails when the exclusion is removed. The page was also run in a real browser (headless Chrome) against a mock API for the live, signed-out (401), and error (500) cases
  - Known limits: polling means up to about 5 seconds of delay; the waiting-room count is in memory and resets on a server restart (so the dashboard shows "No device has reported yet" until the device reports again); with several devices the newest reading is shown (assumes one waiting room); the staff UI has no login page yet (see `docs/iot-device.md`), so a token must be set by hand to view it
  - Not done: a real run of backend + simulator + browser together, because it needs the database

- [x] 26. IoT security
  - Authenticate device requests with a device token / API key
  - Enforce TLS for device communication in production config
  - Write tests for device auth (valid/invalid/missing token)
  - _Requirements: Security design applied to IoT_
  - Per-device tokens: new `Device` table (migration `20261210120000_add_devices`). An admin registers a device with `POST /api/devices` and gets a random 256-bit token once; only its SHA-256 hash is stored. `GET /api/devices` lists devices (no tokens), `PATCH /api/devices/:id/revoke` revokes one. All admin-only. The shared `DEVICE_TOKEN` placeholder is removed
  - `middleware/deviceAuth.js` looks the token up by hash; missing, unknown and revoked tokens get the same 401 before validation or any patient data. The event is recorded under the token's device, and a body `deviceId` that does not match gets 403
  - TLS: `middleware/requireTls.js` rejects plain HTTP device requests with 403 when `NODE_ENV=production` or `REQUIRE_TLS=true`. `TRUST_PROXY` lets it work behind a hosting load balancer (`X-Forwarded-Proto`); without it the header is ignored, so it cannot be spoofed
  - Admin-only registration (commitment from the Task 25 thread): `POST /api/auth/register` now needs an admin token. `scripts/seed.js` creates the first admin from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, skips it if an admin exists, and stops if they are missing. Also fixed the seed not finding `@prisma/client` when run from `scripts/`
  - Tests: `deviceAuth.middleware.test.js`, `devices.service.test.js`, `requireTls.middleware.test.js`, `seed.admin.test.js` (unit); `device.endpoint.test.js`, `devices.admin.endpoint.test.js`, `device.tls.proxy.test.js` (integration); simulator and live dashboard tests updated. 325 tests pass. Removing each check (token, revocation, TLS, device id match, admin-only register) makes tests fail
  - Known limits: tokens do not expire on their own (they last until revoked); the browser kiosk is still not device-authenticated (a web page cannot hold a secret); the TLS certificate comes from the host at deployment (Tasks 28-29); the migration was generated from the schema and not yet applied to a database

- [x] 27. IoT integration tests and demo
  - End-to-end test: device sends check-in -> appointment updates -> dashboard reflects it
  - Document the IoT feature and demo steps
  - _Requirements: IoT feature verification_

---

# Phase 4: Capstone — Deploy & Present (SWE-590)

Deploy the system live, harden for production, add a differentiating smart feature, and prepare the final presentation.

- [x] 28. Deployment setup
  - Choose host (managed container platform + managed PostgreSQL)
  - Create production environment config and secrets management
  - Document production `DATABASE_URL` with `sslmode=require`
  - _Requirements: Deployment_

- [ ] 29. Deploy backend and database
  - Deploy the backend container and provision managed PostgreSQL
  - Run migrations and seed against production
  - Verify HTTPS and health endpoint
  - Move `prisma` to `dependencies` so the Docker image uses the pinned version (see docs/deployment.md)
  - _Requirements: Deployment_

- [ ] 30. Deploy frontend
  - Build and deploy the frontend (Nginx) wired to the production API
  - Verify login and core flows against the live backend
  - Needs the staff login page (`Login.jsx` is still a placeholder); build it before this task
  - _Requirements: Deployment_

- [ ] 31. Production hardening
  - Add health checks, monitoring, and error tracking
  - Run production smoke tests
  - Confirm rate limiting, CORS, and SSL are active in production
  - Refuse to start in production without a real `JWT_SECRET` (auth.js falls back to a dev value)
  - _Requirements: Pre-production security phase (design.md)_

- [ ] 32. Smart feature (capstone differentiator)
  - Implement predictive no-show detection OR smart triage (per design.md future enhancements)
  - Add the required schema fields, service logic, and dashboard surfacing
  - Write tests for the new feature
  - _Requirements: Future Enhancements (design.md)_

- [ ] 33. Full end-to-end testing
  - Test complete user journeys against the live environment: login -> schedule -> check-in -> reminder -> dashboard
  - Fix any issues found
  - _Requirements: All_

- [ ] 34. Capstone documentation
  - Final report: architecture, security summary, IoT feature, deployment
  - Demo script and/or recorded walkthrough
  - _Requirements: All_

- [ ] 35. Capstone presentation and final submission
  - Live demo of the deployed system
  - Final submission
  - _Requirements: All_

---

## Notes

- Tasks 1–15 are the SWE-540 MVP build. All modules, the frontend, and deployment planning are complete; the remaining unchecked items are the outstanding property/unit test tasks (6.3, 7.2, 8.2, 8.3, 9.2, 11.1).
- Tasks 16–35 extend the same project across SWE-550 (security), SWE-570 (IoT), and SWE-590 (capstone). One task is implemented per course week — see `docs/roadmap.md`.
- Property-based tests use fast-check; unit/integration tests use Jest + Supertest.
- The three open decisions (IoT feature, capstone smart feature, deployment target) are tracked in `docs/roadmap.md` and can be confirmed closer to their weeks.
