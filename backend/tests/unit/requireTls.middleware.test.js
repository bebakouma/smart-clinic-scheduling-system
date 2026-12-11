const { requireTls, tlsRequired } = require('../../src/middleware/requireTls');

function makeRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('TLS enforcement for devices (Task 26)', () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, REQUIRE_TLS: process.env.REQUIRE_TLS };

  afterEach(() => {
    process.env.NODE_ENV = saved.NODE_ENV;
    if (saved.REQUIRE_TLS === undefined) delete process.env.REQUIRE_TLS;
    else process.env.REQUIRE_TLS = saved.REQUIRE_TLS;
  });

  describe('tlsRequired', () => {
    it.each([
      [{ NODE_ENV: 'production' }, true],
      [{ NODE_ENV: 'development' }, false],
      [{ NODE_ENV: 'test' }, false],
      [{ NODE_ENV: 'development', REQUIRE_TLS: 'true' }, true],
      [{ NODE_ENV: 'production', REQUIRE_TLS: 'false' }, false],
      [{ NODE_ENV: 'production', REQUIRE_TLS: 'yes' }, true] // unknown value falls back to NODE_ENV
    ])('should return the right answer for %p', (env, expected) => {
      expect(tlsRequired(env)).toBe(expected);
    });
  });

  describe('requireTls', () => {
    it('should reject a plain HTTP request in production (403)', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.REQUIRE_TLS;
      const res = makeRes();
      const next = jest.fn();

      requireTls({ secure: false }, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(403);
    });

    it('should let an HTTPS request through in production', () => {
      process.env.NODE_ENV = 'production';
      const next = jest.fn();

      requireTls({ secure: true }, makeRes(), next);

      expect(next).toHaveBeenCalled();
    });

    it('should let plain HTTP through outside production', () => {
      process.env.NODE_ENV = 'development';
      delete process.env.REQUIRE_TLS;
      const next = jest.fn();

      requireTls({ secure: false }, makeRes(), next);

      expect(next).toHaveBeenCalled();
    });
  });
});
