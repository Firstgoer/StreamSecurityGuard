import type { HlsConfig, Loader, LoaderContext } from 'hls.js';
import type { PlayerLoadOptions } from '../shared/types';

/** Seconds behind the live edge that low latency aims for (Twitch segments are 2 s). */
export const LOW_LATENCY_SYNC_S = 3;
/** Fastest playback hls.js may use to catch up in low latency: a 10 % speed-up is hard to notice. */
export const LOW_LATENCY_MAX_RATE = 1.1;
/** Fastest catch-up playback in normal mode: gentler, it only undoes drift after stalls. */
export const NORMAL_MAX_RATE = 1.05;

type LoaderClass = new (config: HlsConfig) => Loader<LoaderContext>;

/** hls.js's `maxLiveSyncPlaybackRate` for these settings; 1 (hls.js's default) means no catch-up. */
export function catchUpRate({ lowLatency, catchUp }: PlayerLoadOptions): number {
  if (!catchUp) return 1;
  return lowLatency ? LOW_LATENCY_MAX_RATE : NORMAL_MAX_RATE;
}

/**
 * hls.js options for one player. With catch-up on, playback that fell behind its target distance
 * from the live edge (after stalls) plays slightly faster until it is back, never seeks:
 * liveMaxLatencyDuration(Count) stays unset, so hls.js never jumps forward. Off: rate 1, no catch-up.
 * - Normal: hls.js's default target (3 target durations behind live), catch-up up to NORMAL_MAX_RATE.
 * - Low latency: LOW_LATENCY_SYNC_S behind live, catch-up up to LOW_LATENCY_MAX_RATE.
 * hls.js only adjusts the rate with `lowLatencyMode` on (its default; always set here so it cannot
 * silently change and so turning catch-up on while playing works). Twitch marks upcoming segments
 * with #EXT-X-TWITCH-PREFETCH, not LL-HLS parts, so lowLatencyMode changes nothing else. After a
 * stall hls.js adds 1 s to the target (up to one target duration), so a tight target backs off.
 */
export function hlsConfig(options: PlayerLoadOptions, loader: LoaderClass): Partial<HlsConfig> {
  const config: Partial<HlsConfig> = {
    enableWorker: false,
    loader,
    lowLatencyMode: true,
    maxLiveSyncPlaybackRate: catchUpRate(options),
  };
  if (options.lowLatency) config.liveSyncDuration = LOW_LATENCY_SYNC_S;
  return config;
}
