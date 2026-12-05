const dashboardService = require('../../src/services/dashboard.service');
const deviceService = require('../../src/services/device.service');

jest.mock('../../src/config/database', () => ({
  prisma: {
    appointment: { findMany: jest.fn(), count: jest.fn() },
    waitlistEntry: { count: jest.fn() }
  }
}));

const { prisma } = require('../../src/config/database');

const makeAppt = (id, overrides = {}) => ({
  id,
  provider_name: 'Dr. Smith',
  appointment_datetime: new Date('2030-01-01T15:00:00Z'),
  checked_in_at: new Date('2030-01-01T14:50:00Z'),
  status: 'checked_in',
  patient: { first_name: 'Jane', last_name: 'Doe' },
  ...overrides
});

describe('Live dashboard status (Task 25)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deviceService._reset();
    delete process.env.OCCUPANCY_STALE_SECONDS;
    prisma.appointment.findMany.mockResolvedValue([]);
  });

  describe('checked-in patients', () => {
    it('should list patients who checked in today and are still waiting', async () => {
      prisma.appointment.findMany.mockResolvedValue([makeAppt(1), makeAppt(2, { patient: { first_name: 'Sam', last_name: 'Lee' } })]);

      const live = await dashboardService.getLive();

      expect(live.checked_in_count).toBe(2);
      expect(live.checked_in.map((p) => p.first_name)).toEqual(['Jane', 'Sam']);
      expect(live.checked_in[0]).toMatchObject({
        appointment_id: 1,
        last_name: 'Doe',
        provider_name: 'Dr. Smith'
      });
    });

    it('should ask only for checked-in appointments from today, oldest check-in first', async () => {
      const now = new Date(2030, 0, 1, 14, 30); // local time
      await dashboardService.getLive(now);

      const query = prisma.appointment.findMany.mock.calls[0][0];
      const startOfToday = new Date(2030, 0, 1, 0, 0, 0, 0);
      expect(query.where.status).toBe('checked_in');
      expect(query.where.checked_in_at.gte).toEqual(startOfToday);
      expect(query.orderBy).toEqual({ checked_in_at: 'asc' });
    });

    it('should select only the patient name from the database', async () => {
      await dashboardService.getLive();

      const query = prisma.appointment.findMany.mock.calls[0][0];
      expect(query.include.patient.select).toEqual({ first_name: true, last_name: true });
    });

    it('should pass on only the fields the dashboard needs', async () => {
      prisma.appointment.findMany.mockResolvedValue([
        makeAppt(1, {
          notes: 'private note',
          confirmation_code: 'K7QM4XWD',
          patient: {
            first_name: 'Jane',
            last_name: 'Doe',
            phone: '555-0100',
            email: 'jane@example.com',
            date_of_birth: new Date('1985-03-09')
          }
        })
      ]);

      const live = await dashboardService.getLive();

      const text = JSON.stringify(live);
      expect(text).not.toContain('555-0100');
      expect(text).not.toContain('jane@example.com');
      expect(text).not.toContain('1985');
      expect(text).not.toContain('private note');
      expect(text).not.toContain('K7QM4XWD');
      expect(Object.keys(live.checked_in[0]).sort()).toEqual([
        'appointment_id', 'appointment_datetime', 'checked_in_at', 'first_name', 'last_name', 'provider_name'
      ].sort());
    });

    it('should return an empty list when nobody is waiting', async () => {
      const live = await dashboardService.getLive();

      expect(live.checked_in).toEqual([]);
      expect(live.checked_in_count).toBe(0);
    });
  });

  describe('waiting-room count', () => {
    it('should be null when no device has reported', async () => {
      const live = await dashboardService.getLive();

      expect(live.waiting_room).toBeNull();
    });

    it('should show the latest reported count and which device sent it', async () => {
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 4 });

      const live = await dashboardService.getLive();

      expect(live.waiting_room).toMatchObject({ count: 4, device_id: 'door-1', stale: false });
      expect(new Date(live.waiting_room.updated_at).toString()).not.toBe('Invalid Date');
    });

    it('should show a count of zero as zero, not as missing', async () => {
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 0 });

      const live = await dashboardService.getLive();

      expect(live.waiting_room.count).toBe(0);
    });

    it('should use the newest reading when several devices report', async () => {
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 9 });
      await new Promise((resolve) => setTimeout(resolve, 5));
      await deviceService.handleEvent({ deviceId: 'door-2', type: 'occupancy', count: 2 });

      const live = await dashboardService.getLive();

      expect(live.waiting_room).toMatchObject({ count: 2, device_id: 'door-2' });
    });

    it('should mark a reading stale after the stale time and not before', async () => {
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 3 });
      const reported = deviceService.getOccupancy()[0].received_at.getTime();

      const fresh = await dashboardService.getLive(new Date(reported + 119 * 1000));
      const stale = await dashboardService.getLive(new Date(reported + 121 * 1000));

      expect(fresh.waiting_room.stale).toBe(false);
      expect(stale.waiting_room.stale).toBe(true);
    });

    it('should use OCCUPANCY_STALE_SECONDS when it is set', async () => {
      process.env.OCCUPANCY_STALE_SECONDS = '10';
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 3 });
      const reported = deviceService.getOccupancy()[0].received_at.getTime();

      const live = await dashboardService.getLive(new Date(reported + 11 * 1000));

      expect(live.waiting_room.stale).toBe(true);
    });

    it('should fall back to the default when OCCUPANCY_STALE_SECONDS is not a valid number', async () => {
      process.env.OCCUPANCY_STALE_SECONDS = 'soon';
      await deviceService.handleEvent({ deviceId: 'door-1', type: 'occupancy', count: 3 });
      const reported = deviceService.getOccupancy()[0].received_at.getTime();

      const live = await dashboardService.getLive(new Date(reported + 60 * 1000));

      expect(live.waiting_room.stale).toBe(false);
    });
  });

  it('should include when the status was generated', async () => {
    const now = new Date('2030-01-01T10:00:00Z');

    const live = await dashboardService.getLive(now);

    expect(live.generated_at).toBe('2030-01-01T10:00:00.000Z');
  });
});
