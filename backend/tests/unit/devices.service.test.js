jest.mock('../../src/repositories/devices.repository', () => ({
  findByTokenHash: jest.fn(),
  findById: jest.fn(),
  findByDeviceId: jest.fn(),
  findAll: jest.fn(),
  create: jest.fn(),
  revoke: jest.fn(),
  touchLastSeen: jest.fn()
}));

const devicesRepo = require('../../src/repositories/devices.repository');
const devicesService = require('../../src/services/devices.service');

describe('Device credentials service (Task 26)', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('generateDeviceToken / hashToken', () => {
    it('should create a different 64-character hex token each time', () => {
      const a = devicesService.generateDeviceToken();
      const b = devicesService.generateDeviceToken();

      expect(a).toMatch(/^[0-9a-f]{64}$/);
      expect(a).not.toBe(b);
    });

    it('should hash the same token to the same value and different tokens differently', () => {
      expect(devicesService.hashToken('abc')).toBe(devicesService.hashToken('abc'));
      expect(devicesService.hashToken('abc')).not.toBe(devicesService.hashToken('abd'));
      expect(devicesService.hashToken('abc')).not.toContain('abc');
    });
  });

  describe('register', () => {
    it('should store only the hash and return the plain token once', async () => {
      devicesRepo.findByDeviceId.mockResolvedValue(null);
      devicesRepo.create.mockImplementation(async (data) => ({ id: 1, device_id: data.device_id }));

      const { device, token } = await devicesService.register('door-1');

      const stored = devicesRepo.create.mock.calls[0][0];
      expect(stored).toEqual({ device_id: 'door-1', token_hash: devicesService.hashToken(token) });
      expect(JSON.stringify(stored)).not.toContain(token);
      expect(device).toEqual({ id: 1, device_id: 'door-1' });
    });

    it('should give two devices different tokens', async () => {
      devicesRepo.findByDeviceId.mockResolvedValue(null);
      devicesRepo.create.mockImplementation(async (data) => ({ device_id: data.device_id }));

      const first = await devicesService.register('door-1');
      const second = await devicesService.register('door-2');

      expect(first.token).not.toBe(second.token);
    });

    it('should reject a duplicate device id (conflict)', async () => {
      devicesRepo.findByDeviceId.mockResolvedValue({ id: 1, device_id: 'door-1' });

      await expect(devicesService.register('door-1')).rejects.toMatchObject({ type: 'conflict' });
      expect(devicesRepo.create).not.toHaveBeenCalled();
    });
  });

  describe('revoke', () => {
    it('should revoke an active device', async () => {
      devicesRepo.findById.mockResolvedValue({ id: 1, revoked_at: null });
      devicesRepo.revoke.mockResolvedValue({ id: 1, revoked_at: new Date() });

      const result = await devicesService.revoke(1);

      expect(devicesRepo.revoke).toHaveBeenCalledWith(1);
      expect(result.revoked_at).toBeInstanceOf(Date);
    });

    it('should keep the first revocation time when revoked twice', async () => {
      const when = new Date('2026-12-01T00:00:00Z');
      devicesRepo.findById.mockResolvedValue({ id: 1, revoked_at: when });

      const result = await devicesService.revoke(1);

      expect(devicesRepo.revoke).not.toHaveBeenCalled();
      expect(result.revoked_at).toBe(when);
    });

    it('should return not_found for an unknown device', async () => {
      devicesRepo.findById.mockResolvedValue(null);

      await expect(devicesService.revoke(99)).rejects.toMatchObject({ type: 'not_found' });
    });
  });

  describe('authenticate', () => {
    it('should return the device for a valid token', async () => {
      const device = { id: 1, device_id: 'door-1', revoked_at: null };
      devicesRepo.findByTokenHash.mockResolvedValue(device);

      await expect(devicesService.authenticate('tok')).resolves.toBe(device);
      expect(devicesRepo.findByTokenHash).toHaveBeenCalledWith(devicesService.hashToken('tok'));
    });

    it('should return null for a revoked device', async () => {
      devicesRepo.findByTokenHash.mockResolvedValue({ id: 1, revoked_at: new Date() });

      await expect(devicesService.authenticate('tok')).resolves.toBeNull();
    });

    it.each([undefined, null, '', 123])('should return null for token %p without a lookup', async (token) => {
      await expect(devicesService.authenticate(token)).resolves.toBeNull();
      expect(devicesRepo.findByTokenHash).not.toHaveBeenCalled();
    });
  });
});
