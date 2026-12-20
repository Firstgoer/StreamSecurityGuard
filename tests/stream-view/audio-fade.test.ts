import { AudioFader, FADE_MS, type FadeClock } from '../../src/stream-view/audio-fade';

/** A clock the test moves by hand; `later` callbacks run when time passes them. */
function fakeClock() {
  let now = 0;
  let queue: { at: number; cb: () => void; id: number }[] = [];
  let nextId = 1;
  const clock: FadeClock = {
    now: () => now,
    later: (cb, ms) => { const id = nextId++; queue.push({ at: now + ms, cb, id }); return id; },
    cancel: (id) => { queue = queue.filter(q => q.id !== id); },
  };
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      queue.sort((a, b) => a.at - b.at);
      const next = queue[0];
      if (!next || next.at > end) break;
      queue.shift();
      now = next.at;
      next.cb();
    }
    now = end;
  };
  return { clock, advance, pending: () => queue.length };
}

describe('AudioFader', () => {
  it('plain mute and volume changes are instant', () => {
    const media = { muted: true, volume: 1 };
    const f = new AudioFader(media, fakeClock().clock);
    f.setVolume(0.4);
    expect(media.volume).toBe(0.4);
    f.setMuted(false);
    expect(media).toEqual({ muted: false, volume: 0.4 });
    f.setMuted(true);
    expect(media).toEqual({ muted: true, volume: 0.4 });
  });

  it('a faded unmute ramps from 0 up to the tile volume over FADE_MS', () => {
    const { clock, advance } = fakeClock();
    const media = { muted: true, volume: 0.5 };
    const f = new AudioFader(media, clock);
    f.setVolume(0.5);
    f.setMuted(false, true);
    expect(media).toEqual({ muted: false, volume: 0 });
    expect(f.fading).toBe(true);
    advance(FADE_MS / 2);
    expect(media.volume).toBeGreaterThan(0.2);
    expect(media.volume).toBeLessThan(0.3);
    advance(FADE_MS);
    expect(media.volume).toBe(0.5);
    expect(f.fading).toBe(false);
  });

  it('a faded mute ramps down, then mutes and puts the volume back', () => {
    const { clock, advance } = fakeClock();
    const media = { muted: false, volume: 0.8 };
    const f = new AudioFader(media, clock);
    f.setVolume(0.8);
    f.setMuted(true, true);
    advance(FADE_MS / 2);
    expect(media.muted).toBe(false);
    expect(media.volume).toBeLessThan(0.5);
    advance(FADE_MS);
    expect(media).toEqual({ muted: true, volume: 0.8 });
  });

  it('a fade to the state it already has is instant', () => {
    const { clock, pending } = fakeClock();
    const media = { muted: true, volume: 0.3 };
    const f = new AudioFader(media, clock);
    f.setVolume(0.3);
    f.setMuted(true, true);
    expect(pending()).toBe(0);
    expect(media).toEqual({ muted: true, volume: 0.3 });
  });

  it('a volume change during a fade-in becomes its target; a new mute cuts the fade short', () => {
    const { clock, advance, pending } = fakeClock();
    const media = { muted: true, volume: 1 };
    const f = new AudioFader(media, clock);
    f.setMuted(false, true);
    advance(20);
    f.setVolume(0.2);
    expect(media.volume).toBeLessThan(0.3);
    advance(FADE_MS);
    expect(media.volume).toBe(0.2);
    f.setMuted(true, true);
    advance(20);
    f.setMuted(false);
    expect(pending()).toBe(0);
    expect(media).toEqual({ muted: false, volume: 0.2 });
  });

  it('uses real timers by default', () => {
    jest.useFakeTimers();
    try {
      const media = { muted: true, volume: 1 };
      const f = new AudioFader(media);
      f.setMuted(false, true);
      jest.advanceTimersByTime(FADE_MS * 3);
      f.setMuted(true, true);
      f.setMuted(false);
      expect(media).toEqual({ muted: false, volume: 1 });
    } finally {
      jest.useRealTimers();
    }
  });
});
