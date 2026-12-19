import { hlsConfig, LOW_LATENCY_SYNC_S, LOW_LATENCY_MAX_RATE } from '../../src/stream-view/hls-config';

class FakeLoader {}
const loader = FakeLoader as never;

describe('hlsConfig', () => {
  it('normal mode keeps hls.js defaults: only the worker and our loader', () => {
    expect(hlsConfig(false, loader)).toEqual({ enableWorker: false, loader });
  });

  it('low latency sits a few seconds behind live and catches up by playing slightly faster', () => {
    expect(hlsConfig(true, loader)).toEqual({
      enableWorker: false,
      loader,
      lowLatencyMode: true,
      liveSyncDuration: LOW_LATENCY_SYNC_S,
      maxLiveSyncPlaybackRate: LOW_LATENCY_MAX_RATE,
    });
    expect(LOW_LATENCY_SYNC_S).toBeLessThan(6);
    expect(LOW_LATENCY_MAX_RATE).toBeGreaterThan(1);
    expect(LOW_LATENCY_MAX_RATE).toBeLessThanOrEqual(1.25);
  });

  it('never mixes the duration-count options with the seconds ones (hls.js throws on that)', () => {
    const cfg = hlsConfig(true, loader);
    expect(cfg.liveSyncDurationCount).toBeUndefined();
    expect(cfg.liveMaxLatencyDurationCount).toBeUndefined();
    expect(cfg.liveMaxLatencyDuration).toBeUndefined();
  });
});
