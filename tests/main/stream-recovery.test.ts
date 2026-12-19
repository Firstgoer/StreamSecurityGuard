import {
  StreamRecovery, StreamRecoveryDeps, networkRetryDelay, BUSY_RECHECK_MS, MAX_RETRY_DELAY_MS, NETWORK_RETRY_BASE_MS,
  OFFLINE_CHECK_MS, PAUSED_CHECK_MS, STABLE_PLAYING_MS,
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

function setup(opts: { paused?: Set<number>; busy?: () => boolean; extra?: Partial<StreamRecoveryDeps> } = {}) {
  const clock = fakeTimers();
  const retry = jest.fn();
  const notify = jest.fn();
  const paused = opts.paused ?? new Set<number>();
  const rec = new StreamRecovery({
    retry, notify, isPaused: (i) => paused.has(i), canRetryNow: opts.busy, timers: clock.timers, ...opts.extra,
  });
  return { clock, retry, notify, rec, paused };
}

const flush = () => new Promise(r => setImmediate(r));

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

  test('playing cancels the timer; the backoff resets after a minute of playing', () => {
    const { clock, retry, notify, rec } = setup();
    rec.onStatus(0, 'network_error');
    clock.advance(NETWORK_RETRY_BASE_MS);
    rec.onStatus(0, 'network_error'); // second attempt: 20 s
    rec.onStatus(0, 'playing');
    expect(notify).toHaveBeenLastCalledWith(0, null);
    rec.onStatus(0, 'playing'); // a repeat does not restart the minute
    expect(clock.pendingCount()).toBe(1); // only the pending reset
    clock.advance(STABLE_PLAYING_MS);
    expect(clock.pendingCount()).toBe(0);
    expect(retry).toHaveBeenCalledTimes(1);
    rec.onStatus(0, 'network_error');
    expect(notify).toHaveBeenLastCalledWith(0, clock.timers.now() + NETWORK_RETRY_BASE_MS);
  });

  test('a stream that keeps dying within a minute of playing keeps backing off', () => {
    const { clock, notify, rec } = setup();
    const gaps: number[] = [];
    for (let i = 0; i < 4; i++) {
      rec.onStatus(0, 'network_error');
      gaps.push((notify.mock.calls.at(-1)![1] as number) - clock.timers.now());
      clock.advance(gaps[i]);
      rec.onStatus(0, 'loading');
      rec.onStatus(0, 'playing');
      clock.advance(STABLE_PLAYING_MS - 1);
    }
    expect(gaps).toEqual([10_000, 20_000, 40_000, 80_000]);
  });

  test('loading (a restart) cancels the pending backoff reset', () => {
    const { clock, notify, rec } = setup();
    rec.onStatus(0, 'network_error');
    rec.onStatus(0, 'playing');
    clock.advance(STABLE_PLAYING_MS / 2);
    rec.onStatus(0, 'loading');
    rec.onStatus(0, 'playing');
    clock.advance(STABLE_PLAYING_MS / 2);
    rec.onStatus(0, 'network_error');
    expect(notify).toHaveBeenLastCalledWith(0, clock.timers.now() + 20_000);
  });

  test('playing on a slot that never failed schedules nothing; cancel() drops a pending reset', () => {
    const { clock, rec } = setup();
    rec.onStatus(0, 'playing');
    expect(clock.pendingCount()).toBe(0);
    rec.onStatus(0, 'network_error');
    rec.onStatus(0, 'playing');
    rec.cancel(0);
    expect(clock.pendingCount()).toBe(0);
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

  test('without releasePause, never retries a user-paused slot', () => {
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

describe('StreamRecovery: user-paused slots', () => {
  function pausedSetup(opts: { busy?: () => boolean } = {}) {
    const paused = new Set<number>([0]);
    const checkLive = jest.fn<Promise<boolean | null>, [number]>().mockResolvedValue(true);
    const releasePause = jest.fn((i: number) => { paused.delete(i); });
    const markOffline = jest.fn();
    const s = setup({ paused, busy: opts.busy, extra: { checkLive, releasePause, markOffline } });
    return { ...s, checkLive, releasePause, markOffline };
  }

  test('a still-live paused channel is checked every minute and left alone', async () => {
    const { clock, rec, checkLive, releasePause, markOffline, retry, notify } = pausedSetup();
    rec.startPausedCheck(0);
    rec.startPausedCheck(0); // already checking: no second timer
    expect(clock.pendingCount()).toBe(1);
    clock.advance(PAUSED_CHECK_MS - 1);
    expect(checkLive).not.toHaveBeenCalled();
    clock.advance(1);
    await flush();
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    expect(checkLive.mock.calls).toEqual([[0], [0]]);
    expect(releasePause).not.toHaveBeenCalled();
    expect(markOffline).not.toHaveBeenCalled();
    expect(retry).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled(); // invisible: no countdown
  });

  test('only one check runs at a time: the next is armed when it finishes', async () => {
    const { clock, rec, checkLive } = pausedSetup();
    let finish!: (v: boolean) => void;
    checkLive.mockReturnValueOnce(new Promise(r => { finish = r; }));
    rec.startPausedCheck(0);
    clock.advance(PAUSED_CHECK_MS);
    expect(clock.pendingCount()).toBe(0);
    clock.advance(10 * PAUSED_CHECK_MS);
    expect(checkLive).toHaveBeenCalledTimes(1);
    finish(true);
    await flush();
    expect(clock.pendingCount()).toBe(1);
  });

  test('a paused channel that went offline is released and marked offline', async () => {
    const { clock, rec, checkLive, releasePause, markOffline, paused } = pausedSetup();
    checkLive.mockResolvedValueOnce(false);
    rec.startPausedCheck(0);
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    expect(releasePause).toHaveBeenCalledWith(0);
    expect(markOffline).toHaveBeenCalledWith(0);
    expect(paused.has(0)).toBe(false);
    expect(clock.pendingCount()).toBe(0);
    // The caller's offline status then enters the normal schedule.
    rec.onStatus(0, 'offline');
    expect(rec.nextRetryAt(0)).toBe(clock.timers.now() + OFFLINE_CHECK_MS);
  });

  test('an unknown or failed check keeps the slot paused and checks again', async () => {
    const { clock, rec, checkLive, markOffline } = pausedSetup();
    checkLive.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('boom'));
    rec.startPausedCheck(0);
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    expect(checkLive).toHaveBeenCalledTimes(2);
    expect(markOffline).not.toHaveBeenCalled();
    expect(clock.pendingCount()).toBe(1);
  });

  test('a result that arrives after the slot was resumed (or restarted) is ignored', async () => {
    const { clock, rec, checkLive, markOffline } = pausedSetup();
    let finish!: (v: boolean) => void;
    checkLive.mockReturnValueOnce(new Promise(r => { finish = r; }));
    rec.startPausedCheck(0);
    clock.advance(PAUSED_CHECK_MS);
    rec.stopPausedCheck(0);
    rec.startPausedCheck(0); // paused again: a new check; the old result still must not count
    finish(false);
    await flush();
    expect(markOffline).not.toHaveBeenCalled();
    expect(clock.pendingCount()).toBe(1);
    rec.stopPausedCheck(0);
    rec.stopPausedCheck(0); // not checking: no-op
    expect(clock.pendingCount()).toBe(0);
  });

  test('offline while no longer paused is ignored', async () => {
    const { clock, rec, checkLive, markOffline, paused } = pausedSetup();
    checkLive.mockResolvedValueOnce(false);
    rec.startPausedCheck(0);
    paused.delete(0);
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    expect(markOffline).not.toHaveBeenCalled();
  });

  test('edit mode skips the check, and a result landing in edit mode is ignored', async () => {
    let editing = true;
    const { clock, rec, checkLive, markOffline } = pausedSetup({ busy: () => !editing });
    rec.startPausedCheck(0);
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    expect(checkLive).not.toHaveBeenCalled();
    expect(clock.pendingCount()).toBe(1);

    editing = false;
    let finish!: (v: boolean) => void;
    checkLive.mockReturnValueOnce(new Promise(r => { finish = r; }));
    clock.advance(PAUSED_CHECK_MS);
    editing = true;
    finish(false);
    await flush();
    expect(markOffline).not.toHaveBeenCalled();
    expect(clock.pendingCount()).toBe(1);
  });

  test('cancel() and dispose() stop paused checks', async () => {
    const { clock, rec, checkLive } = pausedSetup();
    rec.startPausedCheck(0);
    rec.cancel(0);
    rec.startPausedCheck(1);
    rec.dispose();
    expect(clock.pendingCount()).toBe(0);
    clock.advance(PAUSED_CHECK_MS);
    await flush();
    expect(checkLive).not.toHaveBeenCalled();
  });

  test('without checkLive, startPausedCheck does nothing', () => {
    const { clock, rec } = setup();
    rec.startPausedCheck(0);
    expect(clock.pendingCount()).toBe(0);
  });

  test('a paused slot whose player dies is released into the normal schedule', () => {
    const { clock, rec, releasePause, retry } = pausedSetup();
    rec.startPausedCheck(0);
    rec.onStatus(0, 'network_error');
    expect(releasePause).toHaveBeenCalledWith(0);
    expect(rec.nextRetryAt(0)).toBe(NETWORK_RETRY_BASE_MS);
    expect(clock.pendingCount()).toBe(1); // the retry; the paused check is gone
    clock.advance(NETWORK_RETRY_BASE_MS);
    expect(retry).toHaveBeenCalledWith(0);
  });

  describe('swap', () => {
    test('a pending retry moves with its stream, keeping its due time and backoff', () => {
      const { clock, retry, notify, rec } = setup();
      rec.onStatus(0, 'network_error');
      clock.advance(10_000); // retry 1 fires
      rec.onStatus(0, 'network_error'); // next due in 20 s
      const due = rec.nextRetryAt(0);
      clock.advance(5_000);
      retry.mockClear();
      notify.mockClear();
      rec.swap(0, 3);
      expect(notify).not.toHaveBeenCalled();
      expect(rec.nextRetryAt(0)).toBeNull();
      expect(rec.nextRetryAt(3)).toBe(due);
      clock.advance(15_000);
      expect(retry).toHaveBeenCalledWith(3);
      expect(retry).not.toHaveBeenCalledWith(0);
      // Backoff carried over: the next step is 40 s.
      rec.onStatus(3, 'network_error');
      expect(rec.nextRetryAt(3)).toBe(clock.timers.now() + 40_000);
    });

    test('a pending backoff reset restarts at the new slot', () => {
      const { clock, rec } = setup();
      rec.onStatus(1, 'network_error');
      clock.advance(10_000);
      rec.onStatus(1, 'playing');
      rec.swap(1, 2);
      clock.advance(STABLE_PLAYING_MS);
      // The reset ran for slot 2: its next error starts again at 10 s.
      rec.onStatus(2, 'network_error');
      expect(rec.nextRetryAt(2)).toBe(clock.timers.now() + NETWORK_RETRY_BASE_MS);
    });

    test('an entry without a pending retry moves without arming one', () => {
      const { clock, rec } = setup();
      rec.onStatus(0, 'network_error');
      rec.onStatus(0, 'loading'); // retry under way: timer cleared, backoff kept
      rec.swap(0, 1);
      expect(rec.nextRetryAt(1)).toBeNull();
      expect(clock.pendingCount()).toBe(0);
      rec.onStatus(1, 'network_error');
      expect(rec.nextRetryAt(1)).toBe(clock.timers.now() + 20_000);
    });

    test('a paused check moves with its stream; one in flight is dropped', async () => {
      let resolve: (v: boolean) => void = () => undefined;
      const checkLive = jest.fn(() => new Promise<boolean | null>(r => { resolve = r; }));
      const markOffline = jest.fn();
      const paused = new Set([0]);
      const { clock, rec } = setup({ paused, extra: { checkLive, markOffline, releasePause: (i) => paused.delete(i) } });
      rec.startPausedCheck(0);
      clock.advance(PAUSED_CHECK_MS);
      expect(checkLive).toHaveBeenCalledWith(0);
      paused.delete(0);
      paused.add(2);
      rec.swap(0, 2);
      resolve(false);
      await flush();
      expect(markOffline).not.toHaveBeenCalled();
      clock.advance(PAUSED_CHECK_MS);
      expect(checkLive).toHaveBeenLastCalledWith(2);
      resolve(false);
      await flush();
      expect(markOffline).toHaveBeenCalledWith(2);
    });
  });
});
