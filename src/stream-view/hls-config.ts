import type { HlsConfig, Loader, LoaderContext } from 'hls.js';
import type { PlayerLoadOptions } from '../shared/types';

/** Seconds behind the live edge that low latency aims for (Twitch segments are 2 s). */
export const LOW_LATENCY_SYNC_S = 3;
/** Fastest playback hls.js may use to catch up in low latency: a 10 % speed-up is hard to notice. */
export const LOW_LATENCY_MAX_RATE = 1.1;
/** Fastest catch-up playback in normal mode: gentler, it only undoes drift after stalls. */
export const NORMAL_MAX_RATE = 1.05;

type LoaderClass = new (config: HlsConfig) => Loader<LoaderContext>;

/** Fastest catch-up rate for these settings; 1 means no catch-up. */
export function catchUpRate({ lowLatency, catchUp }: PlayerLoadOptions): number {
  if (!catchUp) return 1;
  return lowLatency ? LOW_LATENCY_MAX_RATE : NORMAL_MAX_RATE;
}

/** Start catching up once this many seconds behind the target; stop within STOP_S of it. */
export const CATCH_UP_START_S = 1;
export const CATCH_UP_STOP_S = 0.25;
/** Never speed up with less than this much video buffered ahead: it would only cause a stall. */
export const CATCH_UP_MIN_BUFFER_S = 1;

/**
 * The playback rate the player should use now. The app runs its own catch-up instead of hls.js's:
 * hls.js only speeds up within about one target duration of its target and treats anything
 * further behind as deliberate DVR viewing, so it never closed the larger gaps (a resumed pause,
 * stalls adding up). Here any distance behind the target is closed at `maxRate`, with hysteresis
 * (start beyond CATCH_UP_START_S, stop within CATCH_UP_STOP_S) so the rate does not flap, and
 * never while the buffer is nearly empty. `latency` and `target` are hls.js's `latency` and
 * `targetLatency` (seconds behind the live edge); null when unknown.
 */
export function nextPlaybackRate(p: {
  latency: number | null; target: number | null; forwardBuffer: number; current: number; maxRate: number;
}): number {
  const { latency, target, forwardBuffer, current, maxRate } = p;
  if (maxRate <= 1 || latency == null || target == null || !isFinite(latency) || !isFinite(target)) return 1;
  if (forwardBuffer < CATCH_UP_MIN_BUFFER_S) return 1;
  const behind = latency - target;
  const catchingUp = current > 1;
  return behind > (catchingUp ? CATCH_UP_STOP_S : CATCH_UP_START_S) ? maxRate : 1;
}

/**
 * hls.js options for one player. Its own rate catch-up stays off (`maxLiveSyncPlaybackRate` 1:
 * hls.js then never touches playbackRate); the player applies `nextPlaybackRate` instead. Nothing
 * ever seeks: liveMaxLatencyDuration(Count) stays unset, so hls.js never jumps forward.
 * - Normal: hls.js's default target (3 target durations behind live; Twitch declares 6 s, so ~18 s).
 * - Low latency: LOW_LATENCY_SYNC_S behind live. After a stall hls.js adds 1 s to the target (up to
 *   one target duration), so a tight target backs off on a weak connection.
 * Twitch marks upcoming segments with #EXT-X-TWITCH-PREFETCH, not LL-HLS parts, so lowLatencyMode
 * (hls.js's default, set explicitly) changes nothing else.
 */
export function hlsConfig(options: PlayerLoadOptions, loader: LoaderClass): Partial<HlsConfig> {
  const config: Partial<HlsConfig> = {
    enableWorker: false,
    loader,
    lowLatencyMode: true,
    maxLiveSyncPlaybackRate: 1,
  };
  if (options.lowLatency) config.liveSyncDuration = LOW_LATENCY_SYNC_S;
  return config;
}
