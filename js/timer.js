/**
 * Math-illion Countdown Timer Engine
 * Drift-free countdown supporting 20s / 30s / 45s timers and a 10s urgent state.
 */

export function createTimer({ urgentAt = 10, tickMs = 100 } = {}) {
  let intervalId = null;
  let totalMs = 0;
  let endTime = 0;
  let running = false;

  function stop() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    const remainingMs = running ? Math.max(0, endTime - Date.now()) : 0;
    running = false;
    return {
      remainingMs,
      elapsedMs: Math.max(0, totalMs - remainingMs)
    };
  }

  function start(durationSeconds, { elapsedMs = 0, onTick, onExpire } = {}) {
    stop();

    totalMs = Math.max(1, durationSeconds) * 1000;
    endTime = Date.now() + Math.max(0, totalMs - elapsedMs);
    running = true;

    const tick = () => {
      if (!running) return;

      const remainingMs = Math.max(0, endTime - Date.now());
      const remainingSeconds = Math.ceil(remainingMs / 1000);
      const percent = (remainingMs / totalMs) * 100;
      const isUrgent = remainingSeconds <= urgentAt && remainingMs > 0;

      if (typeof onTick === 'function') {
        onTick({ remainingSeconds, remainingMs, percent, isUrgent });
      }

      if (remainingMs <= 0) {
        stop();
        if (typeof onExpire === 'function') {
          onExpire();
        }
      }
    };

    // Emit initial state immediately. A resumed question may already be out of time
    tick();
    if (running) intervalId = setInterval(tick, tickMs);
  }

  function isRunning() {
    return running;
  }

  return { start, stop, isRunning };
}

/**
 * Syncs timer state directly to the .timer-pill and .timer-fill elements.
 */
export function updateTimerUI(pillEl, fillEl, { remainingSeconds, percent, isUrgent }) {
  if (pillEl) {
    pillEl.textContent = `⏱ ${remainingSeconds}s`;
    pillEl.classList.toggle('is-urgent', isUrgent);
  }

  if (fillEl) {
    fillEl.style.width = `${percent.toFixed(2)}%`;
    fillEl.classList.toggle('is-urgent', isUrgent);
  }
}