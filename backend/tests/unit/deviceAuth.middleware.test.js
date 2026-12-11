jest.mock('../../src/repositories/devices.repository', () => ({
  findByTokenHash: jest.fn(),
  touchLastSeen: jest.fn()
}));

const devicesRepo = require('../../src/repositories/devices.repository');
const { deviceAuth } = require('../../src/middleware/deviceAuth');
const { hashToken } = require('../../src/services/devices.service');

const DOOR_TOKEN = 'a'.repeat(64);
const door = { id: 1, device_id: 'door-1', token_hash: hashToken(DOOR_TOKEN), revoked_at: null };

function makeRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function makeReq(token) {
  return { get: jest.fn((name) => (name === 'X-Device-Token' ? token : undefined)) };
}

// Simulates the Device table: only door-1's token hash is known.
function useDeviceTable(devices = [door]) {
  devicesRepo.findByTokenHash.mockImplementation(async (hash) =>
    devices.find((d) => d.token_hash === hash) || null
  );
}

describe('Per-device authentication (Task 26)', () => {
  let errorSpy;
  let logSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    devicesRepo.touchLastSeen.mockResolvedValue({});
    useDeviceTable();
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
    logSpy.mockRestore();
  });

  it('should let a registered device through and attach its identity', async () => {
    const req = makeReq(DOOR_TOKEN);
    const next = jest.fn();

    await deviceAuth(req, makeRes(), next);

    expect(next).toHaveBeenCalledWith();
    expect(req.device).toEqual({ id: 1, deviceId: 'door-1' });
    expect(devicesRepo.touchLastSeen).toHaveBeenCalledWith(1);
  });

  it('should look the token up by its SHA-256 hash, never the plain token', async () => {
    await deviceAuth(makeReq(DOOR_TOKEN), makeRes(), jest.fn());

    const lookedUp = devicesRepo.findByTokenHash.mock.calls[0][0];
    expect(lookedUp).toBe(hashToken(DOOR_TOKEN));
    expect(lookedUp).not.toBe(DOOR_TOKEN);
  });

  it('should reject a request with no token (401) without a database lookup', async () => {
    const res = makeRes();
    const next = jest.fn();

    await deviceAuth(makeReq(undefined), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(devicesRepo.findByTokenHash).not.toHaveBeenCalled();
  });

  it('should reject an empty token (401)', async () => {
    const res = makeRes();

    await deviceAuth(makeReq(''), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('should reject an unknown token (401)', async () => {
    const res = makeRes();
    const next = jest.fn();

    await deviceAuth(makeReq('b'.repeat(64)), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('should reject a token that differs only by one extra character (401)', async () => {
    const res = makeRes();

    await deviceAuth(makeReq(`${DOOR_TOKEN}x`), res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('should reject a revoked device (401) and not update last seen', async () => {
    useDeviceTable([{ ...door, revoked_at: new Date() }]);
    const res = makeRes();
    const next = jest.fn();

    await deviceAuth(makeReq(DOOR_TOKEN), res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(devicesRepo.touchLastSeen).not.toHaveBeenCalled();
  });

  it('should give the same response for missing, unknown and revoked tokens', async () => {
    const missing = makeRes();
    const unknown = makeRes();
    const revoked = makeRes();

    await deviceAuth(makeReq(undefined), missing, jest.fn());
    await deviceAuth(makeReq('b'.repeat(64)), unknown, jest.fn());
    useDeviceTable([{ ...door, revoked_at: new Date() }]);
    await deviceAuth(makeReq(DOOR_TOKEN), revoked, jest.fn());

    const body = missing.json.mock.calls[0][0];
    expect(unknown.json.mock.calls[0][0]).toEqual(body);
    expect(revoked.json.mock.calls[0][0]).toEqual(body);
  });

  it('should pass a database error on as a server error, not let the request through', async () => {
    devicesRepo.findByTokenHash.mockRejectedValue(new Error('db down'));
    const next = jest.fn();

    await deviceAuth(makeReq(DOOR_TOKEN), makeRes(), next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });

  it('should still accept the event if updating last seen fails', async () => {
    devicesRepo.touchLastSeen.mockRejectedValue(new Error('db busy'));
    const next = jest.fn();

    await deviceAuth(makeReq(DOOR_TOKEN), makeRes(), next);

    expect(next).toHaveBeenCalledWith();
  });

  it('should never put the token in the response or the logs', async () => {
    const res = makeRes();

    await deviceAuth(makeReq('guess-12345'), res, jest.fn());
    await deviceAuth(makeReq(DOOR_TOKEN), makeRes(), jest.fn());

    const output = JSON.stringify(res.json.mock.calls)
      + errorSpy.mock.calls.map((a) => a.join(' ')).join('\n')
      + logSpy.mock.calls.map((a) => a.join(' ')).join('\n');
    expect(output).not.toContain('guess-12345');
    expect(output).not.toContain(DOOR_TOKEN);
  });
});
