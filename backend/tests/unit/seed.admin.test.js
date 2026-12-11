// The seed creates the first admin (Task 26). Prisma and dotenv are mocked, so
// no database is needed and backend/.env is not loaded into the test.
jest.mock('dotenv', () => ({ config: jest.fn() }));
jest.mock('@prisma/client', () => {
  const user = { findFirst: jest.fn(), create: jest.fn() };
  return { PrismaClient: jest.fn(() => ({ user, $disconnect: jest.fn() })) };
});

const bcrypt = require('bcryptjs');
const { ensureFirstAdmin, prisma } = require('../../../scripts/seed');

describe('Seed: first admin account (Task 26)', () => {
  const saved = { ...process.env };
  let logSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.SEED_ADMIN_EMAIL;
    delete process.env.SEED_ADMIN_PASSWORD;
    delete process.env.SEED_ADMIN_NAME;
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...saved };
    logSpy.mockRestore();
  });

  it('should create the admin from the environment, storing only a bcrypt hash', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    process.env.SEED_ADMIN_EMAIL = 'owner@clinic.com';
    process.env.SEED_ADMIN_PASSWORD = 'a-strong-password';

    await ensureFirstAdmin();

    const data = prisma.user.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ email: 'owner@clinic.com', role: 'admin', name: 'Clinic Admin' });
    expect(data.password_hash).not.toBe('a-strong-password');
    expect(await bcrypt.compare('a-strong-password', data.password_hash)).toBe(true);
  });

  it('should skip creation when an admin already exists, even with variables set', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 1, role: 'admin' });
    process.env.SEED_ADMIN_EMAIL = 'owner@clinic.com';
    process.env.SEED_ADMIN_PASSWORD = 'a-strong-password';

    await ensureFirstAdmin();

    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it.each([
    [{}],
    [{ SEED_ADMIN_EMAIL: 'owner@clinic.com' }],
    [{ SEED_ADMIN_PASSWORD: 'a-strong-password' }],
    [{ SEED_ADMIN_EMAIL: 'owner@clinic.com', SEED_ADMIN_PASSWORD: 'short' }]
  ])('should refuse to continue when no admin exists and the variables are %p', async (vars) => {
    prisma.user.findFirst.mockResolvedValue(null);
    Object.assign(process.env, vars);

    await expect(ensureFirstAdmin()).rejects.toThrow('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('should never log the password', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    process.env.SEED_ADMIN_EMAIL = 'owner@clinic.com';
    process.env.SEED_ADMIN_PASSWORD = 'a-strong-password';

    await ensureFirstAdmin();

    const logged = logSpy.mock.calls.map((a) => a.join(' ')).join('\n');
    expect(logged).toContain('owner@clinic.com');
    expect(logged).not.toContain('a-strong-password');
  });
});
