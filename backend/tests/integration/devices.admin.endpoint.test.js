const request = require('supertest');
const app = require('../../src/app');
const deviceService = require('../../src/services/device.service');
const { generateToken } = require('../../src/middleware/auth');

jest.mock('../../src/config/database', () => ({
  prisma: {
    device: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn()
    },
    user: {
      findUnique: jest.fn(),
      create: jest.fn()
    }
  }
}));

const { prisma } = require('../../src/config/database');

const jwtFor = (role) => generateToken({ id: 1, role, name: 'Test' });
const asRole = (req, role) => (role ? req.set('Authorization', `Bearer ${jwtFor(role)}`) : req);

let devices;

// In-memory stand-in for the Device table. Keeps token_hash so the tests can
// check it is never returned.
function fakeDeviceTable() {
  devices = [];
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

describe('Device management and admin-only registration (Task 26)', () => {
  let errorSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    deviceService._reset();
    fakeDeviceTable();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => errorSpy.mockRestore());

  describe('access control on /api/devices', () => {
    it.each([
      ['get', '/api/devices'],
      ['post', '/api/devices'],
      ['patch', '/api/devices/1/revoke']
    ])('should require a login for %s %s (401)', async (method, url) => {
      const res = await request(app)[method](url).send({ deviceId: 'door-1' });

      expect(res.status).toBe(401);
    });

    it.each(['staff', 'provider', 'readonly'])('should forbid the %s role (403)', async (role) => {
      const res = await asRole(request(app).post('/api/devices'), role).send({ deviceId: 'door-1' });

      expect(res.status).toBe(403);
      expect(prisma.device.create).not.toHaveBeenCalled();
    });
  });

  describe('register, list and revoke', () => {
    it('should register a device and return its token once, with no-store', async () => {
      const res = await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'door-1' });

      expect(res.status).toBe(201);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body.data.device_id).toBe('door-1');
      expect(res.body.data.token).toMatch(/^[0-9a-f]{64}$/);
      expect(res.body.data.token_hash).toBeUndefined();
    });

    it('should reject an invalid device id (400)', async () => {
      const res = await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'has space' });

      expect(res.status).toBe(400);
    });

    it('should reject a duplicate device id (409)', async () => {
      await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'door-1' });
      const res = await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'door-1' });

      expect(res.status).toBe(409);
    });

    it('should list devices without tokens or token hashes', async () => {
      const created = await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'door-1' });

      const res = await asRole(request(app).get('/api/devices'), 'admin');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      const text = JSON.stringify(res.body);
      expect(text).not.toContain(created.body.data.token);
      expect(text).not.toContain('token_hash');
    });

    it('should return 404 when revoking an unknown device and 400 for a bad id', async () => {
      const missing = await asRole(request(app).patch('/api/devices/99/revoke'), 'admin');
      const bad = await asRole(request(app).patch('/api/devices/abc/revoke'), 'admin');

      expect(missing.status).toBe(404);
      expect(bad.status).toBe(400);
    });

    it('should stop a revoked device immediately while other devices keep working', async () => {
      const door1 = (await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'door-1' })).body.data;
      const door2 = (await asRole(request(app).post('/api/devices'), 'admin').send({ deviceId: 'door-2' })).body.data;
      const send = (token, deviceId) => request(app)
        .post('/api/device/events')
        .set('X-Device-Token', token)
        .send({ deviceId, type: 'occupancy', count: 2 });

      expect((await send(door1.token, 'door-1')).status).toBe(200);

      const revoked = await asRole(request(app).patch(`/api/devices/${door1.id}/revoke`), 'admin');
      expect(revoked.status).toBe(200);
      expect(revoked.body.data.revoked_at).toBeTruthy();

      expect((await send(door1.token, 'door-1')).status).toBe(401);
      expect((await send(door2.token, 'door-2')).status).toBe(200);
    });
  });

  describe('POST /api/auth/register is admin-only', () => {
    const newUser = { email: 'new@clinic.com', password: 'password123', name: 'New', role: 'admin' };

    it('should reject registration without a login (401) and create nothing', async () => {
      const res = await request(app).post('/api/auth/register').send(newUser);

      expect(res.status).toBe(401);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should stop a staff user from creating accounts, including an admin (403)', async () => {
      const res = await asRole(request(app).post('/api/auth/register'), 'staff').send(newUser);

      expect(res.status).toBe(403);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('should let an admin create an account without returning the password hash', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(async ({ data }) => ({ id: 5, ...data }));

      const res = await asRole(request(app).post('/api/auth/register'), 'admin')
        .send({ ...newUser, role: 'staff' });

      expect(res.status).toBe(201);
      expect(res.body.data.role).toBe('staff');
      expect(res.body.data.password_hash).toBeUndefined();
    });

    it('should keep login public', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const res = await request(app).post('/api/auth/login').send({ email: 'x@clinic.com', password: 'whatever1' });

      expect(res.status).toBe(401); // reached the login logic, not blocked by auth
      expect(res.body.error.message).toBe('Invalid email or password');
    });
  });
});
