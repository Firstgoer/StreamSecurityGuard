import type { HlsConfig, Loader, LoaderContext } from 'hls.js';

/** Seconds behind the live edge that low latency aims for (Twitch segments are 2 s). */
export const LOW_LATENCY_SYNC_S = 3;
/** Fastest playback hls.js may use to catch up to that target: a 10 % speed-up is hard to notice. */
export const LOW_LATENCY_MAX_RATE = 1.1;

type LoaderClass = new (config: HlsConfig) => Loader<LoaderContext>;

/**
 * hls.js options for one player. Normal mode is hls.js's defaults (3 target durations behind
 * live, no catch-up). Low latency starts LOW_LATENCY_SYNC_S behind the live edge and, when it
 * drifts back, speeds playback up to LOW_LATENCY_MAX_RATE until it is there again, instead of
 * seeking. hls.js only adjusts the rate with `lowLatencyMode` on (its default, set here so it
 * cannot silently change). Twitch marks upcoming segments with #EXT-X-TWITCH-PREFETCH, not LL-HLS
 * parts, so lowLatencyMode itself changes nothing else. After a stall hls.js adds 1 s to the
 * target (up to one target duration), so a tight target backs off on a weak connection.
 */
export function hlsConfig(lowLatency: boolean, loader: LoaderClass): Partial<HlsConfig> {
  const base: Partial<HlsConfig> = { enableWorker: false, loader };
  if (!lowLatency) return base;
  return {
    ...base,
    lowLatencyMode: true,
    liveSyncDuration: LOW_LATENCY_SYNC_S,
    maxLiveSyncPlaybackRate: LOW_LATENCY_MAX_RATE,
  };
}
