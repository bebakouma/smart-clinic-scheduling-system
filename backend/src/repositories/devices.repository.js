const { prisma } = require('../config/database');

// Fields that are safe to return to an admin. token_hash is never included.
const PUBLIC_FIELDS = {
  id: true,
  device_id: true,
  created_at: true,
  last_seen_at: true,
  revoked_at: true
};

async function findByTokenHash(tokenHash) {
  return prisma.device.findUnique({ where: { token_hash: tokenHash } });
}

async function findById(id) {
  return prisma.device.findUnique({ where: { id }, select: PUBLIC_FIELDS });
}

async function findByDeviceId(deviceId) {
  return prisma.device.findUnique({ where: { device_id: deviceId }, select: PUBLIC_FIELDS });
}

async function findAll() {
  return prisma.device.findMany({ select: PUBLIC_FIELDS, orderBy: { created_at: 'asc' } });
}

async function create(data) {
  return prisma.device.create({ data, select: PUBLIC_FIELDS });
}

async function revoke(id) {
  return prisma.device.update({
    where: { id },
    data: { revoked_at: new Date() },
    select: PUBLIC_FIELDS
  });
}

async function touchLastSeen(id) {
  return prisma.device.update({ where: { id }, data: { last_seen_at: new Date() } });
}

module.exports = { findByTokenHash, findById, findByDeviceId, findAll, create, revoke, touchLastSeen };
