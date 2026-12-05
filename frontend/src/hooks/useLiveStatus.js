import { useEffect, useRef, useState } from 'react';
import { dashboardService } from '../services/api';

// Live dashboard updates by polling (Task 25).
//
// Asks the backend for the live status every few seconds. The design avoids the
// usual polling problems:
//  - the next poll is scheduled only after the previous one finishes, so
//    requests never pile up when the server is slow;
//  - polling pauses while the browser tab is hidden and resumes at once when it
//    is shown again;
//  - if the server says "too many requests" it waits longer; if the login has
//    expired it stops, since retrying cannot succeed.

const DEFAULT_POLL_MS = 5000;
const SLOW_DOWN_FACTOR = 4;

export default function useLiveStatus({ intervalMs, onCheckInsChanged } = {}) {
  const interval = intervalMs || Number(import.meta.env.VITE_LIVE_POLL_MS) || DEFAULT_POLL_MS;

  const [live, setLive] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  // null = fine, 'retrying' = last poll failed, 'signed-out' = stopped
  const [problem, setProblem] = useState(null);

  // Keep the latest callback without restarting the polling loop.
  const callbackRef = useRef(onCheckInsChanged);
  callbackRef.current = onCheckInsChanged;

  useEffect(() => {
    let cancelled = false;
    let timer = null;
    let inFlight = false;
    let lastSignature = null;

    const schedule = (delay) => {
      if (cancelled || document.hidden) {
        timer = null; // paused; resumes when the tab becomes visible
        return;
      }
      timer = setTimeout(poll, delay);
    };

    async function poll() {
      if (cancelled || inFlight) return;
      inFlight = true;
      timer = null;
      let nextDelay = interval;

      try {
        const data = await dashboardService.getLive();
        if (cancelled) return;

        setLive(data);
        setLastUpdated(new Date());
        setProblem(null);

        // Tell the page when somebody checks in or leaves the waiting list, so
        // it can refresh the rest of the dashboard too.
        const signature = data.checked_in.map((p) => p.appointment_id).join(',');
        if (lastSignature !== null && lastSignature !== signature && callbackRef.current) {
          callbackRef.current(data);
        }
        lastSignature = signature;
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401 || err.status === 403) {
          setProblem('signed-out');
          return; // stop polling: it cannot recover without signing in again
        }
        setProblem('retrying');
        if (err.status === 429) nextDelay = interval * SLOW_DOWN_FACTOR;
      } finally {
        inFlight = false;
      }

      schedule(nextDelay);
    }

    function onVisibilityChange() {
      if (document.hidden) {
        clearTimeout(timer);
        timer = null;
      } else if (timer === null && !inFlight) {
        poll(); // back on screen: refresh immediately
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    poll();

    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [interval]);

  return { live, lastUpdated, problem };
}
