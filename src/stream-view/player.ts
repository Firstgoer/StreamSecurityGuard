import '../shared/renderer-logger';
// eslint-disable-next-line import/no-named-as-default
import Hls, { type Loader, type LoaderContext, type LoaderCallbacks, type LoaderConfiguration, type LoaderStats } from 'hls.js';
import { HlsRecoveryPolicy } from './hls-recovery';
import { computeDelay, playlistServerTimeMs, broadcasterLagMs, ClockOffset } from './delay';
import { hlsConfig, catchUpRate, nextPlaybackRate } from './hls-config';
import { computeFps, type FrameSample } from './fps';
import type { PlayerLoadOptions, StreamStats } from '../shared/types';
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
  onMute:   (cb: (muted: boolean) => void) => void;
  onPause:  (cb: () => void) => void;
  onResume: (cb: () => void) => void;
  onVolume: (cb: (volume: number) => void) => void;
  onStatsEnabled: (cb: (enabled: boolean) => void) => void;
  onCatchUp: (cb: (enabled: boolean) => void) => void;
  reportDelay:  (delay: number) => void;
  reportStatus: (status: string) => void;
  reportStats:  (stats: StreamStats) => void;
  fetchHls: (url: string, requestId: number) => Promise<ArrayBuffer>;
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
let lastServerTimeMs: number | null = null;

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
  if (serverMs != null && serverMs !== lastServerTimeMs) {
    lastServerTimeMs = serverMs;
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
    window.streamAPI.fetchHls(context.url, id).then((buffer: ArrayBuffer) => {
      if (!current()) return;
      this.finish();
      noteTimestamps(context, buffer, startedAt, Date.now());
      const now = performance.now();
      this.stats.loading.first = now;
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
// How the current stream plays (from PLAYER_LOAD; catchUp also from PLAYER_CATCH_UP).
const tuning: PlayerLoadOptions = { lowLatency: false, catchUp: true };
// The previous frame-counter reading, for fps; null right after a (re)start.
let lastFrames: FrameSample | null = null;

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
  lastFrames = null;
  lastBroadcasterLagMs = null;
  video.src = '';
  document.body.classList.remove('offline');
}

function loadUrl(url: string, options?: PlayerLoadOptions) {
  stopHls();
  video.style.filter = '';
  window.streamAPI.reportStatus('loading');
  console.log('[player] loading');

  if (isSupported()) {
    if (options) Object.assign(tuning, options);
    hls = new Hls(hlsConfig(tuning, IpcLoader));

    // Register listeners BEFORE loadSource/attachMedia so we don't miss
    // events fired during the bootstrap chain.
    const recovery = new HlsRecoveryPolicy();
    hls.on(Events.MANIFEST_PARSED, () => { video.muted = true; });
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
window.streamAPI.onMute((muted) => { video.muted = muted; });
window.streamAPI.onVolume((volume) => { video.volume = volume; });
window.streamAPI.onPause(() => { pausedByMain = true; video.pause(); video.style.filter = 'blur(10px)'; });
window.streamAPI.onResume(() => {
  pausedByMain = false;
  video.style.filter = '';
  if (video.src) video.play().catch((err: unknown) => { console.error('[player] resume failed:', err); });
});
window.streamAPI.onCatchUp((enabled) => {
  tuning.catchUp = enabled;
  // Takes effect at the next delay sample (every 2 s); turning it off stops a speed-up at once.
  if (!enabled && video.playbackRate > 1) video.playbackRate = 1;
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
