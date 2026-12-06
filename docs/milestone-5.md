# Capstone Milestone 5: Project Implementation and Testing

Project: Smart Clinic Scheduling System
Repository: https://github.com/bebakouma/smart-clinic-scheduling-system.git
Date: December 2026

> Draft built from the repository. Check it against the Milestone 5 section of the Capstone Project Handbook and the rubric before submitting. Replace the screenshot placeholders.

## 1. Planning and Status

### Project summary
The Smart Clinic Scheduling System helps a clinic manage patients and appointments. Staff can book, reschedule and cancel appointments, manage a waitlist, collect intake information, send appointment reminders, and view a live dashboard. Patients can check in at a kiosk or with a simulated IoT device.

Stack: React (Vite) frontend, Node.js and Express backend, PostgreSQL with Prisma, JWT authentication with role-based access control (RBAC), Jest and fast-check for tests.

### Status by phase

| Area | Tasks | Status |
|---|---|---|
| Core backend (patients, appointments, intake, dashboard, serialization) | 1-5, 8-11, 14 | Done |
| Authentication, RBAC, security hardening, security tests | 16-19 | Done |
| Notifications and scheduled reminder job | 20-21 | Done |
| Check-in endpoint, kiosk UI | 22-23 | Done |
| Simulated IoT device, live dashboard | 24-25 | Done |
| IoT security, IoT integration tests and demo | 26-27 | In progress / next |
| Deployment, production hardening, smart feature, E2E, documentation, presentation | 28-35 | Planned |

Note: the checkboxes for Tasks 6, 7, 13 and 15 in `docs/tasks.md` are still unchecked. Waitlist and reminder code and tests exist (`waitlist.service.test.js`, `reminders.service.test.js`, property tests). Update those checkboxes after verifying them.

### Known limits and open items
- The Prisma migration for the User model and the Task 22 check-in fields has not been run. `backend/prisma/migrations` is empty.
- `npm audit` reports 9 transitive vulnerabilities (1 critical, 5 high, 3 moderate). `npm audit fix` is planned before production (Task 31). See `docs/security-audit.md`.
- The staff UI has no login page yet (`Login.jsx` is a placeholder). A login page and admin-only registration are committed for Tasks 26-27.
- The IoT device uses one shared placeholder token. Unique per-device credentials, revocation and TLS are planned for Task 26.
- A run of backend, simulator and browser together has not been done, because it needs the database.
- Notifications use the console provider by default. SendGrid and Twilio need accounts at deployment time (Tasks 28-29).

## 2. Code

### Structure
```
backend/src
  routes/        HTTP routes, one file per feature
  controllers/   request and response handling
  services/      business rules (appointments, reminders, check-in, dashboard, device, notifications)
  repositories/  database access through Prisma
  middleware/    auth, deviceAuth, validate, errorHandler, responseEnvelope
  validators/    input validation
frontend/src     pages (Dashboard, Kiosk, ...), hooks (useLiveStatus), services (api)
scripts/         iot-device-simulator.js, seed.js
```

### Implemented in this phase (Tasks 16-25)
- **Authentication and RBAC:** JWT login, role checks on every route (admin, staff).
- **Hardening:** rate limiting, CORS, 100 kb body limit, error handler that does not leak PII.
- **Notifications:** provider abstraction with console, SendGrid and Twilio providers. Results are recorded in `ReminderLog`.
- **Reminder job:** node-cron job, default every 15 minutes, with an overlap guard and an enable/disable setting.
- **Check-in:** `POST /api/checkin` for staff. Kiosk endpoints `POST /api/kiosk/lookup` and `/api/kiosk/checkin` use an 8-character confirmation code plus date of birth.
- **IoT simulation:** `scripts/iot-device-simulator.js` and `POST /api/device/events`, protected by a device token.
- **Live dashboard:** `GET /api/dashboard/live` and a polling hook in the frontend (5 seconds, pauses when the tab is hidden).

## 3. Testing

### How to run
```
cd backend
npx jest --runInBand --forceExit                 # all tests
npx jest --runInBand --forceExit --coverage      # with coverage
npx jest --runInBand --forceExit tests/unit
npx jest --runInBand --forceExit tests/integration
npx jest --runInBand --forceExit tests/properties
cd ../frontend; npm run build                    # frontend build check
```

### Results (run on main, commit after `e40a1d1`)
- Test suites: 33 passed, 33 total.
- Tests: 268 passed, 268 total.
- Files: 15 unit, 11 integration, 7 property-based.
- Coverage: statements 70.36%, branches 65.33%, functions 59.18%, lines 72.17%.
- Fixed this week: 4 unit tests in `appointments.service.test.js` failed because they used hard-coded 2026-07 and 2026-08 dates that are now in the past. They now use dates relative to the current time.

[Insert screenshot of the Jest summary here]

### Test approach
- **Unit tests** mock the repositories and check business rules.
- **Integration tests** call the Express app with supertest and check status codes, auth and responses.
- **Property-based tests** (fast-check) check invariants such as serialization round trips and conflict rules.
- **Security tests** check JWT handling, PII in errors and responses, and input validation.
- For the device token check, the tests were also run with the check removed to confirm they fail.

## 4. Traceability

| Requirement / task | Implementation | Tests |
|---|---|---|
| Patients (Task 3) | `patients.service.js`, `patients.repository.js`, `patients.routes.js` | `patients.service.test.js`, `patients.property.test.js` |
| Appointments, reschedule, conflicts (Task 4) | `appointments.service.js`, `appointments.repository.js` | `appointments.service.test.js`, `conflict-filter.test.js`, `appointments.property.test.js` |
| Waitlist (Task 6) | `waitlist.service.js`, `waitlist.repository.js` | `waitlist.service.test.js`, `waitlist.property.test.js` |
| Reminders (Task 7) | `reminders.service.js`, `reminders.repository.js` | `reminders.service.test.js`, `reminders.property.test.js` |
| Intake (Task 8) | `intake.service.js`, `intake.repository.js` | `intake.service.test.js`, `intake.property.test.js` |
| Dashboard (Task 9) | `dashboard.service.js` | `dashboard.property.test.js` |
| Serialization (Task 11) | repositories and services | `serialization.property.test.js` |
| Authentication (Task 16) | `auth.service.js`, `auth.controller.js`, `auth.routes.js` | `auth.service.test.js`, `auth.middleware.test.js` |
| RBAC on all routes (Task 17) | `middleware/auth.js`, route files | `auth.rbac.test.js` |
| Security hardening (Task 18) | `app.js`, `errorHandler.js` | `security.hardening.test.js` |
| Security tests (Task 19) | n/a (test task) | `security.jwt.test.js`, `security.pii.test.js`, `security.input-validation.test.js` |
| Notifications (Task 20) | `services/notifications/*` | `notification.service.test.js` |
| Scheduled reminders (Task 21) | `reminders.scheduler.js`, `server.js` | `reminders.scheduler.test.js` |
| Staff check-in (Task 22) | `appointments.service.checkIn`, `checkin.routes.js` | `checkin.service.test.js`, `checkin.endpoint.test.js` |
| Kiosk check-in (Task 23) | `kiosk.routes.js`, `confirmationCode.js`, `Kiosk.jsx` | `kiosk.service.test.js`, `kiosk.endpoint.test.js` |
| Simulated IoT device (Task 24) | `iot-device-simulator.js`, `device.service.js`, `deviceAuth.js` | `device.service.test.js`, `deviceAuth.middleware.test.js`, `device.endpoint.test.js`, `iot-simulator.test.js` |
| Live dashboard (Task 25) | `dashboard.service.js`, `useLiveStatus.js`, `Dashboard.jsx` | `dashboard.live.test.js`, `dashboard.live.endpoint.test.js`, `dashboard.live.ratelimit.test.js` |
| IoT security (Task 26) | Planned | Planned |
| IoT integration tests and demo (Task 27) | Planned | Planned |

## 5. Next steps
1. Task 26: per-device tokens with revocation, TLS enforcement in production, admin-only registration.
2. Task 27: end-to-end IoT test (device check-in, appointment update, dashboard) and the staff login page.
3. Tasks 28-31: run the Prisma migration, deploy backend, database and frontend, run `npm audit fix`.
4. Tasks 32-35: smart feature, full end-to-end testing, final documentation and presentation.
