import Hls from 'hls.js';

interface StreamAPI {
  onLoad:   (cb: (url: string) => void) => void;
  onMute:   (cb: (muted: boolean) => void) => void;
  onPause:  (cb: () => void) => void;
  onResume: (cb: () => void) => void;
  onStop:   (cb: () => void) => void;
  reportDelay:  (delay: number) => void;
  reportStatus: (status: string) => void;
}

declare const window: Window & { streamAPI: StreamAPI };

const video = document.getElementById('video') as HTMLVideoElement;
let hls: Hls | null = null;
let delayInterval: ReturnType<typeof setInterval> | null = null;

function sampleDelay() {
  if (!hls || !video) return;
  // hls.latency is available in low-latency mode; fall back to liveSyncPosition delta
  const liveSync = (hls as Hls & { liveSyncPosition?: number }).liveSyncPosition;
  if (liveSync == null || !isFinite(liveSync) || !isFinite(video.currentTime)) return;
  const delay = Math.round(liveSync - video.currentTime);
  if (delay >= 0) window.streamAPI.reportDelay(delay);
}

function stopHls() {
  if (delayInterval) { clearInterval(delayInterval); delayInterval = null; }
  if (hls) { hls.destroy(); hls = null; }
  video.src = '';
  document.body.classList.remove('offline');
}

function loadUrl(url: string) {
  stopHls();
  window.streamAPI.reportStatus('loading');

  if (Hls.isSupported()) {
    hls = new Hls({ enableWorker: true });
    hls.loadSource(url);
    hls.attachMedia(video);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      video.play().catch(() => {});
      window.streamAPI.reportStatus('playing');
      delayInterval = setInterval(sampleDelay, 2000);
    });

    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) {
        document.body.classList.add('offline');
        window.streamAPI.reportStatus('offline');
        stopHls();
      }
    });
  } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
    // Safari native HLS fallback
    video.src = url;
    video.play().catch(() => {});
    window.streamAPI.reportStatus('playing');
    delayInterval = setInterval(sampleDelay, 2000);
  }
}

window.streamAPI.onLoad(loadUrl);
window.streamAPI.onMute((muted) => { video.muted = muted; });
window.streamAPI.onPause(() => { video.pause(); });
window.streamAPI.onResume(() => { if (video.src) video.play().catch(() => {}); });
window.streamAPI.onStop(stopHls);
