const express = require('express');
const router = express.Router();
const controller = require('../controllers/auth.controller');
const { validate } = require('../middleware/validate');
const { authMiddleware, requireRole } = require('../middleware/auth');
const { registerSchema, loginSchema } = require('../validators/auth.validator');

// Registration is admin-only (Task 26): before this, anyone could register and
// pick their own role, including admin. The first admin is created by the seed
// script from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (see scripts/seed.js).
router.post('/register', authMiddleware, requireRole(['admin']), validate(registerSchema), controller.register);
router.post('/login', validate(loginSchema), controller.login);

module.exports = router;
