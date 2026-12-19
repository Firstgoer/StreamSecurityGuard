import {
  hlsConfig, catchUpRate, nextPlaybackRate, LOW_LATENCY_SYNC_S, LOW_LATENCY_MAX_RATE, NORMAL_MAX_RATE,
  CATCH_UP_START_S, CATCH_UP_STOP_S, CATCH_UP_MIN_BUFFER_S,
} from '../../src/stream-view/hls-config';

class FakeLoader {}
const loader = FakeLoader as never;

describe('hlsConfig', () => {
  it('normal mode keeps hls.js\'s default distance from live; hls.js never changes the rate', () => {
    expect(hlsConfig({ lowLatency: false, catchUp: true }, loader)).toEqual({
      enableWorker: false,
      loader,
      lowLatencyMode: true,
      maxLiveSyncPlaybackRate: 1,
    });
    expect(NORMAL_MAX_RATE).toBeGreaterThan(1);
    expect(NORMAL_MAX_RATE).toBeLessThan(LOW_LATENCY_MAX_RATE);
  });

  it('low latency sits a few seconds behind live', () => {
    expect(hlsConfig({ lowLatency: true, catchUp: true }, loader)).toEqual({
      enableWorker: false,
      loader,
      lowLatencyMode: true,
      liveSyncDuration: LOW_LATENCY_SYNC_S,
      maxLiveSyncPlaybackRate: 1,
    });
    expect(LOW_LATENCY_SYNC_S).toBeLessThan(6);
    expect(LOW_LATENCY_MAX_RATE).toBeLessThanOrEqual(1.25);
  });

  it('catch-up off changes nothing in the hls.js config (the player applies the rate)', () => {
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
    expect(cfg.lowLatencyMode).toBe(true);
    // The app runs its own catch-up; hls.js's would give up beyond one target duration.
    expect(cfg.maxLiveSyncPlaybackRate).toBe(1);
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

describe('nextPlaybackRate', () => {
  const base = { latency: 20, target: 18, forwardBuffer: 5, current: 1, maxRate: 1.05 };

  it('speeds up when more than CATCH_UP_START_S behind the target', () => {
    expect(nextPlaybackRate({ ...base, latency: 18 + CATCH_UP_START_S + 0.1 })).toBe(1.05);
    expect(nextPlaybackRate({ ...base, latency: 18 + CATCH_UP_START_S - 0.1 })).toBe(1);
  });

  it('closes any gap, however far behind (hls.js gave up beyond one target duration)', () => {
    expect(nextPlaybackRate({ ...base, latency: 18 + 45 })).toBe(1.05);
  });

  it('keeps going until within CATCH_UP_STOP_S of the target (no flapping)', () => {
    expect(nextPlaybackRate({ ...base, current: 1.05, latency: 18 + 0.5 })).toBe(1.05);
    expect(nextPlaybackRate({ ...base, current: 1.05, latency: 18 + CATCH_UP_STOP_S - 0.05 })).toBe(1);
  });

  it('never speeds up with a nearly empty buffer', () => {
    expect(nextPlaybackRate({ ...base, latency: 40, forwardBuffer: CATCH_UP_MIN_BUFFER_S - 0.1 })).toBe(1);
  });

  it('stays at 1 when catch-up is off or latency is unknown', () => {
    expect(nextPlaybackRate({ ...base, latency: 40, maxRate: 1 })).toBe(1);
    expect(nextPlaybackRate({ ...base, latency: null })).toBe(1);
    expect(nextPlaybackRate({ ...base, target: null })).toBe(1);
    expect(nextPlaybackRate({ ...base, latency: NaN })).toBe(1);
  });

  it('uses the faster low-latency rate when given', () => {
    expect(nextPlaybackRate({ ...base, target: 3, latency: 10, maxRate: LOW_LATENCY_MAX_RATE })).toBe(1.1);
  });
});
