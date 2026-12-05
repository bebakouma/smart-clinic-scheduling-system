import React, { useState, useEffect, useCallback } from 'react';
import { dashboardService } from '../services/api';
import useLiveStatus from '../hooks/useLiveStatus';

const timeOnly = (value) =>
  new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function LiveStatus({ live, lastUpdated, problem }) {
  const room = live && live.waiting_room;

  let roomValue = '-';
  let roomNote = 'No device has reported yet';
  if (room && !room.stale) {
    roomValue = room.count;
    roomNote = `Sensor ${room.device_id}, ${timeOnly(room.updated_at)}`;
  } else if (room && room.stale) {
    roomValue = '-';
    roomNote = `Sensor offline (last reading ${room.count} at ${timeOnly(room.updated_at)})`;
  }

  return (
    <section className="mb-8" aria-labelledby="live-heading">
      <div className="flex items-baseline justify-between mb-3">
        <h3 id="live-heading" className="text-lg font-semibold">Live status</h3>
        <p className="text-xs text-gray-500">
          {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Connecting...'}
        </p>
      </div>

      {problem === 'retrying' && (
        <div role="alert" className="mb-3 rounded bg-yellow-50 border border-yellow-200 p-3 text-sm text-yellow-800">
          Live updates were interrupted. Retrying...
        </div>
      )}
      {problem === 'signed-out' && (
        <div role="alert" className="mb-3 rounded bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          Live updates stopped because you are not signed in.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4" role="status">
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-teal-500">
          <p className="text-sm text-gray-500">Checked in and waiting</p>
          <p className="text-3xl font-bold">{live ? live.checked_in_count : '-'}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-4 border-l-4 border-indigo-500">
          <p className="text-sm text-gray-500">Waiting room (sensor count)</p>
          <p className="text-3xl font-bold">{roomValue}</p>
          <p className="text-xs text-gray-500 mt-1">{roomNote}</p>
        </div>
      </div>

      {live && live.checked_in.length > 0 && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">Patient</th>
                <th className="px-4 py-3 text-left">Provider</th>
                <th className="px-4 py-3 text-left">Appointment</th>
                <th className="px-4 py-3 text-left">Checked in</th>
              </tr>
            </thead>
            <tbody>
              {live.checked_in.map((p) => (
                <tr key={p.appointment_id} className="border-t">
                  <td className="px-4 py-3">{p.first_name} {p.last_name}</td>
                  <td className="px-4 py-3">{p.provider_name}</td>
                  <td className="px-4 py-3">{timeOnly(p.appointment_datetime)}</td>
                  <td className="px-4 py-3">{timeOnly(p.checked_in_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {live && live.checked_in.length === 0 && (
        <p className="text-gray-500 text-sm">Nobody is checked in and waiting.</p>
      )}
    </section>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [todayAppts, setTodayAppts] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadCounts = useCallback(async () => {
    try {
      const [sum, today] = await Promise.all([
        dashboardService.getSummary(),
        dashboardService.getToday()
      ]);
      setSummary(sum);
      setTodayAppts(today);
    } catch (err) {
      console.error('Dashboard load error:', err);
    }
  }, []);

  useEffect(() => {
    loadCounts().finally(() => setLoading(false));
  }, [loadCounts]);

  // When someone checks in (or leaves the waiting list), refresh the summary
  // cards and today's list as well, so the whole page stays in step.
  const { live, lastUpdated, problem } = useLiveStatus({ onCheckInsChanged: loadCounts });

  if (loading) return <p className="text-gray-500">Loading dashboard...</p>;

  const cards = summary ? [
    { label: "Today's Appointments", value: summary.today, color: 'blue' },
    { label: 'Upcoming', value: summary.upcoming, color: 'green' },
    { label: 'Confirmed', value: summary.confirmed, color: 'emerald' },
    { label: 'Cancelled', value: summary.cancelled, color: 'yellow' },
    { label: 'No-Shows', value: summary.no_shows, color: 'red' },
    { label: 'Waitlist Active', value: summary.waitlist_active, color: 'purple' }
  ] : [];

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Dashboard</h2>

      <LiveStatus live={live} lastUpdated={lastUpdated} problem={problem} />

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {cards.map(card => (
          <div key={card.label} className={`bg-white rounded-lg shadow p-4 border-l-4 border-${card.color}-500`}>
            <p className="text-sm text-gray-500">{card.label}</p>
            <p className="text-3xl font-bold">{card.value}</p>
          </div>
        ))}
      </div>

      <h3 className="text-lg font-semibold mb-4">Today's Appointments</h3>
      {todayAppts.length === 0 ? (
        <p className="text-gray-500">No appointments today.</p>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">Time</th>
                <th className="px-4 py-3 text-left">Patient</th>
                <th className="px-4 py-3 text-left">Provider</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody>
              {todayAppts.map(appt => (
                <tr key={appt.id} className="border-t">
                  <td className="px-4 py-3">{new Date(appt.appointment_datetime).toLocaleTimeString()}</td>
                  <td className="px-4 py-3">{appt.patient?.first_name} {appt.patient?.last_name}</td>
                  <td className="px-4 py-3">{appt.provider_name}</td>
                  <td className="px-4 py-3">{appt.appointment_type}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                      appt.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                      appt.status === 'checked_in' ? 'bg-teal-100 text-teal-700' :
                      appt.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                      'bg-blue-100 text-blue-700'
                    }`}>{appt.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
