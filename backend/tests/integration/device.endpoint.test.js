const request = require('supertest');
const app = require('../../src/app');
const deviceService = require('../../src/services/device.service');
const { hashToken } = require('../../src/services/devices.service');
const { generateToken } = require('../../src/middleware/auth');

jest.mock('../../src/config/database', () => ({
  prisma: {
    appointment: {
      findUnique: jest.fn(),
      update: jest.fn()
    },
    device: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn()
    }
  }
}));

const { prisma } = require('../../src/config/database');

// Two registered devices with their own tokens; door-3 has been revoked.
const TOKEN = 'd'.repeat(64);        // door-1
const OTHER_TOKEN = 'e'.repeat(64);  // door-2
const REVOKED_TOKEN = 'f'.repeat(64); // door-3
let devices;

function resetDeviceTable() {
  devices = [
    { id: 1, device_id: 'door-1', token_hash: hashToken(TOKEN), revoked_at: null },
    { id: 2, device_id: 'door-2', token_hash: hashToken(OTHER_TOKEN), revoked_at: null },
    { id: 3, device_id: 'door-3', token_hash: hashToken(REVOKED_TOKEN), revoked_at: new Date() }
  ];
}

// A small in-memory stand-in for the Device table, enough for these routes.
function fakeDeviceTable() {
  const pick = (d) => d && { id: d.id, device_id: d.device_id, revoked_at: d.revoked_at };
  prisma.device.findUnique.mockImplementation(async ({ where, select }) => {
    const key = Object.keys(where)[0];
    const found = devices.find((d) => d[key] === where[key]) || null;
    return select ? pick(found) : found;
  });
  prisma.device.findMany.mockImplementation(async () => devices.map(pick));
  prisma.device.create.mockImplementation(async ({ data }) => {
    const created = { id: devices.length + 1, revoked_at: null, ...data };
    devices.push(created);
    return pick(created);
  });
  prisma.device.update.mockImplementation(async ({ where, data }) => {
    const d = devices.find((x) => x.id === where.id);
    Object.assign(d, data);
    return pick(d);
  });
}

const scheduled = {
  id: 1,
  status: 'scheduled',
  checked_in: false,
  confirmation_code: 'K7QM4XWD',
  patient: { first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com' }
};

const checkinEvent = { deviceId: 'door-1', type: 'checkin', confirmationCode: 'K7QM4XWD' };
const occupancyEvent = { deviceId: 'door-1', type: 'occupancy', count: 4 };

const post = (body, token = TOKEN) => {
  const req = request(app).post('/api/device/events');
  if (token !== null) req.set('X-Device-Token', token);
  return req.send(body);
};

const adminJwt = () => generateToken({ id: 1, role: 'admin', name: 'Admin' });
const staffJwt = () => generateToken({ id: 2, role: 'staff', name: 'Staff' });

describe('POST /api/device/events (Tasks 24 and 26)', () => {
  let errorSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    deviceService._reset();
    resetDeviceTable();
    fakeDeviceTable();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    delete process.env.REQUIRE_TLS;
    errorSpy.mockRestore();
  });

  describe('per-device token', () => {
    it('should accept a registered device with its own token', async () => {
      const res = await post(occupancyEvent);

      expect(res.status).toBe(200);
    });

    it('should reject a request with no token (401) and not touch patient data', async () => {
      const res = await post(checkinEvent, null);

      expect(res.status).toBe(401);
      expect(prisma.appointment.findUnique).not.toHaveBeenCalled();
      expect(prisma.appointment.update).not.toHaveBeenCalled();
    });

    it('should reject an unknown token (401) and not touch patient data', async () => {
      const res = await post(checkinEvent, 'wrong-token');

      expect(res.status).toBe(401);
      expect(prisma.appointment.findUnique).not.toHaveBeenCalled();
      expect(prisma.appointment.update).not.toHaveBeenCalled();
    });

    it('should reject a revoked device (401)', async () => {
      const res = await post({ deviceId: 'door-3', type: 'occupancy', count: 1 }, REVOKED_TOKEN);

      expect(res.status).toBe(401);
      expect(deviceService.getOccupancy()).toHaveLength(0);
    });

    it('should not record occupancy from a request with a wrong token', async () => {
      await post(occupancyEvent, 'wrong-token');

      expect(deviceService.getOccupancy()).toHaveLength(0);
    });

    it('should reject with 401 (not 400) when the token is wrong AND the body is invalid', async () => {
      const res = await post({ nonsense: true }, 'wrong-token');

      expect(res.status).toBe(401);
    });

    it('should no longer accept the old shared DEVICE_TOKEN', async () => {
      process.env.DEVICE_TOKEN = 'old-shared-token';

      const res = await post(occupancyEvent, 'old-shared-token');
      delete process.env.DEVICE_TOKEN;

      expect(res.status).toBe(401);
    });

    it('should not let one device report as another (403)', async () => {
      // door-2's token, but the body claims to be door-1.
      const res = await post(occupancyEvent, OTHER_TOKEN);

      expect(res.status).toBe(403);
      expect(deviceService.getOccupancy()).toHaveLength(0);
    });

    it('should not accept a staff login token in place of a device token', async () => {
      const res = await request(app)
        .post('/api/device/events')
        .set('Authorization', `Bearer ${adminJwt()}`)
        .send(occupancyEvent);

      expect(res.status).toBe(401);
    });

    it('should update the device last seen time on success', async () => {
      await post(occupancyEvent);

      expect(devices[0].last_seen_at).toBeInstanceOf(Date);
    });

    it('should not echo the token in the response or the logs', async () => {
      const res = await post(checkinEvent, 'wrong-token-12345');

      const logged = errorSpy.mock.calls.map((a) => a.join(' ')).join('\n');
      expect(JSON.stringify(res.body)).not.toContain('wrong-token-12345');
      expect(JSON.stringify(res.body)).not.toContain(TOKEN);
      expect(logged).not.toContain('wrong-token-12345');
      expect(logged).not.toContain(TOKEN);
    });
  });

  describe('TLS enforcement', () => {
    it('should reject plain HTTP when TLS is required (403) before checking the token', async () => {
      process.env.REQUIRE_TLS = 'true';

      const res = await post(occupancyEvent);

      expect(res.status).toBe(403);
      expect(res.body.error.message).toContain('HTTPS');
      expect(prisma.device.findUnique).not.toHaveBeenCalled();
    });

    it('should not trust a spoofed X-Forwarded-Proto header when TRUST_PROXY is not set', async () => {
      process.env.REQUIRE_TLS = 'true';

      const res = await request(app)
        .post('/api/device/events')
        .set('X-Forwarded-Proto', 'https')
        .set('X-Device-Token', TOKEN)
        .send(occupancyEvent);

      expect(res.status).toBe(403);
    });

    it('should allow plain HTTP when TLS is not required (local development)', async () => {
      process.env.REQUIRE_TLS = 'false';

      const res = await post(occupancyEvent);

      expect(res.status).toBe(200);
    });
  });

  describe('occupancy events', () => {
    it('should accept an occupancy event with the right token', async () => {
      const res = await post(occupancyEvent);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({ type: 'occupancy', accepted: true });
      expect(deviceService.getOccupancy()[0]).toMatchObject({ deviceId: 'door-1', count: 4 });
    });

    it.each([-1, 1001, 2.5, 'many'])('should reject an invalid count %p (400)', async (count) => {
      const res = await post({ deviceId: 'door-1', type: 'occupancy', count });

      expect(res.status).toBe(400);
    });

    it('should reject a confirmation code on an occupancy event (400)', async () => {
      const res = await post({ ...occupancyEvent, confirmationCode: 'K7QM4XWD' });

      expect(res.status).toBe(400);
    });
  });

  describe('check-in events', () => {
    it('should check in an appointment and return no patient details', async () => {
      prisma.appointment.findUnique.mockResolvedValue(scheduled);
      prisma.appointment.update.mockImplementation(({ data }) =>
        Promise.resolve({ ...scheduled, ...data })
      );

      const res = await post(checkinEvent);

      expect(res.status).toBe(200);
      expect(res.body.data.type).toBe('checkin');
      expect(res.body.data.appointment_id).toBe(1);
      expect(res.body.data.status).toBe('checked_in');
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('Jane');
      expect(text).not.toContain('jane@example.com');
    });

    it('should look the appointment up by the normalized code', async () => {
      prisma.appointment.findUnique.mockResolvedValue(scheduled);
      prisma.appointment.update.mockResolvedValue({ ...scheduled, status: 'checked_in' });

      await post({ ...checkinEvent, confirmationCode: 'k7qm-4xwd' });

      expect(prisma.appointment.findUnique.mock.calls[0][0].where).toEqual({ confirmation_code: 'K7QM4XWD' });
    });

    it('should return 404 for an unknown code', async () => {
      prisma.appointment.findUnique.mockResolvedValue(null);

      const res = await post(checkinEvent);

      expect(res.status).toBe(404);
    });

    it('should return 409 when the patient is already checked in', async () => {
      prisma.appointment.findUnique.mockResolvedValue({ ...scheduled, checked_in: true });

      const res = await post(checkinEvent);

      expect(res.status).toBe(409);
      expect(prisma.appointment.update).not.toHaveBeenCalled();
    });

    it('should return 409 for a cancelled appointment', async () => {
      prisma.appointment.findUnique.mockResolvedValue({ ...scheduled, status: 'cancelled' });

      const res = await post(checkinEvent);

      expect(res.status).toBe(409);
    });

    it('should reject a check-in event without a code (400)', async () => {
      const res = await post({ deviceId: 'door-1', type: 'checkin' });

      expect(res.status).toBe(400);
    });
  });

  describe('event validation', () => {
    it('should reject an unknown event type (400)', async () => {
      const res = await post({ deviceId: 'door-1', type: 'reboot' });

      expect(res.status).toBe(400);
    });

    it('should reject a missing device id (400)', async () => {
      const res = await post({ type: 'occupancy', count: 1 });

      expect(res.status).toBe(400);
    });

    it.each(['', 'has space', 'semi;colon', '<script>', 'x'.repeat(65)])(
      'should reject the device id %p (400)',
      async (deviceId) => {
        const res = await post({ deviceId, type: 'occupancy', count: 1 });

        expect(res.status).toBe(400);
      }
    );

    it('should reject unknown extra fields (400)', async () => {
      const res = await post({ ...occupancyEvent, admin: true });

      expect(res.status).toBe(400);
    });
  });
});
