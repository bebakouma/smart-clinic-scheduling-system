const request = require('supertest');
const app = require('../../src/app');
const deviceService = require('../../src/services/device.service');
const { generateToken } = require('../../src/middleware/auth');
const simulator = require('../../../scripts/iot-device-simulator');

/**
 * End-to-end IoT flow (Task 27):
 *   admin registers a device -> the device (the real simulator, over HTTP)
 *   sends a check-in -> the appointment updates -> the live dashboard shows it.
 *
 * Every step goes through the real Express app: routes, TLS check, device
 * authentication, validation, services and repositories. Only the database is
 * replaced, by the small in-memory tables below, so the test needs no
 * PostgreSQL. A real-database run is covered by the manual demo in
 * docs/iot-device.md.
 */

jest.mock('../../src/config/database', () => ({
  prisma: {
    device: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    appointment: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() }
  }
}));
const { prisma } = require('../../src/config/database');

const bearer = (role) => `Bearer ${generateToken({ id: 1, role, name: 'Test' })}`;

let db;

// In-memory Device, Appointment and Patient tables that answer the Prisma
// calls made on this path.
function fakeDatabase() {
  const today = new Date();
  today.setHours(today.getHours() + 1, 0, 0, 0);
  db = {
    devices: [],
    patients: [
      {
        id: 1,
        first_name: 'Maria',
        last_name: 'Lopez',
        phone: '555-0101',
        email: 'maria@example.com',
        date_of_birth: new Date('1985-04-12')
      }
    ],
    appointments: [
      {
        id: 10,
        patient_id: 1,
        provider_name: 'Dr. Smith',
        appointment_type: 'checkup',
        appointment_datetime: today,
        status: 'scheduled',
        checked_in: false,
        checked_in_at: null,
        confirmation_code: 'K7QM4XWD'
      }
    ]
  };

  const pickDevice = (d) =>
    d && { id: d.id, device_id: d.device_id, created_at: d.created_at, last_seen_at: d.last_seen_at, revoked_at: d.revoked_at };
  const withPatient = (a) => a && { ...a, patient: db.patients.find((p) => p.id === a.patient_id) || null };

  prisma.device.findUnique.mockImplementation(async ({ where, select }) => {
    const key = Object.keys(where)[0];
    const found = db.devices.find((d) => d[key] === where[key]) || null;
    return select ? pickDevice(found) : found;
  });
  prisma.device.findMany.mockImplementation(async () => db.devices.map(pickDevice));
  prisma.device.create.mockImplementation(async ({ data }) => {
    const created = { id: db.devices.length + 1, created_at: new Date(), last_seen_at: null, revoked_at: null, ...data };
    db.devices.push(created);
    return pickDevice(created);
  });
  prisma.device.update.mockImplementation(async ({ where, data }) => {
    const d = db.devices.find((x) => x.id === where.id);
    Object.assign(d, data);
    return pickDevice(d);
  });

  prisma.appointment.findUnique.mockImplementation(async ({ where }) => {
    const key = Object.keys(where)[0];
    return withPatient(db.appointments.find((a) => a[key] === where[key]) || null);
  });
  prisma.appointment.update.mockImplementation(async ({ where, data }) => {
    const a = db.appointments.find((x) => x.id === where.id);
    Object.assign(a, data);
    return withPatient(a);
  });
  // Answers the live dashboard query: status checked_in, checked in today.
  prisma.appointment.findMany.mockImplementation(async ({ where }) =>
    db.appointments
      .filter((a) => a.status === where.status)
      .filter((a) => !where.checked_in_at || (a.checked_in_at && a.checked_in_at >= where.checked_in_at.gte))
      .map(withPatient)
  );
}

describe('IoT end-to-end: device check-in -> appointment -> dashboard (Task 27)', () => {
  let server;
  let eventsUrl;
  let errorSpy;

  beforeAll((done) => {
    server = app.listen(0, '127.0.0.1', () => {
      eventsUrl = `http://127.0.0.1:${server.address().port}/api/device/events`;
      done();
    });
  });
  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    deviceService._reset();
    fakeDatabase();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => errorSpy.mockRestore());

  // Admin registers a device and receives its one-time token.
  async function registerDevice(deviceId) {
    const res = await request(app)
      .post('/api/devices')
      .set('Authorization', bearer('admin'))
      .send({ deviceId });
    expect(res.status).toBe(201);
    return res.body.data;
  }

  // Runs the real simulator script against the running backend.
  async function runDevice(argv, { token, deviceId }) {
    const lines = [];
    const code = await simulator.main({
      argv,
      env: { DEVICE_TOKEN: token, DEVICE_ID: deviceId, DEVICE_API_URL: eventsUrl },
      log: (line) => lines.push(line),
      sleep: async () => {}
    });
    return { code, output: lines.join('\n') };
  }

  const getLive = () => request(app).get('/api/dashboard/live').set('Authorization', bearer('staff'));
  const getAppointment = () => request(app).get('/api/appointments/10').set('Authorization', bearer('staff'));

  it('should show a device check-in on the appointment and on the live dashboard', async () => {
    const device = await registerDevice('lobby-1');

    // Before the scan: nobody is checked in and no sensor has reported.
    const before = await getLive();
    expect(before.status).toBe(200);
    expect(before.body.data.checked_in_count).toBe(0);
    expect(before.body.data.waiting_room).toBeNull();

    // The device scans the confirmation code, then reports the headcount.
    const scan = await runDevice(['checkin', 'K7QM4XWD'], { token: device.token, deviceId: 'lobby-1' });
    expect(scan.code).toBe(0);
    expect(scan.output).toContain('-> 200 OK (checked_in)');
    const count = await runDevice(['occupancy', '3'], { token: device.token, deviceId: 'lobby-1' });
    expect(count.code).toBe(0);

    // The appointment is now checked in.
    const appt = await getAppointment();
    expect(appt.status).toBe(200);
    expect(appt.body.data).toMatchObject({ id: 10, status: 'checked_in', checked_in: true });
    expect(appt.body.data.checked_in_at).toBeTruthy();

    // The dashboard lists the patient and the waiting-room count.
    const after = await getLive();
    expect(after.body.data.checked_in_count).toBe(1);
    expect(after.body.data.checked_in[0]).toMatchObject({
      appointment_id: 10,
      first_name: 'Maria',
      last_name: 'Lopez',
      provider_name: 'Dr. Smith'
    });
    expect(after.body.data.waiting_room).toMatchObject({ count: 3, device_id: 'lobby-1', stale: false });

    // The dashboard does not expose contact details or date of birth.
    const body = JSON.stringify(after.body);
    expect(body).not.toContain('555-0101');
    expect(body).not.toContain('maria@example.com');
    expect(body).not.toContain('1985-04-12');

    // The admin device list shows the device was heard from, without its token.
    const list = await request(app).get('/api/devices').set('Authorization', bearer('admin'));
    expect(list.body.data[0].last_seen_at).toBeTruthy();
    expect(JSON.stringify(list.body)).not.toContain(device.token);
  });

  it('should reject a scan from a revoked device and leave the appointment and dashboard unchanged', async () => {
    const device = await registerDevice('lobby-1');
    const revoke = await request(app)
      .patch(`/api/devices/${device.id}/revoke`)
      .set('Authorization', bearer('admin'));
    expect(revoke.status).toBe(200);

    const scan = await runDevice(['checkin', 'K7QM4XWD'], { token: device.token, deviceId: 'lobby-1' });
    expect(scan.code).toBe(1);
    expect(scan.output).toContain('401');

    expect((await getAppointment()).body.data.status).toBe('scheduled');
    expect((await getLive()).body.data.checked_in_count).toBe(0);
  });

  it('should keep a second device working after another device is revoked', async () => {
    const lost = await registerDevice('lobby-1');
    const spare = await registerDevice('lobby-2');
    await request(app).patch(`/api/devices/${lost.id}/revoke`).set('Authorization', bearer('admin'));

    const scan = await runDevice(['checkin', 'K7QM4XWD'], { token: spare.token, deviceId: 'lobby-2' });
    expect(scan.code).toBe(0);
    expect((await getLive()).body.data.checked_in_count).toBe(1);
  });

  it('should reject an event with no token or an unknown token before touching the appointment', async () => {
    await registerDevice('lobby-1');
    const event = { deviceId: 'lobby-1', type: 'checkin', confirmationCode: 'K7QM4XWD', timestamp: new Date().toISOString() };

    const missing = await request(app).post('/api/device/events').send(event);
    expect(missing.status).toBe(401);
    const unknown = await request(app).post('/api/device/events').set('X-Device-Token', 'f'.repeat(64)).send(event);
    expect(unknown.status).toBe(401);

    expect(prisma.appointment.findUnique).not.toHaveBeenCalled();
    expect((await getLive()).body.data.checked_in_count).toBe(0);
  });

  it('should not check a patient in twice when the same code is scanned again', async () => {
    const device = await registerDevice('lobby-1');
    const first = await runDevice(['checkin', 'K7QM4XWD'], { token: device.token, deviceId: 'lobby-1' });
    expect(first.code).toBe(0);
    const firstTime = db.appointments[0].checked_in_at;

    const second = await runDevice(['checkin', 'K7QM4XWD'], { token: device.token, deviceId: 'lobby-1' });
    expect(second.code).toBe(1);
    expect(second.output).toContain('409');
    expect(db.appointments[0].checked_in_at).toBe(firstTime);
    expect((await getLive()).body.data.checked_in_count).toBe(1);
  });

  it('should reject a device that reports under another device id', async () => {
    const a = await registerDevice('lobby-1');
    await registerDevice('lobby-2');
    const res = await runDevice(['checkin', 'K7QM4XWD'], { token: a.token, deviceId: 'lobby-2' });
    expect(res.code).toBe(1);
    expect(res.output).toContain('403');
    expect((await getLive()).body.data.checked_in_count).toBe(0);
  });

  it('should drop a checked-in patient from the dashboard once the visit is completed', async () => {
    const device = await registerDevice('lobby-1');
    await runDevice(['checkin', 'K7QM4XWD'], { token: device.token, deviceId: 'lobby-1' });
    expect((await getLive()).body.data.checked_in_count).toBe(1);

    const done = await request(app)
      .patch('/api/appointments/10/status')
      .set('Authorization', bearer('provider'))
      .send({ status: 'completed' });
    expect(done.status).toBe(200);
    expect((await getLive()).body.data.checked_in_count).toBe(0);
  });
});
