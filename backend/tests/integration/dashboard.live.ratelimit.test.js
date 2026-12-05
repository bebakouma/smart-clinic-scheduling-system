// Small limits are set BEFORE the app loads, so the limiters pick them up.
process.env.RATE_LIMIT_MAX = '3';       // shared API limit
process.env.LIVE_RATE_LIMIT_MAX = '5';  // live dashboard limit

const request = require('supertest');
const app = require('../../src/app');
const { generateToken } = require('../../src/middleware/auth');

jest.mock('../../src/config/database', () => ({
  prisma: {
    appointment: { findMany: jest.fn().mockResolvedValue([]) }
  }
}));

const token = generateToken({ id: 1, role: 'staff', name: 'Test' });
const live = () => request(app).get('/api/dashboard/live').set('Authorization', `Bearer ${token}`);

describe('Live dashboard rate limiting (Task 25)', () => {
  let errorSpy;

  beforeAll(() => {
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterAll(() => errorSpy.mockRestore());

  it('should not count live polls against the shared API limit', async () => {
    // More polls than the shared limit of 3 are still allowed (up to its own 5).
    const statuses = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await live()).status);
    }

    expect(statuses).toEqual([200, 200, 200, 200, 200]);
  });

  it('should still limit the live endpoint with its own limit', async () => {
    // 5 polls were used in the previous test, so the next one is over the limit.
    const res = await live();

    expect(res.status).toBe(429);
  });

  it('should still apply the shared limit to other endpoints', async () => {
    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      statuses.push((await request(app).get('/api/health')).status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});
