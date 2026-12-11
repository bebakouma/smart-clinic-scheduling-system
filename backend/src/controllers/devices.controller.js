const devicesService = require('../services/devices.service');
const { success } = require('../middleware/responseEnvelope');

/**
 * POST /api/devices - register a device (admin only).
 * The response is the only time the plain token is returned, so it must be
 * copied to the device right away. no-store keeps it out of caches.
 */
async function register(req, res, next) {
  try {
    const { device, token } = await devicesService.register(req.body.deviceId);
    res.set('Cache-Control', 'no-store');
    success(res, { ...device, token }, 201);
  } catch (err) { next(err); }
}

/** GET /api/devices - list devices without any token data (admin only). */
async function list(req, res, next) {
  try {
    success(res, await devicesService.list());
  } catch (err) { next(err); }
}

/** PATCH /api/devices/:id/revoke - switch a device's token off (admin only). */
async function revoke(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: { message: 'Invalid device id', details: null } });
    }
    success(res, await devicesService.revoke(id));
  } catch (err) { next(err); }
}

module.exports = { register, list, revoke };
