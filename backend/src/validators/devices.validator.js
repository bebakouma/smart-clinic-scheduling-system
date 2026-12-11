const Joi = require('joi');

// Same id format the device sends in its events (see device.validator.js).
const registerDeviceSchema = Joi.object({
  deviceId: Joi.string().pattern(/^[A-Za-z0-9_-]{1,64}$/).required()
});

module.exports = { registerDeviceSchema };
