const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { errorHandler } = require('./middleware/errorHandler');

const patientsRoutes = require('./routes/patients.routes');
const appointmentsRoutes = require('./routes/appointments.routes');
const remindersRoutes = require('./routes/reminders.routes');
const waitlistRoutes = require('./routes/waitlist.routes');
const intakeRoutes = require('./routes/intake.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const authRoutes = require('./routes/auth.routes');
const checkinRoutes = require('./routes/checkin.routes');
const kioskRoutes = require('./routes/kiosk.routes');
const deviceRoutes = require('./routes/device.routes');
const devicesRoutes = require('./routes/devices.routes');

const app = express();

// Behind a hosting platform's load balancer, TLS ends at the proxy. TRUST_PROXY
// tells Express how many proxy hops to trust, so req.secure and req.ip come from
// X-Forwarded-Proto / X-Forwarded-For (needed by requireTls and rate limiting).
// Leave it unset when the app is reached directly, so those headers cannot be
// spoofed.
if (process.env.TRUST_PROXY) {
  const hops = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isInteger(hops) ? hops : process.env.TRUST_PROXY);
}

// CORS: restrict to known frontend origin(s) in production.
// ALLOWED_ORIGINS is a comma-separated list; if unset, allow all (dev only).
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

app.use(cors({
  origin: allowedOrigins.length > 0 ? allowedOrigins : true
}));

// Limit request body size to prevent oversized-payload abuse
app.use(express.json({ limit: '100kb' }));

// Rate limiting on all API routes to mitigate brute force / abuse
const LIVE_PATH = '/api/dashboard/live';

const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || `${15 * 60 * 1000}`, 10),
  max: parseInt(process.env.RATE_LIMIT_MAX || '300', 10),
  standardHeaders: true,
  legacyHeaders: false,
  // The dashboard polls the live endpoint every few seconds, and several staff
  // share one clinic IP. It has its own, higher limit below, so it must not also
  // use up this shared allowance.
  skip: (req) => req.originalUrl.split('?')[0] === LIVE_PATH,
  message: { error: { message: 'Too many requests, please try again later', details: null } }
});
app.use('/api/', apiLimiter);

// Rate limit for the live dashboard poll. 1200 per 15 minutes is about one
// request every 0.75 s, enough for several dashboards polling every 5 s.
const liveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.LIVE_RATE_LIMIT_MAX || '1200', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many requests, please try again later', details: null } }
});
app.use(LIVE_PATH, liveLimiter);

// Stricter rate limit on auth endpoints (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '20', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many authentication attempts, please try again later', details: null } }
});

// Rate limit for the patient kiosk (no staff login). One kiosk shares one IP
// across many patients, so this is kept above the auth limit, while still
// making guessing a code + date of birth impractical.
const kioskLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.KIOSK_RATE_LIMIT_MAX || '60', 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts, please see the front desk', details: null } }
});

// Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/kiosk', kioskLimiter, kioskRoutes);
app.use('/api/device', deviceRoutes);
app.use('/api/devices', devicesRoutes);
app.use('/api/patients', patientsRoutes);
app.use('/api/appointments', appointmentsRoutes);
app.use('/api/reminders', remindersRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/intake', intakeRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/checkin', checkinRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ data: { status: 'ok' } });
});

// Global error handler
app.use(errorHandler);

module.exports = app;
