import {
  hlsConfig, catchUpRate, LOW_LATENCY_SYNC_S, LOW_LATENCY_MAX_RATE, NORMAL_MAX_RATE,
} from '../../src/stream-view/hls-config';

class FakeLoader {}
const loader = FakeLoader as never;

describe('hlsConfig', () => {
  it('normal mode keeps hls.js\'s default distance from live and catches up gently', () => {
    expect(hlsConfig({ lowLatency: false, catchUp: true }, loader)).toEqual({
      enableWorker: false,
      loader,
      lowLatencyMode: true,
      maxLiveSyncPlaybackRate: NORMAL_MAX_RATE,
    });
    expect(NORMAL_MAX_RATE).toBeGreaterThan(1);
    expect(NORMAL_MAX_RATE).toBeLessThan(LOW_LATENCY_MAX_RATE);
  });

  it('low latency sits a few seconds behind live and catches up a bit faster', () => {
    expect(hlsConfig({ lowLatency: true, catchUp: true }, loader)).toEqual({
      enableWorker: false,
      loader,
      lowLatencyMode: true,
      liveSyncDuration: LOW_LATENCY_SYNC_S,
      maxLiveSyncPlaybackRate: LOW_LATENCY_MAX_RATE,
    });
    expect(LOW_LATENCY_SYNC_S).toBeLessThan(6);
    expect(LOW_LATENCY_MAX_RATE).toBeLessThanOrEqual(1.25);
  });

  it('catch-up off keeps rate 1 (hls.js default, no catch-up) in both modes', () => {
    expect(hlsConfig({ lowLatency: false, catchUp: false }, loader).maxLiveSyncPlaybackRate).toBe(1);
    const ll = hlsConfig({ lowLatency: true, catchUp: false }, loader);
    expect(ll.maxLiveSyncPlaybackRate).toBe(1);
    expect(ll.liveSyncDuration).toBe(LOW_LATENCY_SYNC_S);
  });

  it.each([
    { lowLatency: false, catchUp: true }, { lowLatency: true, catchUp: true },
    { lowLatency: false, catchUp: false }, { lowLatency: true, catchUp: false },
  ])('never seeks, never mixes count/seconds options, lowLatencyMode on (%o)', (opts) => {
    const cfg = hlsConfig(opts, loader);
    // A max latency would make hls.js jump forward; mixing the option kinds makes it throw.
    expect(cfg.liveMaxLatencyDuration).toBeUndefined();
    expect(cfg.liveMaxLatencyDurationCount).toBeUndefined();
    expect(cfg.liveSyncDurationCount).toBeUndefined();
    // hls.js 1.7's rate catch-up only runs with lowLatencyMode on (also when turned on later).
    expect(cfg.lowLatencyMode).toBe(true);
  });
});

describe('catchUpRate', () => {
  it('is 1.05 normal, 1.1 low latency, 1 when off', () => {
    expect(catchUpRate({ lowLatency: false, catchUp: true })).toBe(1.05);
    expect(catchUpRate({ lowLatency: true, catchUp: true })).toBe(1.1);
    expect(catchUpRate({ lowLatency: false, catchUp: false })).toBe(1);
    expect(catchUpRate({ lowLatency: true, catchUp: false })).toBe(1);
  });
});
