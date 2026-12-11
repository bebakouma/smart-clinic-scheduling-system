const request = require('supertest');

jest.mock('../../src/config/database', () => ({
  prisma: {
    device: { findUnique: jest.fn(), update: jest.fn() }
  }
}));

/**
 * Behind a hosting platform's load balancer, TLS ends at the proxy, which sends
 * the original scheme in X-Forwarded-Proto. With TRUST_PROXY set, the app must
 * accept a request the proxy received over HTTPS and still reject one it
 * received over plain HTTP (Task 26).
 */
describe('Device TLS check behind a trusted proxy (Task 26)', () => {
  let app;
  let prisma;
  const saved = { TRUST_PROXY: process.env.TRUST_PROXY, REQUIRE_TLS: process.env.REQUIRE_TLS };

  beforeAll(() => {
    // trust proxy is read when app.js loads, so load a fresh copy with it set.
    process.env.TRUST_PROXY = '1';
    jest.isolateModules(() => {
      app = require('../../src/app');
      ({ prisma } = require('../../src/config/database'));
    });
  });

  afterAll(() => {
    if (saved.TRUST_PROXY === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = saved.TRUST_PROXY;
    if (saved.REQUIRE_TLS === undefined) delete process.env.REQUIRE_TLS;
    else process.env.REQUIRE_TLS = saved.REQUIRE_TLS;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.REQUIRE_TLS = 'true';
    prisma.device.findUnique.mockResolvedValue({ id: 1, device_id: 'door-1', revoked_at: null });
    prisma.device.update.mockResolvedValue({});
  });

  const send = (proto) => request(app)
    .post('/api/device/events')
    .set('X-Forwarded-Proto', proto)
    .set('X-Device-Token', 'some-device-token')
    .send({ deviceId: 'door-1', type: 'occupancy', count: 1 });

  it('should accept a request the proxy received over HTTPS', async () => {
    const res = await send('https');

    expect(res.status).toBe(200);
  });

  it('should reject a request the proxy received over plain HTTP (403)', async () => {
    const res = await send('http');

    expect(res.status).toBe(403);
    expect(prisma.device.findUnique).not.toHaveBeenCalled();
  });
});
