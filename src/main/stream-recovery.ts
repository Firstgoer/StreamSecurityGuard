/**
 * Background retries for dead tiles. A slot whose status is `network_error` is restarted with
 * exponential backoff (10 s, 20 s, 40 s … capped at 5 min); an `offline` slot is checked every
 * 5 minutes so a channel that goes live starts by itself. `playing` drops a pending retry, but the
 * backoff only resets once the slot has kept playing for STABLE_PLAYING_MS, so a flapping stream
 * (plays briefly, dies, repeat) keeps backing off. `error` and `empty` end the schedule. A retry
 * is the caller's normal restart path (ipc-handlers.ts `startStream`), whose resulting status
 * feeds back into `onStatus`.
 *
 * A slot the user paused is never retried. Instead its channel is checked every PAUSED_CHECK_MS
 * (`checkLive`, no playback); once it has gone offline the pause is released and the slot is
 * marked offline, which hands it to the offline schedule above. A paused slot whose player
 * reports a dead status is released the same way.
 */

export const NETWORK_RETRY_BASE_MS = 10_000;
export const MAX_RETRY_DELAY_MS = 5 * 60_000;
export const OFFLINE_CHECK_MS = 5 * 60_000;
/** While retries must wait (edit mode), a due retry is put off by this much. */
export const BUSY_RECHECK_MS = 10_000;
/** A slot must keep playing this long before its network-error backoff resets. */
export const STABLE_PLAYING_MS = 60_000;
/** How often a user-paused slot's channel is checked for having gone offline. */
export const PAUSED_CHECK_MS = 60_000;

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
  /**
   * Is the paused slot's channel still live? true / false, or null when unknown (network
   * trouble, the slot changed meanwhile): then it stays paused and is checked again later.
   */
  checkLive?: (slotIndex: number) => Promise<boolean | null>;
  /** End the user's pause on a slot whose stream died, so the normal schedule can take it. */
  releasePause?: (slotIndex: number) => void;
  /** A paused slot's channel went offline: show it as offline (that status comes back to onStatus). */
  markOffline?: (slotIndex: number) => void;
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
  /** Network-error retries so far; reset after STABLE_PLAYING_MS of playing, or a user restart. */
  attempts: number;
  /** Pending backoff reset while the slot plays. */
  stableTimer?: unknown;
}

/** One per paused slot; a result is used only while this object is still the slot's entry. */
interface PausedCheck {
  timer: unknown;
}

/** A slot's schedule while it moves to another slot (swap). `attempts` null: no retry entry. */
interface MovedSchedule {
  attempts: number | null;
  dueAt: number | null;
  stable: boolean;
  pausedCheck: boolean;
}

export class StreamRecovery {
  private slots = new Map<number, SlotRetry>();
  private dueAt = new Map<number, number>();
  private pausedChecks = new Map<number, PausedCheck>();
  private readonly timers: RecoveryTimers;
  private readonly canRetryNow: () => boolean;

  constructor(private readonly deps: StreamRecoveryDeps) {
    this.timers = deps.timers ?? realTimers;
    this.canRetryNow = deps.canRetryNow ?? (() => true);
  }

  /** Feed every status the slot reports (from main or from its player). */
  onStatus(slotIndex: number, status: string): void {
    if (status !== 'playing') this.clearStableTimer(slotIndex);
    if (status === 'offline' || status === 'network_error') {
      this.schedule(slotIndex, status === 'offline' ? OFFLINE_CHECK_MS : null);
    } else if (status === 'loading') {
      // A (re)start is under way: drop a pending retry but keep the backoff.
      this.clearTimer(slotIndex);
    } else if (status === 'playing') {
      // Drop a pending retry; forget the backoff only once the slot has kept playing.
      this.clearTimer(slotIndex);
      const entry = this.slots.get(slotIndex);
      if (entry && entry.stableTimer === undefined) {
        // cancel() and every other status clear this timer, so `entry` is still the slot's.
        entry.stableTimer = this.timers.setTimeout(() => this.slots.delete(slotIndex), STABLE_PLAYING_MS);
      }
    } else {
      this.cancel(slotIndex);
    }
  }

  /** Stop retrying and checking the slot and forget its backoff (removed, restarted by the user, …). */
  cancel(slotIndex: number): void {
    this.clearTimer(slotIndex);
    this.clearStableTimer(slotIndex);
    this.slots.delete(slotIndex);
    this.stopPausedCheck(slotIndex);
  }

  /** The user paused the slot: check its channel every PAUSED_CHECK_MS. No-op if already checking. */
  startPausedCheck(slotIndex: number): void {
    if (!this.deps.checkLive || this.pausedChecks.has(slotIndex)) return;
    const check: PausedCheck = { timer: undefined };
    this.pausedChecks.set(slotIndex, check);
    this.armPausedCheck(slotIndex, check);
  }

  /** Stop checking the paused slot (resumed, restarted, removed). A check in flight is ignored. */
  stopPausedCheck(slotIndex: number): void {
    const check = this.pausedChecks.get(slotIndex);
    if (!check) return;
    if (check.timer !== undefined) this.timers.clearTimeout(check.timer);
    this.pausedChecks.delete(slotIndex);
  }

  /** When the slot's next retry is due (epoch ms), or null. */
  nextRetryAt(slotIndex: number): number | null {
    return this.dueAt.get(slotIndex) ?? null;
  }

  /**
   * Slots `a` and `b` traded streams (edit mode reorder): each slot's schedule moves with its
   * stream. A pending retry keeps its due time and backoff; a pending backoff reset restarts its
   * STABLE_PLAYING_MS; a paused check restarts its PAUSED_CHECK_MS (a check in flight is dropped).
   * The UI is not notified: it moves each tile's retry time itself.
   */
  swap(a: number, b: number): void {
    const fromA = this.take(a);
    const fromB = this.take(b);
    this.put(b, fromA);
    this.put(a, fromB);
  }

  dispose(): void {
    for (const idx of new Set([...this.slots.keys(), ...this.pausedChecks.keys()])) this.cancel(idx);
  }

  /** `delayMs` null: next network-error backoff step. */
  private schedule(slotIndex: number, delayMs: number | null): void {
    if (this.deps.isPaused(slotIndex)) {
      // A paused slot's stream died: end the pause so it recovers like any other dead slot.
      this.stopPausedCheck(slotIndex);
      this.deps.releasePause?.(slotIndex);
      if (this.deps.isPaused(slotIndex)) {
        this.cancel(slotIndex);
        return;
      }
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

  private armPausedCheck(slotIndex: number, check: PausedCheck): void {
    check.timer = this.timers.setTimeout(() => { void this.runPausedCheck(slotIndex, check); }, PAUSED_CHECK_MS);
  }

  private async runPausedCheck(slotIndex: number, check: PausedCheck): Promise<void> {
    check.timer = undefined;
    // The next timer is armed only after this check finishes, so a slot never has two at once.
    // Edit mode pauses everything: skip the round.
    let live: boolean | null = null;
    if (this.canRetryNow()) {
      try {
        live = await this.deps.checkLive!(slotIndex);
      } catch {
        live = null;
      }
    }
    // Resumed, restarted or removed meanwhile: drop the result.
    if (this.pausedChecks.get(slotIndex) !== check) return;
    // Act only if still paused and not in edit mode (which began meanwhile); else check again later.
    if (live === false && this.deps.isPaused(slotIndex) && this.canRetryNow()) {
      this.pausedChecks.delete(slotIndex);
      this.deps.releasePause?.(slotIndex);
      this.deps.markOffline?.(slotIndex);
      return;
    }
    this.armPausedCheck(slotIndex, check);
  }

  /** Remove the slot's schedule without notifying anyone, and say what it was (for swap). */
  private take(slotIndex: number): MovedSchedule {
    const entry = this.slots.get(slotIndex);
    const moved: MovedSchedule = {
      attempts: entry?.attempts ?? null,
      dueAt: this.dueAt.get(slotIndex) ?? null,
      stable: entry?.stableTimer !== undefined,
      pausedCheck: this.pausedChecks.has(slotIndex),
    };
    if (entry?.timer !== undefined) this.timers.clearTimeout(entry.timer);
    if (entry?.stableTimer !== undefined) this.timers.clearTimeout(entry.stableTimer);
    this.slots.delete(slotIndex);
    this.dueAt.delete(slotIndex);
    this.stopPausedCheck(slotIndex);
    return moved;
  }

  private put(slotIndex: number, moved: MovedSchedule): void {
    if (moved.attempts !== null) {
      const entry: SlotRetry = { timer: undefined, attempts: moved.attempts };
      this.slots.set(slotIndex, entry);
      if (moved.dueAt !== null) {
        entry.timer = this.timers.setTimeout(() => this.fire(slotIndex), Math.max(0, moved.dueAt - this.timers.now()));
        this.dueAt.set(slotIndex, moved.dueAt);
      }
      if (moved.stable) {
        entry.stableTimer = this.timers.setTimeout(() => this.slots.delete(slotIndex), STABLE_PLAYING_MS);
      }
    }
    if (moved.pausedCheck) this.startPausedCheck(slotIndex);
  }

  private clearStableTimer(slotIndex: number): void {
    const entry = this.slots.get(slotIndex);
    if (!entry || entry.stableTimer === undefined) return;
    this.timers.clearTimeout(entry.stableTimer);
    entry.stableTimer = undefined;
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
