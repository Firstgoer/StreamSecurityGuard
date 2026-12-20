import '../shared/renderer-logger';
// eslint-disable-next-line import/no-named-as-default
import Hls, { type Loader, type LoaderContext, type LoaderCallbacks, type LoaderConfiguration, type LoaderStats } from 'hls.js';
import { HlsRecoveryPolicy } from './hls-recovery';
import { computeDelay, playlistServerTimeMs, broadcasterLagMs, ClockOffset } from './delay';
import { hlsConfig, catchUpRate, nextPlaybackRate } from './hls-config';
import { computeFps, type FrameSample } from './fps';
import { AudioFader } from './audio-fade';
import { FrozenDetector } from './frozen';
import { planQuality, qualityChangeAction, resizeAction, levelName, levelNames, portraitLevelsToDrop, floorLevel, floorBitrate, type LevelAction, type LevelPlan, type Viewport } from './levels';
import type { HlsFetchResult, MinAutoQuality, PlayerLoadOptions, Quality, StreamStats } from '../shared/types';
// hls.js exports `Events` and `isSupported` as ES named exports in its .mjs
// build, but webpack here resolves the CJS `main` (./dist/hls.js) where they
// are not reachable that way — they come through as `undefined`. Access them
// via the Hls class statics, which are always defined.
// eslint-disable-next-line import/no-named-as-default-member
const Events = Hls.Events;
// eslint-disable-next-line import/no-named-as-default-member
const isSupported = () => Hls.isSupported();

interface StreamAPI {
  onLoad:   (cb: (url: string, options: PlayerLoadOptions) => void) => void;
  onMute:   (cb: (muted: boolean, fade: boolean) => void) => void;
  onPause:  (cb: () => void) => void;
  onResume: (cb: () => void) => void;
  onVolume: (cb: (volume: number) => void) => void;
  onStatsEnabled: (cb: (enabled: boolean) => void) => void;
  onCatchUp: (cb: (enabled: boolean) => void) => void;
  onMinAutoQuality: (cb: (min: MinAutoQuality) => void) => void;
  onSetQuality: (cb: (quality: Quality) => void) => void;
  reportDelay:  (delay: number) => void;
  reportStatus: (status: string) => void;
  reportStats:  (stats: StreamStats) => void;
  reportLevels: (names: string[]) => void;
  reportLevel:  (name: string | null) => void;
  reportFrozen: (frozen: boolean) => void;
  fetchHls: (url: string, requestId: number) => Promise<HlsFetchResult>;
  abortHls: (requestId: number) => void;
}

declare const window: Window & { streamAPI: StreamAPI };

let nextRequestId = 1;

// Custom hls.js loader: routes all requests through main process IPC to
// avoid CORS restrictions in the Electron renderer. Main gives up on a stalled
// request after 15 s of silence; on top of that the loader keeps hls.js's own
// load timeout (calls onTimeout so hls.js retries) and passes abort() to main.
// The computer clock's offset from Twitch's (from playlist server times) and, for streams that
// carry the broadcaster's own time, the streamer-to-Twitch lag: both feed the delay (delay.ts).
const clock = new ClockOffset();
let lastBroadcasterLagMs: number | null = null;
// Server times already sampled. Each rendition's playlist has its own, repeated on every refresh,
// and switching back to a rendition brings its old one again: that is not a new sample.
const seenServerTimes = new Set<number>();

/** Read the timing data Twitch puts in playlists and segments as they arrive. */
function noteTimestamps(context: LoaderContext, buffer: ArrayBuffer, startedAt: number, endedAt: number) {
  if (context.responseType === 'arraybuffer') {
    const lag = broadcasterLagMs(buffer);
    if (lag != null) lastBroadcasterLagMs = lag;
    return;
  }
  // The server time is the playlist session's creation time and repeats on every refresh, so
  // only the first response that carries a new one is a valid clock sample.
  const serverMs = playlistServerTimeMs(new TextDecoder().decode(buffer));
  if (serverMs != null && !seenServerTimes.has(serverMs)) {
    if (seenServerTimes.size >= 64) seenServerTimes.clear();
    seenServerTimes.add(serverMs);
    clock.add(serverMs, startedAt, endedAt);
  }
}

class IpcLoader implements Loader<LoaderContext> {
  context: LoaderContext | null = null;
  stats: LoaderStats = {
    aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0,
    bwEstimate: 0, loading: { start: 0, first: 0, end: 0 },
    parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 },
  };
  private requestId = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  getResponseHeader(_name: string): string | null { return null; }

  load(context: LoaderContext, config: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>): void {
    this.context = context;
    this.stats.loading.start = performance.now();
    const id = nextRequestId++;
    this.requestId = id;
    const current = () => this.requestId === id;

    const policy = config.loadPolicy;
    const timeoutMs = policy ? policy.maxLoadTimeMs : config.timeout;
    if (timeoutMs > 0 && isFinite(timeoutMs)) {
      this.timer = setTimeout(() => {
        if (!current()) return;
        this.cancel();
        callbacks.onTimeout(this.stats, context, null);
      }, timeoutMs);
    }

    const startedAt = Date.now();
    window.streamAPI.fetchHls(context.url, id).then(({ data: buffer, ttfbMs }: HlsFetchResult) => {
      if (!current()) return;
      this.finish();
      noteTimestamps(context, buffer, startedAt, Date.now());
      const now = performance.now();
      // The body arrives in one piece over IPC, so the first byte's time comes from main. hls.js
      // takes it off the download time for its bandwidth estimate: without it a small segment
      // reads as slow (all latency) or, with first == end, as impossibly fast.
      this.stats.loading.first = Math.min(now, this.stats.loading.start + Math.max(0, ttfbMs));
      this.stats.loading.end = now;
      this.stats.loaded = buffer.byteLength;
      this.stats.total = buffer.byteLength;
      const data = context.responseType === 'arraybuffer'
        ? buffer
        : new TextDecoder().decode(buffer);
      callbacks.onSuccess({ data, url: context.url }, this.stats, context, null);
    }).catch((err: Error) => {
      if (!current()) return;
      this.finish();
      console.warn('[player] ipc-error', err.message);
      callbacks.onError({ code: 0, text: err.message }, context, null, this.stats);
    });
  }

  /** The request settled: stop the timer and forget it. */
  private finish(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.requestId = 0;
  }

  /** Drop the in-flight request, if any, and tell main to destroy it. */
  private cancel(): void {
    const id = this.requestId;
    this.finish();
    if (id) window.streamAPI.abortHls(id);
  }

  abort(): void { this.cancel(); this.stats.aborted = true; }
  destroy(): void { this.cancel(); this.context = null; }
}

const video = document.getElementById('video') as HTMLVideoElement;
let hls: Hls | null = null;
let delayInterval: ReturnType<typeof setInterval> | null = null;
let statsInterval: ReturnType<typeof setInterval> | null = null;
// Paused by main (the user or edit mode): a recovered player must not start playing by itself.
let pausedByMain = false;
// How the current stream plays (from PLAYER_LOAD; catchUp also from PLAYER_CATCH_UP,
// minAutoQuality also from PLAYER_MIN_AUTO_QUALITY).
const tuning: PlayerLoadOptions = { lowLatency: false, catchUp: true };
// The previous frame-counter reading, for fps; null right after a (re)start.
let lastFrames: FrameSample | null = null;
// How the current quality maps onto the levels (levels.ts); null until the manifest is parsed or
// for a single-rendition playlist. Recomputed when the tile changes size or the quality changes.
let plan: LevelPlan | null = null;
// When the tile last grew and which level it should reach, to log how long the switch took.
let growth: { at: number; level: number } | null = null;
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
// Mute and volume, with single mode's short fade when the sound moves to another stream.
const fader = new AudioFader(video);
// Frozen-picture check: the frame counter, read with every delay sample (every 2 s) while playing.
const frozen = new FrozenDetector();
// The rendition last reported as on screen, so it is sent only on change.
let reportedLevel: string | null = null;

function viewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 };
}

/** The quality's plan for the current tile size and floor (levels.ts). */
function currentPlan(quality: Quality): LevelPlan | null {
  return hls ? planQuality(quality, hls.levels, viewport(), tuning.minAutoQuality) : null;
}

/** Keep hls.js's own ABR above the Lowest auto quality floor (0: no floor). */
function applyFloor() {
  if (!hls) return;
  // hls.config is typed read-only, but hls.js reads minAutoBitrate live (its minAutoLevel getter).
  (hls.config as { minAutoBitrate: number }).minAutoBitrate = floorBitrate(hls.levels, floorLevel(hls.levels, tuning.minAutoQuality));
}

function describeLevel(index: number): string {
  const level = hls && index >= 0 ? hls.levels[index] : undefined;
  return level ? levelName(level) : String(index);
}

/** Tell hls.js what levels.ts decided (see LevelAction for what each call does). */
function applyLevelAction(action: LevelAction) {
  if (!hls || action.kind === 'none') return;
  if (action.kind === 'pin') {
    hls.nextLevel = action.level;
    return;
  }
  hls.autoLevelCapping = action.cap;
  if (action.force !== null) {
    hls.nextAutoLevel = action.force;
    hls.nextLevel = -1;
  } else if (!hls.autoLevelEnabled) {
    hls.loadLevel = -1;
  }
}

/** The manifest is parsed: report the renditions and set the start level for the quality. */
function onLevelsParsed() {
  if (!hls || !tuning.master || hls.levels.length === 0) return;
  // A vertical (phone-format) copy next to the normal stream must never be picked: drop it.
  const portrait = portraitLevelsToDrop(hls.levels);
  if (portrait.length > 0) {
    for (const i of portrait) hls.removeLevel(i);
    console.log(`[player] dropped ${portrait.length} vertical rendition(s)`);
  }
  window.streamAPI.reportLevels(levelNames(hls.levels));
  applyFloor();
  plan = planQuality(tuning.quality ?? 'best', hls.levels, viewport(), tuning.minAutoQuality);
  if (plan.kind === 'pinned') {
    if (plan.level >= 0) hls.loadLevel = plan.level;
  } else {
    // Start at the level the tile calls for, not hls.js's guess from a default 500 kbps estimate
    // (which starts on the lowest renditions and climbs one fragment at a time).
    hls.autoLevelCapping = plan.cap;
    if (plan.target >= 0) hls.startLevel = plan.target;
  }
  console.log(`[player] ${tuning.quality ?? 'best'}: starting at ${describeLevel(plan.kind === 'pinned' ? plan.level : plan.target)}`);
}

/** The user picked another quality: switch in place (main sends PLAYER_SET_QUALITY, no reload). */
function setQuality(quality: Quality) {
  tuning.quality = quality;
  if (!hls || !plan) return;
  plan = currentPlan(quality);
  if (!plan) return;
  const action = qualityChangeAction(plan, hls.loadLevel);
  console.log(`[player] quality ${quality}: ${action.kind === 'pin' ? `pinned to ${describeLevel(action.level)}` : action.kind === 'abr' && action.force !== null ? `auto, switching to ${describeLevel(action.force)} now` : 'auto'}`);
  applyLevelAction(action);
}

/** The view (tile) changed size: a growing tile jumps to the level that fills it (levels.ts). */
function onResize() {
  if (!hls || !plan) return;
  const next = planQuality(tuning.quality ?? 'best', hls.levels, viewport(), tuning.minAutoQuality);
  const action = resizeAction(plan, next, hls.loadLevel);
  plan = next;
  if (action.kind === 'abr' && action.force !== null) {
    growth = { at: performance.now(), level: action.force };
    const { width, height, dpr } = viewport();
    console.log(`[player] tile grew to ${width}x${height}@${dpr}x: switching from ${describeLevel(hls.loadLevel)} to ${describeLevel(action.force)}`);
  }
  applyLevelAction(action);
}

window.addEventListener('resize', () => {
  // Layout changes arrive as a burst of bounds updates: act on where the tile ends up.
  if (resizeTimer) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { resizeTimer = null; onResize(); }, 100);
});

/** After hls.js recovered from a fatal error, play again once media is ready (unless paused). */
function playWhenReady() {
  video.addEventListener('canplay', () => {
    if (!hls || pausedByMain) return;
    video.play().catch((e: DOMException) => console.warn('[player] play after recovery rejected:', e.name, e.message));
  }, { once: true });
}

function sampleStats() {
  if (!hls || !video) return;
  const level = hls.currentLevel;
  const hlsLevel = level >= 0 ? hls.levels[level] : null;
  const width = (hlsLevel?.width || video.videoWidth) ?? 0;
  const height = (hlsLevel?.height || video.videoHeight) ?? 0;
  // bufferLength: seconds of media buffered ahead — low value means stream is struggling.
  // droppedVideoFrames from the browser API is unreliable for MSE/HLS.js: it counts every
  // SourceBuffer trim and quality-switch flush as a "drop", producing large numbers with no
  // visible stutter.
  const bufferLength = Math.round((hls.mainForwardBufferInfo?.len ?? 0) * 10) / 10;
  const bandwidth = Math.round(hls.bandwidthEstimate / 1000); // kbps
  // Frames actually rendered since the last sample (totalVideoFrames counts presented frames).
  const sample = { frames: video.getVideoPlaybackQuality().totalVideoFrames, at: performance.now() };
  const fps = computeFps(lastFrames, sample);
  lastFrames = sample;
  window.streamAPI.reportStats({ width, height, bufferLength, bandwidth, ...(fps === undefined ? {} : { fps }) });
}

function sampleDelay() {
  if (!hls || !video) return;
  const delay = computeDelay(Date.now() + clock.ms, hls.playingDate, hls.liveSyncPosition, video.currentTime, lastBroadcasterLagMs);
  if (delay != null) window.streamAPI.reportDelay(delay);
  applyCatchUp();
  sampleFrozen();
}

/** Report a picture that stopped while it should be playing (or that moves again). */
function sampleFrozen() {
  const active = !!hls && !video.paused && !pausedByMain && document.visibilityState === 'visible';
  const frames = typeof video.getVideoPlaybackQuality === 'function' ? video.getVideoPlaybackQuality().totalVideoFrames : null;
  const change = frozen.sample(frames, performance.now(), active);
  if (change !== null) {
    if (change) console.warn('[player] picture frozen: no new frame for 10 s');
    window.streamAPI.reportFrozen(change);
  }
}

/** Speed up a little while behind the target distance from live (see nextPlaybackRate). */
function applyCatchUp() {
  if (!hls || video.paused) return;
  const rate = nextPlaybackRate({
    latency: hls.latency,
    target: hls.targetLatency,
    forwardBuffer: hls.mainForwardBufferInfo?.len ?? 0,
    current: video.playbackRate,
    maxRate: catchUpRate(tuning),
  });
  if (video.playbackRate !== rate) video.playbackRate = rate;
}

function stopHls() {
  if (delayInterval) { clearInterval(delayInterval); delayInterval = null; }
  if (statsInterval) { clearInterval(statsInterval); statsInterval = null; }
  if (hls) { hls.destroy(); hls = null; }
  plan = null;
  growth = null;
  lastFrames = null;
  lastBroadcasterLagMs = null;
  reportedLevel = null;
  if (frozen.reset() !== null) window.streamAPI.reportFrozen(false);
  video.src = '';
  document.body.classList.remove('offline');
}

function loadUrl(url: string, options?: PlayerLoadOptions) {
  stopHls();
  video.style.filter = '';
  window.streamAPI.reportStatus('loading');
  console.log('[player] loading');

  if (isSupported()) {
    if (options) Object.assign(tuning, options, { quality: options.quality ?? 'best', master: options.master ?? false });
    hls = new Hls(hlsConfig(tuning, IpcLoader));

    // Register listeners BEFORE loadSource/attachMedia so we don't miss
    // events fired during the bootstrap chain.
    const recovery = new HlsRecoveryPolicy();
    hls.on(Events.MANIFEST_PARSED, () => { fader.setMuted(true); onLevelsParsed(); });
    hls.on(Events.LEVEL_SWITCHED, (_e, data) => {
      // The picture on screen changed rendition (logged with how long a tile's growth took).
      const took = growth && data.level >= growth.level ? ` (${((performance.now() - growth.at) / 1000).toFixed(1)} s after the tile grew)` : '';
      if (took) growth = null;
      const name = describeLevel(data.level);
      console.log(`[player] showing ${name}${took}`);
      if (tuning.master && name !== reportedLevel) {
        reportedLevel = name;
        window.streamAPI.reportLevel(name);
      }
    });
    // Media is flowing again: an earlier recovery worked.
    hls.on(Events.FRAG_BUFFERED, () => recovery.reset());
    hls.on(Events.ERROR, (_e, data) => {
      console.warn('[player] hls error:', data.type, data.details, 'fatal:', data.fatal);
      if (!data.fatal || !hls) return;
      const action = recovery.onFatal(data.type);
      if (action === 'recover-media') {
        console.warn('[player] recovering from media error');
        hls.recoverMediaError();
        playWhenReady();
      } else if (action === 'restart-load') {
        console.warn('[player] restarting load after network error');
        hls.startLoad();
        playWhenReady();
      } else {
        // Out of recovery attempts: main re-resolves the stream with backoff (stream-recovery.ts).
        document.body.classList.add('offline');
        window.streamAPI.reportStatus('network_error');
        stopHls();
      }
    });

    // Wait for canplay (first segment buffered) rather than MANIFEST_PARSED —
    // calling play() too early causes AbortError when MSE is still initialising.
    video.addEventListener('canplay', () => {
      if (!hls) return;
      video.play()
        .then(() => {
          console.log('[player] playing');
          window.streamAPI.reportStatus('playing');
          delayInterval = setInterval(sampleDelay, 2000);
        })
        .catch((e: DOMException) => console.warn('[player] play rejected:', e.name, e.message));
    }, { once: true });

    hls.loadSource(url);
    hls.attachMedia(video);
  } else {
    console.error('[player] no HLS support');
  }
}

window.streamAPI.onLoad(loadUrl);
window.streamAPI.onMute((muted, fade) => fader.setMuted(muted, fade));
window.streamAPI.onVolume((volume) => fader.setVolume(volume));
window.streamAPI.onPause(() => { pausedByMain = true; video.pause(); video.style.filter = 'blur(10px)'; });
window.streamAPI.onResume(() => {
  pausedByMain = false;
  video.style.filter = '';
  if (video.src) video.play().catch((err: unknown) => { console.error('[player] resume failed:', err); });
});
window.streamAPI.onSetQuality(setQuality);
window.streamAPI.onCatchUp((enabled) => {
  tuning.catchUp = enabled;
  // Takes effect at the next delay sample (every 2 s); turning it off stops a speed-up at once.
  if (!enabled && video.playbackRate > 1) video.playbackRate = 1;
});
window.streamAPI.onMinAutoQuality((min: MinAutoQuality) => {
  tuning.minAutoQuality = min;
  if (!hls || !plan) return;
  // Applies at once: a tile below the new floor switches up at the next fragment.
  applyFloor();
  const quality = tuning.quality ?? 'best';
  if (quality === 'auto' || quality === 'match') {
    console.log(`[player] lowest auto quality ${min}`);
    setQuality(quality);
  }
});
window.streamAPI.onStatsEnabled((enabled) => {
  if (enabled) {
    if (!statsInterval) { lastFrames = null; statsInterval = setInterval(sampleStats, 2000); }
  } else {
    if (statsInterval) { clearInterval(statsInterval); statsInterval = null; }
  }
});

// Read by the packaged-build smoke test (src/main/smoke-test.ts): the script ran to the end.
document.documentElement.dataset.playerReady = '1';
