const request = require('supertest');
const app = require('../../src/app');
const { generateToken } = require('../../src/middleware/auth');
const deviceService = require('../../src/services/device.service');

jest.mock('../../src/config/database', () => ({
  prisma: {
    appointment: { findMany: jest.fn(), count: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    waitlistEntry: { count: jest.fn() },
    device: { findUnique: jest.fn(), update: jest.fn() }
  }
}));

const { prisma } = require('../../src/config/database');

const tokenFor = (role) => generateToken({ id: 1, role, name: 'Test' });
const get = (role = 'staff') =>
  request(app).get('/api/dashboard/live').set('Authorization', `Bearer ${tokenFor(role)}`);

describe('GET /api/dashboard/live (Task 25)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deviceService._reset();
    prisma.appointment.findMany.mockResolvedValue([]);
  });

  describe('access', () => {
    it('should reject a request with no login (401)', async () => {
      const res = await request(app).get('/api/dashboard/live');

      expect(res.status).toBe(401);
      expect(prisma.appointment.findMany).not.toHaveBeenCalled();
    });

    it('should not accept the device token in place of a staff login', async () => {
      const res = await request(app).get('/api/dashboard/live').set('X-Device-Token', 'a-device-token');

      expect(res.status).toBe(401);
    });

    it.each(['admin', 'staff', 'provider', 'readonly'])('should allow the %s role', async (role) => {
      const res = await get(role);

      expect(res.status).toBe(200);
    });
  });

  describe('response', () => {
    it('should return the checked-in patients and the waiting-room count', async () => {
      prisma.appointment.findMany.mockResolvedValue([
        {
          id: 3,
          provider_name: 'Dr. Smith',
          appointment_datetime: new Date('2030-01-01T15:00:00Z'),
          checked_in_at: new Date('2030-01-01T14:50:00Z'),
          status: 'checked_in',
          patient: { first_name: 'Jane', last_name: 'Doe' }
        }
      ]);
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 5 });

      const res = await get();

      expect(res.status).toBe(200);
      expect(res.body.data.checked_in_count).toBe(1);
      expect(res.body.data.checked_in[0]).toMatchObject({ appointment_id: 3, first_name: 'Jane' });
      expect(res.body.data.waiting_room).toMatchObject({ count: 5, device_id: 'door-1', stale: false });
    });

    it('should show no waiting-room reading before any device reports', async () => {
      const res = await get();

      expect(res.body.data.waiting_room).toBeNull();
    });

    it('should tell the browser not to cache it', async () => {
      const res = await get();

      expect(res.headers['cache-control']).toBe('no-store');
    });

    it('should reflect a patient checked in by the device after the next poll', async () => {
      // Before: nobody waiting.
      const before = await get();
      expect(before.body.data.checked_in_count).toBe(0);

      // A registered device (door-1) scans a code, then occupancy is reported.
      prisma.device.findUnique.mockResolvedValue({ id: 1, device_id: 'door-1', revoked_at: null });
      prisma.device.update.mockResolvedValue({});
      prisma.appointment.findUnique.mockResolvedValue({
        id: 8, status: 'scheduled', checked_in: false, confirmation_code: 'K7QM4XWD'
      });
      prisma.appointment.update.mockImplementation(({ data }) => Promise.resolve({ id: 8, ...data }));
      const scan = await request(app)
        .post('/api/device/events')
        .set('X-Device-Token', 'a-device-token')
        .send({ deviceId: 'door-1', type: 'checkin', confirmationCode: 'K7QM4XWD' });
      await request(app)
        .post('/api/device/events')
        .set('X-Device-Token', 'a-device-token')
        .send({ deviceId: 'door-1', type: 'occupancy', count: 1 });
      expect(scan.status).toBe(200);

      // After: the database now reports that appointment as checked in.
      prisma.appointment.findMany.mockResolvedValue([
        {
          id: 8,
          provider_name: 'Dr. Smith',
          appointment_datetime: new Date('2030-01-01T15:00:00Z'),
          checked_in_at: new Date(),
          status: 'checked_in',
          patient: { first_name: 'Jane', last_name: 'Doe' }
        }
      ]);
      const after = await get();

      expect(after.body.data.checked_in_count).toBe(1);
      expect(after.body.data.waiting_room.count).toBe(1);
    });
  });

  describe('existing dashboard endpoints', () => {
    it('should not change GET /api/dashboard/summary', async () => {
      prisma.appointment.count.mockResolvedValue(0);
      prisma.waitlistEntry.count.mockResolvedValue(0);

      const res = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${tokenFor('staff')}`);

      expect(res.status).toBe(200);
      expect(Object.keys(res.body.data).sort()).toEqual(
        ['cancelled', 'confirmed', 'no_shows', 'today', 'upcoming', 'waitlist_active']
      );
    });
  });
});
