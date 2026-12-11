const devicesService = require('../services/devices.service');

/**
 * Per-device authentication (Task 26). Replaces the shared DEVICE_TOKEN
 * placeholder from Task 24.
 *
 * Every request from an IoT device must carry that device's own token in the
 * X-Device-Token header. The token is looked up by its SHA-256 hash in the
 * Device table, so the plain token is never stored, logged, or compared
 * character by character. A revoked device is rejected the same way as an
 * unknown token.
 *
 * The check runs BEFORE validation or any patient data is touched. On success
 * the authenticated device is attached as req.device, and that identity (not
 * the deviceId in the body) is what the event is recorded under.
 */

/** Sends the single generic 401 used for every authentication failure. */
function unauthorized(res) {
  return res.status(401).json({
    error: {
      message: 'Device authentication required',
      details: null
    }
  });
}

/**
 * Express middleware that authenticates a device by its token.
 * Missing, unknown and revoked tokens all get the same 401.
 */
async function deviceAuth(req, res, next) {
  const provided = req.get('X-Device-Token');
  if (!provided) return unauthorized(res);

  try {
    const device = await devicesService.authenticate(provided);
    if (!device) return unauthorized(res);

    req.device = { id: device.id, deviceId: device.device_id };

    // Record when the device was last heard from. This is for the admin device
    // list only, so a failure here must not block the event.
    devicesService.touchLastSeen(device.id).catch(() => {});

    return next();
  } catch (err) {
    // Database or other server error: the error handler returns a generic 500
    // and logs only the route and message, never the token.
    return next(err);
  }
}

module.exports = { deviceAuth };
