/** A playing stream further behind live than this (seconds) gets the amber "behind live" icon. */
export const BEHIND_LIVE_SHOW_S = 30;
/** ...which stays until the delay is back under this, so a delay hovering near 30 s does not flicker. */
export const BEHIND_LIVE_HIDE_S = 25;

/** Whether the tile is "far behind live" after a new delay report, given whether it was before. */
export function nextBehindLive(delay: number | null, wasBehind: boolean): boolean {
  if (delay === null || !isFinite(delay)) return false;
  return wasBehind ? delay >= BEHIND_LIVE_HIDE_S : delay > BEHIND_LIVE_SHOW_S;
}
