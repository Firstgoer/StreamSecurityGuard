/** One reading of the video's frame counter. */
export interface FrameSample {
  /** `getVideoPlaybackQuality().totalVideoFrames`. */
  frames: number;
  /** When it was read, ms (performance.now()). */
  at: number;
}

/**
 * Frames rendered per second between two readings, rounded to a whole number. Undefined without
 * an earlier reading (first sample after a start), when no time passed, or when the counter went
 * backwards (the video element was reset).
 */
export function computeFps(prev: FrameSample | null, next: FrameSample): number | undefined {
  if (!prev) return undefined;
  const elapsed = next.at - prev.at;
  const frames = next.frames - prev.frames;
  if (elapsed <= 0 || frames < 0) return undefined;
  return Math.round(frames / (elapsed / 1000));
}
