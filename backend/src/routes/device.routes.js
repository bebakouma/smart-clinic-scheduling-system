const express = require('express');
const router = express.Router();
const controller = require('../controllers/device.controller');
const { validate } = require('../middleware/validate');
const { deviceAuth } = require('../middleware/deviceAuth');
const { requireTls } = require('../middleware/requireTls');
const { deviceEventSchema } = require('../validators/device.validator');

// IoT device events (Tasks 24 and 26).
//
// Order matters:
//   1. requireTls  - in production, reject plain HTTP before the token is used
//   2. deviceAuth  - per-device token; 401 before the body is validated or any
//                    patient data is touched
//   3. validate    - event shape
router.use(requireTls);
router.use(deviceAuth);

router.post('/events', validate(deviceEventSchema), controller.handleEvent);

module.exports = router;
