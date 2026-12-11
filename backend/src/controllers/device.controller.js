const deviceService = require('../services/device.service');
const { success } = require('../middleware/responseEnvelope');

/**
 * POST /api/device/events
 *
 * req.device is set by deviceAuth. A device may only report as itself: if the
 * deviceId in the body does not match the authenticated device, the event is
 * rejected, so one device's token cannot be used to post readings for another.
 */
async function handleEvent(req, res, next) {
  try {
    if (req.body.deviceId !== req.device.deviceId) {
      return res.status(403).json({
        error: {
          message: 'Device id does not match the device token',
          details: null
        }
      });
    }

    const result = await deviceService.handleEvent(req.body);
    success(res, result);
  } catch (err) { next(err); }
}

module.exports = { handleEvent };
