# Simulated IoT Check-In Device (Tasks 24, 26 and 27)

A Node script that pretends to be a waiting-room device, for example a QR/badge
scanner with a people counter. It sends events to the backend over HTTP.

Needs Node 18 or newer. There is nothing to install.

> **Security (Task 26):** each device has its own token, issued by an admin and stored
> only as a hash. A device can be revoked without affecting the others, and in production
> device requests must use HTTPS. See [Security notes](#security-notes).

## How the pieces fit

```
simulator  --HTTP POST /api/device/events + X-Device-Token-->  backend
                                                                 |
                                       token check (401 if wrong, before anything else)
                                                                 |
                                       validate event  ->  check-in rules / occupancy
```

## Setup

1. Start the backend (`npm run dev` in `backend`).

2. Register the device as an admin. This returns the device's token **once**; it is
   not stored in plain text, so copy it now. PowerShell, with `$h` holding an admin
   `Authorization` header:
   ```
   $dev = (Invoke-RestMethod -Method Post http://localhost:3000/api/devices -Headers $h -ContentType application/json -Body '{"deviceId":"sim-device-1"}').data
   ```

3. In the terminal where you run the simulator, set that token. The simulator's
   `DEVICE_ID` must be the id the token was issued for (default `sim-device-1`).

   PowerShell:
   ```
   $env:DEVICE_TOKEN = $dev.token
   ```
   bash:
   ```
   export DEVICE_TOKEN=<the token>
   ```

To list devices: `GET /api/devices`. To revoke one: `PATCH /api/devices/<id>/revoke`.
Both are admin-only, and neither returns tokens.

Optional settings for the simulator:

| Variable | Default | Meaning |
|----------|---------|---------|
| `DEVICE_ID` | `sim-device-1` | Name this device reports |
| `DEVICE_API_URL` | `http://localhost:3000/api/device/events` | Where to send events (use port 3001 with docker compose) |

## Running the simulator

Run these from the project root.

**Send one occupancy event** (people in the waiting room):
```
node scripts/iot-device-simulator.js occupancy 4
```

**Scan one confirmation code** (checks the patient in):
```
node scripts/iot-device-simulator.js checkin K7QM4XWD
```

**Run a short session**: scans each code in turn and reports the waiting-room
count after every tick. The count starts at `--start-count` and goes up by one
for every successful check-in.
```
node scripts/iot-device-simulator.js run --codes K7QM4XWD,ABCD2345 --interval 5 --ticks 6 --start-count 0
```

| Option | Default | Meaning |
|--------|---------|---------|
| `--codes` | none | Comma-separated confirmation codes to scan, one per tick |
| `--interval` | 10 | Seconds between ticks |
| `--ticks` | 6 | How many ticks to run |
| `--start-count` | 0 | People already in the waiting room |

Example output:
```
[sim-device-1] starting: 3 tick(s), every 5s, 2 code(s) to scan
[sim-device-1] checkin K7****** -> 200 OK (checked_in)
[sim-device-1] occupancy 1 -> 200 OK
[sim-device-1] checkin AB****** -> 404 Appointment not found
[sim-device-1] occupancy 1 -> 200 OK
[sim-device-1] occupancy 1 -> 200 OK
[sim-device-1] done, 1 failed event(s)
```

The exit code is `0` when every event was accepted, `1` when any event was
rejected or the backend could not be reached, and `2` for a usage or setup
problem (for example `DEVICE_TOKEN` not set).

To get a real confirmation code, create an appointment in the app. The code is on
the appointment and in its reminder message.

## Event format

`POST /api/device/events` with the header `X-Device-Token`.

Check-in:
```json
{ "deviceId": "sim-device-1", "type": "checkin", "confirmationCode": "K7QM4XWD" }
```
Response (no patient details are returned):
```json
{ "data": { "type": "checkin", "appointment_id": 7, "status": "checked_in", "checked_in_at": "..." } }
```

Occupancy:
```json
{ "deviceId": "sim-device-1", "type": "occupancy", "count": 4 }
```
Response: `{ "data": { "type": "occupancy", "accepted": true } }`

Rules: `deviceId` is 1 to 64 letters, digits, `-` or `_`. `count` is a whole number from
0 to 1000. A `timestamp` (ISO date) is optional. Any other field is rejected.

| Status | Meaning |
|--------|---------|
| 200 | Event accepted |
| 400 | Event is malformed |
| 401 | Missing, unknown, or revoked device token |
| 403 | `deviceId` does not match the token's device, or plain HTTP when TLS is required |
| 404 | Check-in: no appointment has that code |
| 409 | Check-in: appointment is cancelled, completed, no-show, or already checked in |

## Security notes

Device authentication (Task 26, replaces the Task 24 shared placeholder):
- **One token per device.** An admin registers a device with `POST /api/devices` and
  gets a random 256-bit token back once. Only its SHA-256 hash is stored, so a copy of
  the database does not give anyone a working token. A fast hash is enough because the
  token is random, not a guessable password.
- **Verified identity.** The backend records each event under the device the token
  belongs to. If the body's `deviceId` does not match, the event is rejected (`403`), so
  one device's token cannot post readings as another device.
- **Revocation.** `PATCH /api/devices/<id>/revoke` stops that device's token at once;
  other devices keep working. Revoked, unknown and missing tokens all get the same `401`.
- **Order of checks.** TLS check, then token check, then validation. A bad token gets
  `401` before the body is validated or any patient data is touched.
- Tokens are never logged or returned after registration, and the simulator never
  prints its token. `GET /api/devices` shows `last_seen_at` for each device.

TLS:
- With `NODE_ENV=production` (or `REQUIRE_TLS=true`), device requests over plain HTTP
  get `403`, before the token is checked. `REQUIRE_TLS=false` turns this off.
- Hosting platforms end TLS at their load balancer. Set `TRUST_PROXY=1` there so the
  app reads `X-Forwarded-Proto`. Without `TRUST_PROXY`, that header is ignored, so it
  cannot be spoofed to bypass the check.
- The certificate itself comes from the host (Tasks 28-29); the app does not serve TLS.
- The simulator still warns when it is pointed at a non-local `http://` URL.

Still not covered:
- Tokens do not expire on their own; they last until revoked. Rotation is done by
  registering a new device id and revoking the old one.
- The patient kiosk page in the browser (`/api/kiosk/*`) cannot hold a secret, because
  anything in a web page is visible, so it still relies on the confirmation code, date
  of birth, and a rate limit.

## Seeing it on the staff dashboard (Task 25)

The Dashboard page has a "Live status" section. It polls `GET /api/dashboard/live`
every 5 seconds and shows:
- **Checked in and waiting**: patients who checked in today and whose appointment is
  still `checked_in` (they leave the list when the visit is completed, cancelled, or
  marked no-show), with provider and times.
- **Waiting room (sensor count)**: the latest occupancy the device reported. If the
  device has not reported for 2 minutes (`OCCUPANCY_STALE_SECONDS`), it shows
  "Sensor offline" with the last reading instead of presenting an old number as live.

To see it update:
1. Start the backend and the frontend (`npm run dev` in each) with the database running.
2. Run a session: `node scripts/iot-device-simulator.js run --codes <CODE1>,<CODE2> --interval 5 --ticks 6`
3. Watch the dashboard. Within about 5 seconds of each scan, the patient appears and
   the counts change, and the summary cards refresh.

**Signing in to the staff UI:** the frontend does not have a login page yet (`Login.jsx`
is a placeholder), so the dashboard has no token and will show "not signed in". For a
demo, sign in through the API and store the token in the browser:
1. `POST /api/auth/login` with an email and password to get a `token`. The first admin
   comes from the seed script (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`), because
   `POST /api/auth/register` is admin-only.
2. In the browser console on the app page, run `localStorage.setItem('clinic_token', '<token>')`, then reload.

## End-to-end test (Task 27)

`backend/tests/integration/iot.e2e.test.js` runs the whole IoT flow through the real
app over HTTP:

1. An admin registers a device with `POST /api/devices` and gets its token.
2. The real simulator script scans a confirmation code and reports a headcount.
3. `GET /api/appointments/:id` shows the appointment as `checked_in`.
4. `GET /api/dashboard/live` lists the patient (name and provider only, no phone,
   email or date of birth) and the waiting-room count.

It also checks the failure paths:

| Case | Expected |
|------|----------|
| Revoked device scans a code | `401`, appointment stays `scheduled`, dashboard unchanged |
| Another device is revoked | the remaining device still checks patients in |
| No token, or an unknown token | `401`, the appointment is never looked up |
| Same code scanned twice | second scan gets `409`, check-in time unchanged |
| Device reports under another device's id | `403`, nothing checked in |
| Visit marked completed | patient leaves the live list |

The database is replaced by small in-memory tables, so the test runs without
PostgreSQL. Breaking the check-in (leaving the status as `scheduled`) makes 4 of the
7 tests fail.

Run it from `backend`:
```
npx jest tests/integration/iot.e2e.test.js
```

## Demo steps (local)

Run these in PowerShell, each command on its own line.

1. Start PostgreSQL, then in `backend`:
   ```
   npx prisma migrate dev
   ```
   ```
   npm run prisma:seed
   ```
   The seed needs `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `backend/.env`.
2. Start the backend (`npm run dev` in `backend`) and the frontend (`npm run dev` in
   `frontend`).
3. Sign in as the admin and keep the header:
   ```
   $login = @{ email = $env:SEED_ADMIN_EMAIL; password = $env:SEED_ADMIN_PASSWORD } | ConvertTo-Json
   ```
   ```
   $token = (Invoke-RestMethod -Method Post http://localhost:3000/api/auth/login -ContentType application/json -Body $login).data.token
   ```
   ```
   $h = @{ Authorization = "Bearer $token" }
   ```
4. Register the device and give its token to the simulator (see [Setup](#setup)).
5. Open the staff dashboard and sign in (see "Signing in to the staff UI" above).
6. Create an appointment for today in the app and copy its confirmation code.
7. Scan it:
   ```
   node scripts/iot-device-simulator.js checkin <CODE>
   ```
   Within about 5 seconds the patient appears under "Checked in and waiting".
8. Report a headcount: `node scripts/iot-device-simulator.js occupancy 3`.
9. Revoke the device (`PATCH /api/devices/<id>/revoke`) and scan another code. The
   simulator prints `401` and the dashboard does not change.

## Known limits

- The waiting-room count is held in memory (the latest value for each device). It is
  lost when the server restarts, so the dashboard shows "No device has reported yet"
  until the device reports again. If several devices report, the newest reading is
  shown, which assumes one waiting room.
- The dashboard uses polling, so a change can take up to about 5 seconds to appear.
- HTTP only. MQTT was not used because it needs a separate message broker.
