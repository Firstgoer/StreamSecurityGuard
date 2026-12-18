/**
 * Background retries for dead tiles. A slot whose status is `network_error` is restarted with
 * exponential backoff (10 s, 20 s, 40 s … capped at 5 min); an `offline` slot is checked every
 * 5 minutes so a channel that goes live starts by itself. Any other status (playing, error,
 * empty) ends the schedule. A retry is the caller's normal restart path (ipc-handlers.ts
 * `startStream`), whose resulting status feeds back into `onStatus`.
 */

export const NETWORK_RETRY_BASE_MS = 10_000;
export const MAX_RETRY_DELAY_MS = 5 * 60_000;
export const OFFLINE_CHECK_MS = 5 * 60_000;
/** While retries must wait (edit mode), a due retry is put off by this much. */
export const BUSY_RECHECK_MS = 10_000;

export interface RecoveryTimers {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
}

export interface StreamRecoveryDeps {
  /** Restart the slot's stream (the refresh path). */
  retry: (slotIndex: number) => void;
  /** Tell the UI when the next retry is due (epoch ms), or null when none is scheduled. */
  notify: (slotIndex: number, at: number | null) => void;
  /** The user paused this slot: never retry it. */
  isPaused: (slotIndex: number) => boolean;
  /** False while retries must wait (edit mode pauses every view). */
  canRetryNow?: () => boolean;
  timers?: RecoveryTimers;
}

const realTimers: RecoveryTimers = {
  // unref: a pending check must never keep the process alive (Electron's own loop keeps it running).
  setTimeout: (fn, ms) => setTimeout(fn, ms).unref(),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
};

/** Delay before retry number `attempt` (0-based) of a slot in `network_error`. */
export function networkRetryDelay(attempt: number): number {
  return Math.min(NETWORK_RETRY_BASE_MS * 2 ** attempt, MAX_RETRY_DELAY_MS);
}

interface SlotRetry {
  timer: unknown;
  /** Network-error retries so far; reset when the slot plays or the user restarts it. */
  attempts: number;
}

export class StreamRecovery {
  private slots = new Map<number, SlotRetry>();
  private dueAt = new Map<number, number>();
  private readonly timers: RecoveryTimers;
  private readonly canRetryNow: () => boolean;

  constructor(private readonly deps: StreamRecoveryDeps) {
    this.timers = deps.timers ?? realTimers;
    this.canRetryNow = deps.canRetryNow ?? (() => true);
  }

  /** Feed every status the slot reports (from main or from its player). */
  onStatus(slotIndex: number, status: string): void {
    if (status === 'offline' || status === 'network_error') {
      this.schedule(slotIndex, status === 'offline' ? OFFLINE_CHECK_MS : null);
    } else if (status === 'loading') {
      // A (re)start is under way: drop a pending retry but keep the backoff.
      this.clearTimer(slotIndex);
    } else {
      this.cancel(slotIndex);
    }
  }

  /** Stop retrying the slot and forget its backoff (removed, restarted by the user, …). */
  cancel(slotIndex: number): void {
    this.clearTimer(slotIndex);
    this.slots.delete(slotIndex);
  }

  /** When the slot's next retry is due (epoch ms), or null. */
  nextRetryAt(slotIndex: number): number | null {
    return this.dueAt.get(slotIndex) ?? null;
  }

  dispose(): void {
    for (const idx of [...this.slots.keys()]) this.cancel(idx);
  }

  /** `delayMs` null: next network-error backoff step. */
  private schedule(slotIndex: number, delayMs: number | null): void {
    if (this.deps.isPaused(slotIndex)) {
      this.cancel(slotIndex);
      return;
    }
    const entry = this.slots.get(slotIndex) ?? { timer: undefined, attempts: 0 };
    this.slots.set(slotIndex, entry);
    let delay = delayMs;
    if (delay === null) delay = networkRetryDelay(entry.attempts++);
    this.arm(slotIndex, entry, delay);
  }

  private arm(slotIndex: number, entry: SlotRetry, delay: number): void {
    if (entry.timer !== undefined) this.timers.clearTimeout(entry.timer);
    const at = this.timers.now() + delay;
    entry.timer = this.timers.setTimeout(() => this.fire(slotIndex), delay);
    this.dueAt.set(slotIndex, at);
    this.deps.notify(slotIndex, at);
  }

  private fire(slotIndex: number): void {
    const entry = this.slots.get(slotIndex);
    /* istanbul ignore next -- cancel() clears the timer first */
    if (!entry) return;
    entry.timer = undefined;
    this.dueAt.delete(slotIndex);
    if (this.deps.isPaused(slotIndex)) {
      this.cancel(slotIndex);
      this.deps.notify(slotIndex, null);
      return;
    }
    if (!this.canRetryNow()) {
      this.arm(slotIndex, entry, BUSY_RECHECK_MS);
      return;
    }
    this.deps.notify(slotIndex, null);
    this.deps.retry(slotIndex);
  }

  private clearTimer(slotIndex: number): void {
    const entry = this.slots.get(slotIndex);
    if (!entry || entry.timer === undefined) return;
    this.timers.clearTimeout(entry.timer);
    entry.timer = undefined;
    this.dueAt.delete(slotIndex);
    this.deps.notify(slotIndex, null);
  }
}
