/**
 * TLS enforcement for device traffic (Task 26).
 *
 * Device tokens travel in a request header, so over plain HTTP anyone on the
 * network could read them. When TLS is required, a request that did not arrive
 * over HTTPS is rejected before the token is checked or the body is read.
 *
 * TLS is required when NODE_ENV is "production", or when REQUIRE_TLS=true.
 * REQUIRE_TLS=false turns it off explicitly (for example for a local demo that
 * runs with NODE_ENV=production).
 *
 * Behind a hosting platform's load balancer, TLS ends at the proxy, so the app
 * sees plain HTTP. Set TRUST_PROXY (see app.js) so Express reads the
 * X-Forwarded-Proto header and req.secure reflects the original HTTPS request.
 */

/** Returns true when device requests must arrive over HTTPS. */
function tlsRequired(env = process.env) {
  if (env.REQUIRE_TLS === 'true') return true;
  if (env.REQUIRE_TLS === 'false') return false;
  return env.NODE_ENV === 'production';
}

/**
 * Express middleware that rejects non-HTTPS requests when TLS is required.
 * Uses 403 with a generic message; it never reads or echoes the token.
 */
function requireTls(req, res, next) {
  if (!tlsRequired() || req.secure) return next();

  return res.status(403).json({
    error: {
      message: 'HTTPS is required for device requests',
      details: null
    }
  });
}

module.exports = { requireTls, tlsRequired };
