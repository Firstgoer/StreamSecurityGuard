/**
 * How far behind the broadcast the picture is, in seconds (two decimals), or null when unknown.
 *
 * Twitch stamps every segment with its wall-clock time (EXT-X-PROGRAM-DATE-TIME), and hls.js
 * turns that into `playingDate`, the time of the frame on screen. "Now minus that" is the real
 * delay: it includes Twitch's own ingest/transcode lag and the player's buffer.
 *
 * Without a date (a playlist with no PROGRAM-DATE-TIME) it falls back to the distance from
 * hls.js's live sync point. That figure leaves out the sync point's own distance from the live
 * edge and Twitch's lag, so it reads several seconds low; it is only a fallback.
 */
export function computeDelay(
  nowMs: number,
  playingDate: Date | null | undefined,
  liveSyncPosition: number | null | undefined,
  currentTime: number,
): number | null {
  const round = (s: number) => Math.round(s * 100) / 100;
  const dateMs = playingDate?.getTime();
  if (dateMs != null && isFinite(dateMs) && dateMs > 0) {
    const delay = (nowMs - dateMs) / 1000;
    // A computer clock running ahead of Twitch's can make it slightly negative: that is live.
    return delay < 0 ? 0 : round(delay);
  }
  if (liveSyncPosition == null || !isFinite(liveSyncPosition) || !isFinite(currentTime)) return null;
  const delay = liveSyncPosition - currentTime;
  return delay >= 0 ? round(delay) : null;
}
