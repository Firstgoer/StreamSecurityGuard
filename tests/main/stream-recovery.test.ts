import {
  StreamRecovery, networkRetryDelay, BUSY_RECHECK_MS, MAX_RETRY_DELAY_MS, NETWORK_RETRY_BASE_MS, OFFLINE_CHECK_MS,
} from '../../src/main/stream-recovery';

/** Manual clock: timers fire only on advance(). */
function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; fn: () => void }>();
  return {
    timers: {
      setTimeout: (fn: () => void, ms: number) => { const id = nextId++; pending.set(id, { at: now + ms, fn }); return id; },
      clearTimeout: (h: unknown) => { pending.delete(h as number); },
      now: () => now,
    },
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pendingCount: () => pending.size,
  };
}

function setup(opts: { paused?: Set<number>; busy?: () => boolean } = {}) {
  const clock = fakeTimers();
  const retry = jest.fn();
  const notify = jest.fn();
  const paused = opts.paused ?? new Set<number>();
  const rec = new StreamRecovery({
    retry, notify, isPaused: (i) => paused.has(i), canRetryNow: opts.busy, timers: clock.timers,
  });
  return { clock, retry, notify, rec, paused };
}

describe('networkRetryDelay', () => {
  test('doubles from 10 s and caps at 5 min', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(networkRetryDelay))
      .toEqual([10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000]);
    expect(networkRetryDelay(50)).toBe(MAX_RETRY_DELAY_MS);
  });
});

describe('StreamRecovery', () => {
  test('network errors back off 10 s → 20 s → 40 s … capped at 5 min', () => {
    const { clock, retry, notify, rec } = setup();
    const gaps: number[] = [];
    for (let i = 0; i < 7; i++) {
      rec.onStatus(0, 'network_error');
      const at = notify.mock.calls.at(-1)![1] as number;
      gaps.push(at - clock.timers.now());
      clock.advance(at - clock.timers.now() - 1);
      expect(retry).toHaveBeenCalledTimes(i);
      clock.advance(1);
      expect(retry).toHaveBeenCalledTimes(i + 1);
      expect(retry).toHaveBeenLastCalledWith(0);
      rec.onStatus(0, 'loading'); // the retry restarts the slot…
    }
    expect(gaps).toEqual([10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000]);
  });

  test('offline slots are checked every 5 minutes', () => {
    const { clock, retry, notify, rec } = setup();
    rec.onStatus(1, 'offline');
    expect(notify).toHaveBeenLastCalledWith(1, OFFLINE_CHECK_MS);
    expect(rec.nextRetryAt(1)).toBe(OFFLINE_CHECK_MS);
    clock.advance(OFFLINE_CHECK_MS);
    expect(retry).toHaveBeenCalledWith(1);
    expect(notify).toHaveBeenLastCalledWith(1, null);
    expect(rec.nextRetryAt(1)).toBeNull();
    rec.onStatus(1, 'offline');
    expect(notify).toHaveBeenLastCalledWith(1, 2 * OFFLINE_CHECK_MS);
  });

  test('playing cancels the timer and resets the backoff', () => {
    const { clock, retry, notify, rec } = setup();
    rec.onStatus(0, 'network_error');
    clock.advance(NETWORK_RETRY_BASE_MS);
    rec.onStatus(0, 'network_error'); // second attempt: 20 s
    rec.onStatus(0, 'playing');
    expect(notify).toHaveBeenLastCalledWith(0, null);
    expect(clock.pendingCount()).toBe(0);
    clock.advance(60_000);
    expect(retry).toHaveBeenCalledTimes(1);
    rec.onStatus(0, 'network_error');
    expect(notify).toHaveBeenLastCalledWith(0, clock.timers.now() + NETWORK_RETRY_BASE_MS);
  });

  test('cancel() drops the timer and the backoff; slots are independent', () => {
    const { clock, retry, rec } = setup();
    rec.onStatus(0, 'network_error');
    rec.onStatus(1, 'offline');
    rec.cancel(0);
    rec.cancel(5); // nothing scheduled: no-op
    clock.advance(OFFLINE_CHECK_MS);
    expect(retry.mock.calls).toEqual([[1]]);
  });

  test('loading clears a pending retry but keeps the backoff', () => {
    const { clock, retry, notify, rec } = setup();
    rec.onStatus(0, 'network_error');
    rec.onStatus(0, 'loading');
    expect(notify).toHaveBeenLastCalledWith(0, null);
    clock.advance(60_000);
    expect(retry).not.toHaveBeenCalled();
    rec.onStatus(0, 'network_error');
    expect(notify).toHaveBeenLastCalledWith(0, clock.timers.now() + 20_000);
    notify.mockClear();
    rec.onStatus(3, 'loading'); // unknown slot: nothing to clear
    expect(notify).not.toHaveBeenCalled();
  });

  test('other statuses (error, empty) stop retrying', () => {
    const { clock, retry, rec } = setup();
    rec.onStatus(0, 'offline');
    rec.onStatus(0, 'error');
    rec.onStatus(1, 'network_error');
    rec.onStatus(1, 'empty');
    clock.advance(OFFLINE_CHECK_MS);
    expect(retry).not.toHaveBeenCalled();
  });

  test('a new dead status reschedules instead of stacking timers', () => {
    const { clock, retry, rec } = setup();
    rec.onStatus(0, 'offline');
    rec.onStatus(0, 'offline');
    expect(clock.pendingCount()).toBe(1);
    clock.advance(OFFLINE_CHECK_MS);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  test('never retries a user-paused slot', () => {
    const { clock, retry, notify, rec, paused } = setup({ paused: new Set([0]) });
    rec.onStatus(0, 'network_error');
    expect(notify).not.toHaveBeenCalled();
    clock.advance(MAX_RETRY_DELAY_MS);
    expect(retry).not.toHaveBeenCalled();

    // Paused after the retry was scheduled: dropped when it comes due.
    paused.delete(0);
    rec.onStatus(0, 'network_error');
    paused.add(0);
    clock.advance(NETWORK_RETRY_BASE_MS);
    expect(retry).not.toHaveBeenCalled();
    expect(notify).toHaveBeenLastCalledWith(0, null);
    expect(clock.pendingCount()).toBe(0);
  });

  test('a retry due while busy (edit mode) is put off', () => {
    let busy = true;
    const { clock, retry, notify, rec } = setup({ busy: () => !busy });
    rec.onStatus(0, 'network_error');
    clock.advance(NETWORK_RETRY_BASE_MS);
    expect(retry).not.toHaveBeenCalled();
    expect(notify).toHaveBeenLastCalledWith(0, clock.timers.now() + BUSY_RECHECK_MS);
    busy = false;
    clock.advance(BUSY_RECHECK_MS);
    expect(retry).toHaveBeenCalledWith(0);
  });

  test('dispose() clears every timer', () => {
    const { clock, retry, rec } = setup();
    rec.onStatus(0, 'offline');
    rec.onStatus(1, 'network_error');
    rec.dispose();
    expect(clock.pendingCount()).toBe(0);
    clock.advance(OFFLINE_CHECK_MS);
    expect(retry).not.toHaveBeenCalled();
  });

  test('uses real timers by default', () => {
    jest.useFakeTimers();
    try {
      const retry = jest.fn();
      const rec = new StreamRecovery({ retry, notify: jest.fn(), isPaused: () => false });
      rec.onStatus(0, 'network_error');
      jest.advanceTimersByTime(NETWORK_RETRY_BASE_MS);
      expect(retry).toHaveBeenCalledWith(0);
      rec.onStatus(0, 'offline');
      rec.cancel(0);
      jest.advanceTimersByTime(OFFLINE_CHECK_MS);
      expect(retry).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
