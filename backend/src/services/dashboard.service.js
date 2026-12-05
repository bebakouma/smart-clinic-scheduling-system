const { prisma } = require('../config/database');
const deviceService = require('./device.service');

async function getSummary() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [todayCount, upcomingCount, cancelledCount, noShowCount, waitlistCount, confirmedCount] = await Promise.all([
    prisma.appointment.count({
      where: { appointment_datetime: { gte: today, lt: tomorrow } }
    }),
    prisma.appointment.count({
      where: { appointment_datetime: { gte: tomorrow }, status: { not: 'cancelled' } }
    }),
    prisma.appointment.count({
      where: { status: 'cancelled' }
    }),
    prisma.appointment.count({
      where: { status: 'no_show' }
    }),
    prisma.waitlistEntry.count({
      where: { status: 'waiting' }
    }),
    prisma.appointment.count({
      where: { confirmation_status: 'confirmed', status: { not: 'cancelled' } }
    })
  ]);

  return {
    today: todayCount,
    upcoming: upcomingCount,
    cancelled: cancelledCount,
    no_shows: noShowCount,
    waitlist_active: waitlistCount,
    confirmed: confirmedCount
  };
}

async function getToday() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return prisma.appointment.findMany({
    where: { appointment_datetime: { gte: today, lt: tomorrow } },
    include: { patient: true },
    orderBy: { appointment_datetime: 'asc' }
  });
}

async function getNoShows() {
  return prisma.appointment.findMany({
    where: { status: 'no_show' },
    include: { patient: true },
    orderBy: { appointment_datetime: 'desc' }
  });
}

// A sensor reading older than this is reported as stale, so a device that went
// offline is not shown as a live waiting-room count.
function occupancyStaleMs() {
  const seconds = parseInt(process.env.OCCUPANCY_STALE_SECONDS || '120', 10);
  return (Number.isFinite(seconds) && seconds > 0 ? seconds : 120) * 1000;
}

/**
 * Live status for the staff dashboard (Task 25). The dashboard polls this every
 * few seconds, so it is kept small and cheap: one query plus the in-memory
 * waiting-room reading.
 *
 *  - checked_in: patients who checked in today and are still waiting
 *    (appointment status is still "checked_in"; it leaves this list when the
 *    visit is completed, cancelled, or marked no-show)
 *  - waiting_room: the most recent headcount reported by an IoT device, or null
 *    if no device has reported. If several devices report, the newest reading
 *    wins, which assumes one waiting room.
 *
 * @param {Date} [now] injectable for tests
 */
async function getLive(now = new Date()) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const appointments = await prisma.appointment.findMany({
    where: { status: 'checked_in', checked_in_at: { gte: startOfToday } },
    include: { patient: { select: { first_name: true, last_name: true } } },
    orderBy: { checked_in_at: 'asc' }
  });

  // Map to the fields the dashboard needs. Nothing else (phone, email, date of
  // birth, notes) is passed on, even if the query returned more.
  const checkedIn = appointments.map((appt) => ({
    appointment_id: appt.id,
    first_name: appt.patient ? appt.patient.first_name : null,
    last_name: appt.patient ? appt.patient.last_name : null,
    provider_name: appt.provider_name,
    appointment_datetime: appt.appointment_datetime,
    checked_in_at: appt.checked_in_at
  }));

  const newest = deviceService.getOccupancy().reduce(
    (latest, reading) => (!latest || reading.received_at > latest.received_at ? reading : latest),
    null
  );

  const waitingRoom = newest
    ? {
        count: newest.count,
        device_id: newest.deviceId,
        updated_at: newest.received_at.toISOString(),
        stale: now.getTime() - newest.received_at.getTime() > occupancyStaleMs()
      }
    : null;

  return {
    checked_in: checkedIn,
    checked_in_count: checkedIn.length,
    waiting_room: waitingRoom,
    generated_at: now.toISOString()
  };
}

module.exports = { getSummary, getToday, getNoShows, getLive };
