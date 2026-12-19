/**
 * How far behind the broadcast the picture is, in seconds (two decimals), or null when unknown.
 *
 * Twitch stamps every segment with the wall-clock time it received it (EXT-X-PROGRAM-DATE-TIME,
 * equal to `ingest_r` in the segment's `ld_lat_data` tag), and hls.js turns that into
 * `playingDate`, the time of the frame on screen. "Now minus that" is the delay since Twitch got
 * the video. `nowMs` must be the real time: pass Date.now() corrected by `ClockOffset`, because a
 * computer clock that runs a few seconds slow would make the delay read low by that much.
 * `broadcasterLagMs` (from `broadcasterLagMs()`, when the stream carries the broadcaster's own
 * time) adds the part before Twitch: the streamer's encoding and upload.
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
  broadcasterLagMs: number | null = null,
): number | null {
  const round = (s: number) => Math.round(s * 100) / 100;
  const dateMs = playingDate?.getTime();
  if (dateMs != null && isFinite(dateMs) && dateMs > 0) {
    const delay = (nowMs - dateMs + (broadcasterLagMs ?? 0)) / 1000;
    // A clock slightly ahead of Twitch's can make it slightly negative: that is live.
    return delay < 0 ? 0 : round(delay);
  }
  if (liveSyncPosition == null || !isFinite(liveSyncPosition) || !isFinite(currentTime)) return null;
  const delay = liveSyncPosition - currentTime;
  return delay >= 0 ? round(delay) : null;
}

/**
 * Twitch's server time from a media playlist, in ms: the newest `X-SERVER-TIME` (seconds) among
 * its `playlist-creation` EXT-X-DATERANGEs. It is when Twitch created the playlist session, and
 * repeats unchanged on every refresh of the same URL: only the first response carrying a new
 * value is a clock sample (the player checks that). Null when absent.
 */
export function playlistServerTimeMs(playlist: string): number | null {
  let newest = 0;
  for (const m of playlist.matchAll(/X-SERVER-TIME="(\d+(?:\.\d+)?)"/g)) {
    const ms = Number(m[1]) * 1000;
    if (isFinite(ms) && ms > newest) newest = ms;
  }
  return newest > 0 ? newest : null;
}

/**
 * How far the computer's clock is from Twitch's, from playlist server times. Each sample is
 * server time minus the local time halfway through the request that first carried it (one per
 * stream start or refresh); the offset is the median of the last few samples, so one slow
 * request does not move it. Twitch writes the time when it
 * creates the playlist, a few hundred ms before sending it, so the offset is accurate to about
 * half a second: plenty for a clock that is several seconds off, which is what it is for.
 */
/** A clock offset this small is left alone (see ClockOffset.ms). */
export const CLOCK_TOLERANCE_MS = 1000;

export class ClockOffset {
  private samples: number[] = [];
  constructor(private readonly keep = 5) {}

  add(serverMs: number, requestStartMs: number, requestEndMs: number): void {
    const sample = serverMs - (requestStartMs + requestEndMs) / 2;
    if (!isFinite(sample)) return;
    this.samples.push(sample);
    if (this.samples.length > this.keep) this.samples.shift();
  }

  /**
   * ms to add to Date.now() to get Twitch's time; 0 before the first sample, and 0 while the
   * clock is within CLOCK_TOLERANCE_MS: the server time is written ~0.5 s before the playlist is
   * sent, so a correct clock would otherwise be "corrected" by that much.
   */
  get ms(): number {
    if (this.samples.length === 0) return 0;
    const sorted = [...this.samples].sort((a, b) => a - b);
    const mid = sorted.length >> 1;
    const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    return Math.abs(median) > CLOCK_TOLERANCE_MS ? median : 0;
  }

  reset(): void { this.samples = []; }
}

/** The part of a segment to search for Twitch's `ld_lat_data` tag (it comes first). */
export const LATENCY_TAG_SCAN_BYTES = 8192;

/**
 * Time between the broadcaster and Twitch for one segment, in ms, from its `ld_lat_data` ID3 tag:
 * `ingest_r - broadc_s`. Null when the streamer's software does not send its own time
 * (`broadc_s` 0, as with OBS) or the tag is missing or implausible (over 2 minutes or negative).
 */
export function broadcasterLagMs(segment: ArrayBuffer): number | null {
  const head = new TextDecoder('latin1').decode(segment.slice(0, LATENCY_TAG_SCAN_BYTES));
  const m = /\{"cmd":"ld_lat_data"[^}]*\}/.exec(head);
  if (!m) return null;
  let tag: { broadc_s?: unknown; ingest_r?: unknown };
  try { tag = JSON.parse(m[0]); } catch { return null; }
  const broadcaster = Number(tag.broadc_s);
  const ingest = Number(tag.ingest_r);
  if (!(broadcaster > 0) || !(ingest > 0)) return null;
  const lag = ingest - broadcaster;
  return lag >= 0 && lag <= 120_000 ? lag : null;
}
