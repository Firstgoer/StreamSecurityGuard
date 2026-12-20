/** How long single mode's switch from one stream's sound to another's takes (fade out / fade in). */
export const FADE_MS = 100;
/** Time between volume steps while fading. */
const STEP_MS = 10;

/** The bits of an HTMLMediaElement the fader drives. */
export interface FadeMedia {
  muted: boolean;
  volume: number;
}

export interface FadeClock {
  now: () => number;
  later: (cb: () => void, ms: number) => unknown;
  cancel: (handle: unknown) => void;
}

const defaultClock: FadeClock = {
  now: () => performance.now(),
  later: (cb, ms) => setTimeout(cb, ms),
  cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * The player's mute and volume. A plain mute / volume change is instant. A faded mute (single
 * audio mode moving the sound to another stream) ramps the element's volume to 0 before muting, or
 * from 0 up to the tile's own volume after unmuting, over FADE_MS: short enough not to swallow a
 * word. A new mute order cuts a running fade short; a volume change during a fade-in becomes its
 * target.
 */
export class AudioFader {
  /** The tile's own volume (the slider), the target of every fade-in. */
  private volume = 1;
  private handle: unknown = null;

  constructor(private readonly media: FadeMedia, private readonly clock: FadeClock = defaultClock) {}

  get fading(): boolean { return this.handle !== null; }

  setVolume(volume: number): void {
    this.volume = volume;
    // A fade-in reads the new target on its next step; a fade-out ends at the volume anyway.
    if (!this.fading) this.media.volume = volume;
  }

  setMuted(muted: boolean, fade = false): void {
    this.stop();
    const { media } = this;
    if (!fade || media.muted === muted) {
      media.muted = muted;
      media.volume = this.volume;
      return;
    }
    if (muted) {
      const from = media.volume;
      this.ramp(p => { media.volume = from * (1 - p); }, () => { media.muted = true; media.volume = this.volume; });
    } else {
      media.volume = 0;
      media.muted = false;
      this.ramp(p => { media.volume = this.volume * p; }, () => { media.volume = this.volume; });
    }
  }

  private ramp(step: (progress: number) => void, done: () => void): void {
    const start = this.clock.now();
    const tick = () => {
      const p = Math.min(1, (this.clock.now() - start) / FADE_MS);
      if (p >= 1) { this.handle = null; done(); return; }
      step(p);
      this.handle = this.clock.later(tick, STEP_MS);
    };
    this.handle = this.clock.later(tick, STEP_MS);
  }

  private stop(): void {
    if (this.handle === null) return;
    this.clock.cancel(this.handle);
    this.handle = null;
  }
}
