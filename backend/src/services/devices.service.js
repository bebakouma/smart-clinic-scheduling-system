const crypto = require('crypto');
const devicesRepo = require('../repositories/devices.repository');

/**
 * Device credentials (Task 26).
 *
 * Each IoT device gets its own random token. The token is shown once, when the
 * device is registered. Only its SHA-256 hash is stored. A plain fast hash is
 * enough here because the token is 256 bits of randomness (unlike a password,
 * it cannot be guessed), and the lookup by hash is a single indexed query.
 *
 * Revoking a device sets revoked_at, and that device's token stops working
 * immediately. Other devices are not affected.
 */

/** Creates a new random device token (64 hex characters). */
function generateDeviceToken() {
  return crypto.randomBytes(32).toString('hex');
}

/** Returns the SHA-256 hash of a token, as hex. */
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Registers a device and returns its one-time token.
 * @param {string} deviceId - label for the device, e.g. "door-1"
 * @returns {Promise<{device: object, token: string}>}
 */
async function register(deviceId) {
  const existing = await devicesRepo.findByDeviceId(deviceId);
  if (existing) {
    const err = new Error('A device with this id already exists');
    err.type = 'conflict';
    throw err;
  }

  const token = generateDeviceToken();
  const device = await devicesRepo.create({
    device_id: deviceId,
    token_hash: hashToken(token)
  });

  return { device, token };
}

/** Lists all devices without any token information. */
async function list() {
  return devicesRepo.findAll();
}

/**
 * Revokes a device. Revoking a device that is already revoked is allowed and
 * keeps the original revocation time.
 * @param {number} id - the device's database id
 */
async function revoke(id) {
  const device = await devicesRepo.findById(id);
  if (!device) {
    const err = new Error('Device not found');
    err.type = 'not_found';
    throw err;
  }
  if (device.revoked_at) return device;
  return devicesRepo.revoke(id);
}

/**
 * Checks a presented token.
 * @param {string} token - value of the X-Device-Token header
 * @returns {Promise<object|null>} the device, or null when the token is
 *   missing, unknown, or belongs to a revoked device
 */
async function authenticate(token) {
  if (!token || typeof token !== 'string') return null;

  const device = await devicesRepo.findByTokenHash(hashToken(token));
  if (!device || device.revoked_at) return null;

  return device;
}

/** Updates the device's last_seen_at time. */
async function touchLastSeen(id) {
  return devicesRepo.touchLastSeen(id);
}

module.exports = { register, list, revoke, authenticate, touchLastSeen, hashToken, generateDeviceToken };
