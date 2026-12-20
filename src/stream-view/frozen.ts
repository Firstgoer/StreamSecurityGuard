/** How long the frame counter must stand still, while playing, before the picture counts as frozen. */
export const FROZEN_AFTER_MS = 10_000;

/**
 * Notices a picture that stopped: `totalVideoFrames` not moving for FROZEN_AFTER_MS while the
 * stream should be playing. A still "BRB" screen still renders frames, so only a real stall counts.
 * Frames moving again (or the counter resetting) clear it at once.
 */
export class FrozenDetector {
  private last: { frames: number; at: number } | null = null;
  private frozen = false;

  /**
   * One reading. `frames` null (no counter) or `active` false (paused, not playing, page hidden)
   * starts the count over. Returns the new state when it changed, else null.
   */
  sample(frames: number | null, at: number, active: boolean): boolean | null {
    if (!active || frames === null) { this.last = null; return this.set(false); }
    if (!this.last || frames !== this.last.frames) {
      this.last = { frames, at };
      return this.set(false);
    }
    return at - this.last.at >= FROZEN_AFTER_MS ? this.set(true) : null;
  }

  /** The stream stopped or restarts: forget everything. Returns false if it was frozen, else null. */
  reset(): boolean | null {
    this.last = null;
    return this.set(false);
  }

  private set(frozen: boolean): boolean | null {
    if (frozen === this.frozen) return null;
    this.frozen = frozen;
    return frozen;
  }
}
