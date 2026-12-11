const express = require('express');
const router = express.Router();
const controller = require('../controllers/devices.controller');
const { validate } = require('../middleware/validate');
const { authMiddleware, requireRole } = require('../middleware/auth');
const { registerDeviceSchema } = require('../validators/devices.validator');

// Device management (Task 26). Staff login, admin role only. This is separate
// from /api/device (singular), which is what the devices themselves call.
router.use(authMiddleware, requireRole(['admin']));

router.get('/', controller.list);
router.post('/', validate(registerDeviceSchema), controller.register);
router.patch('/:id/revoke', controller.revoke);

module.exports = router;
