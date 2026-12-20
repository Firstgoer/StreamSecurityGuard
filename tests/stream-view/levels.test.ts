import {
  levelName, levelNames, videoOrder, namedLevel, fitLevel, planQuality, qualityChangeAction, resizeAction,
  floorLevel, floorBitrate,
  FIT_TOLERANCE, portraitLevelsToDrop, type LevelLike,
} from '../../src/stream-view/levels';

// Twitch's renditions as hls.js lists them (sorted by height, then frame rate), audio_only dropped.
const lvl = (height: number, width: number, frameRate: number, ivs: string, bitrate = height * 5000): LevelLike =>
  ({ height, width, frameRate, bitrate, attrs: { 'IVS-NAME': ivs } });
const TWITCH: LevelLike[] = [
  lvl(160, 284, 30, '160p'),
  lvl(360, 640, 30, '360p'),
  lvl(480, 852, 30, '480p'),
  lvl(720, 1280, 60, '720p60'),
  lvl(1080, 1920, 60, '1080p60'),
];
const vp = (width: number, height: number, dpr = 1) => ({ width, height, dpr });

describe('levelName / levelNames', () => {
  it('prefers IVS-NAME, then NAME without " (source)", then height and frame rate', () => {
    expect(levelName(lvl(1080, 1920, 60, '1080p60'))).toBe('1080p60');
    expect(levelName({ height: 1080, width: 1920, bitrate: 1, attrs: { 'IVS-NAME': '1080p60 (source)' } })).toBe('1080p60');
    expect(levelName({ height: 720, width: 1280, bitrate: 1, name: '720p60 (source)' })).toBe('720p60');
    expect(levelName({ height: 720, width: 1280, bitrate: 1, name: 'chunked', frameRate: 59.94 })).toBe('720p60');
    expect(levelName({ height: 480, width: 852, bitrate: 1, frameRate: 30 })).toBe('480p');
    expect(levelName({ height: 480, width: 852, bitrate: 1 })).toBe('480p');
    expect(levelName({ height: 0, width: 0, bitrate: 1, name: 'audio_only' })).toBe('audio_only');
    expect(levelName({ height: 0, width: 0, bitrate: 1 })).toBe('');
  });

  it('lists the renditions highest first, without audio_only or duplicates', () => {
    const levels = [...TWITCH, { height: 0, width: 0, bitrate: 160000, attrs: { 'IVS-NAME': 'audio_only' } }, lvl(480, 852, 30, '480p', 1)];
    expect(levelNames(levels)).toEqual(['1080p60', '720p60', '480p', '360p', '160p']);
  });

  it('orders by height, then frame rate, then bitrate', () => {
    const levels = [lvl(720, 1280, 60, 'a'), lvl(720, 1280, 30, 'b'), lvl(360, 640, 30, 'c', 9), lvl(360, 640, 30, 'd', 1)];
    expect(videoOrder(levels)).toEqual([3, 2, 1, 0]);
    expect(videoOrder([{ height: 720, width: 1280, bitrate: 1 }, { height: 720, width: 1280, bitrate: 1, frameRate: 60 }])).toEqual([0, 1]);
  });
});

describe('namedLevel', () => {
  it('picks the level with that name', () => {
    expect(namedLevel(TWITCH, '720p60')).toBe(3);
    expect(namedLevel(TWITCH, '160p')).toBe(0);
  });

  it('else the nearest lower one (old names like 720p30 included)', () => {
    expect(namedLevel(TWITCH, '720p')).toBe(2);       // only 720p60 exists: 480p
    expect(namedLevel(TWITCH, '720p30')).toBe(2);
    expect(namedLevel(TWITCH, '1440p60')).toBe(4);
    expect(namedLevel(TWITCH, '900p60')).toBe(3);
    expect(namedLevel(TWITCH, '480p30')).toBe(2);     // same as 480p
  });

  it('else the lowest; -1 without video', () => {
    expect(namedLevel(TWITCH, '144p')).toBe(0);
    expect(namedLevel(TWITCH, 'source')).toBe(4);
    expect(namedLevel([], '720p')).toBe(-1);
  });
});

describe('fitLevel', () => {
  it('takes the lowest level at least as tall as the picture in device pixels', () => {
    expect(fitLevel(TWITCH, vp(320, 180))).toBe(1);        // 180 px: 360p (160p is too small)
    expect(fitLevel(TWITCH, vp(640, 360))).toBe(1);        // 360p
    expect(fitLevel(TWITCH, vp(854, 480))).toBe(2);        // 480p
    expect(fitLevel(TWITCH, vp(1280, 720))).toBe(3);       // 720p60
    expect(fitLevel(TWITCH, vp(2560, 1440))).toBe(4);      // larger than any: the highest
  });

  it('counts devicePixelRatio: a Retina tile needs twice the pixels', () => {
    expect(fitLevel(TWITCH, vp(640, 360, 2))).toBe(3);     // 720 device px
    expect(fitLevel(TWITCH, vp(320, 180, 2))).toBe(1);
    expect(fitLevel(TWITCH, vp(1280, 720, 1.5))).toBe(4);
    expect(fitLevel(TWITCH, vp(640, 360, 0))).toBe(1);     // nonsense DPR counts as 1
  });

  it('uses the letterboxed picture, not the tile: a tall narrow tile needs less', () => {
    // 400 px wide: the 16:9 picture is 225 px tall whatever the height.
    expect(fitLevel(TWITCH, vp(400, 900))).toBe(1);
    // A wide strip: the height limits.
    expect(fitLevel(TWITCH, vp(1920, 160))).toBe(0);
  });

  it('allows a small upscale (FIT_TOLERANCE)', () => {
    expect(fitLevel(TWITCH, vp(1280, Math.floor(720 / FIT_TOLERANCE)))).toBe(3);
    expect(fitLevel(TWITCH, vp(1920, Math.ceil(720 / FIT_TOLERANCE) + 2))).toBe(4);
  });

  it('assumes 16:9 for a level without a width; -1 without video', () => {
    expect(fitLevel([{ height: 720, width: 0, bitrate: 1 }], vp(100, 100))).toBe(0);
    expect(fitLevel([], vp(100, 100))).toBe(-1);
  });
});

describe('planQuality', () => {
  const small = vp(480, 270);  // a secondary tile: 360p
  it('auto: ABR uncapped, starting at the level the tile calls for', () => {
    expect(planQuality('auto', TWITCH, small)).toEqual({ kind: 'abr', cap: -1, target: 1 });
  });
  it('match: ABR capped at that level', () => {
    expect(planQuality('match', TWITCH, small)).toEqual({ kind: 'abr', cap: 1, target: 1 });
  });
  it('best / worst / a name: pinned', () => {
    expect(planQuality('best', TWITCH, small)).toEqual({ kind: 'pinned', level: 4 });
    expect(planQuality('worst', TWITCH, small)).toEqual({ kind: 'pinned', level: 0 });
    expect(planQuality('720p', TWITCH, small)).toEqual({ kind: 'pinned', level: 2 });
    expect(planQuality('best', [], small)).toEqual({ kind: 'pinned', level: -1 });
    expect(planQuality('worst', [], small)).toEqual({ kind: 'pinned', level: -1 });
  });
});

describe('floorLevel / floorBitrate (Lowest auto quality)', () => {
  it('is the lowest level at least that tall; -1 for any or without video', () => {
    expect(floorLevel(TWITCH, '480p')).toBe(2);
    expect(floorLevel(TWITCH, '720p')).toBe(3);
    expect(floorLevel(TWITCH, '360p')).toBe(1);
    expect(floorLevel(TWITCH, 'any')).toBe(-1);
    expect(floorLevel(TWITCH)).toBe(-1);
    expect(floorLevel([], '480p')).toBe(-1);
  });
  it('a channel without a tall enough rendition takes its highest', () => {
    expect(floorLevel(TWITCH.slice(0, 2), '720p')).toBe(1);
  });
  it('the bitrate hls.js keeps ABR above: the peak bitrate when known, 0 without a floor', () => {
    expect(floorBitrate(TWITCH, 2)).toBe(480 * 5000);
    expect(floorBitrate([{ ...TWITCH[0], maxBitrate: 999 }], 0)).toBe(999);
    expect(floorBitrate(TWITCH, -1)).toBe(0);
  });
  it('lifts the target and Match cap of a small tile, never a larger one; pinned qualities ignore it', () => {
    const small = vp(480, 270);  // 360p
    expect(planQuality('auto', TWITCH, small, '480p')).toEqual({ kind: 'abr', cap: -1, target: 2 });
    expect(planQuality('match', TWITCH, small, '720p')).toEqual({ kind: 'abr', cap: 3, target: 3 });
    expect(planQuality('match', TWITCH, vp(1920, 1080), '480p')).toEqual({ kind: 'abr', cap: 4, target: 4 });
    expect(planQuality('worst', TWITCH, small, '720p')).toEqual({ kind: 'pinned', level: 0 });
  });
  it('a tile growing from the floor still jumps to its new size', () => {
    const small = planQuality('match', TWITCH, vp(480, 270), '480p');
    const main = planQuality('match', TWITCH, vp(1440, 810, 2), '480p');
    expect(resizeAction(small, main, 2)).toEqual({ kind: 'abr', cap: 4, force: 4 });
    expect(resizeAction(main, small, 4)).toEqual({ kind: 'abr', cap: 2, force: null });
  });
});

describe('qualityChangeAction', () => {
  it('a pinned quality switches at the next fragment', () => {
    expect(qualityChangeAction({ kind: 'pinned', level: 2 }, 4)).toEqual({ kind: 'pin', level: 2 });
    expect(qualityChangeAction({ kind: 'pinned', level: -1 }, 4)).toEqual({ kind: 'none' });
  });
  it('entering ABR below the target jumps up; above it hands back to ABR quietly', () => {
    expect(qualityChangeAction({ kind: 'abr', cap: 3, target: 3 }, 0)).toEqual({ kind: 'abr', cap: 3, force: 3 });
    expect(qualityChangeAction({ kind: 'abr', cap: 1, target: 1 }, 4)).toEqual({ kind: 'abr', cap: 1, force: null });
    expect(qualityChangeAction({ kind: 'abr', cap: -1, target: 2 }, 2)).toEqual({ kind: 'abr', cap: -1, force: null });
  });
});

describe('resizeAction (a tile becoming main, quick look, shrinking back)', () => {
  const small = planQuality('match', TWITCH, vp(480, 270));       // 360p
  const main = planQuality('match', TWITCH, vp(1440, 810, 2));    // 1080p60

  it('a promoted tile jumps straight to the level its new size calls for', () => {
    expect(resizeAction(small, main, 1)).toEqual({ kind: 'abr', cap: 4, force: 4 });
  });

  it('already there (or above): only the cap rises', () => {
    expect(resizeAction(small, main, 4)).toEqual({ kind: 'abr', cap: 4, force: null });
  });

  it('shrinking only lowers the cap: buffered quality plays out', () => {
    expect(resizeAction(main, small, 4)).toEqual({ kind: 'abr', cap: 1, force: null });
  });

  it('auto jumps up too, and has no cap to lower', () => {
    const autoSmall = planQuality('auto', TWITCH, vp(480, 270));
    const autoMain = planQuality('auto', TWITCH, vp(1440, 810));
    expect(resizeAction(autoSmall, autoMain, 0)).toEqual({ kind: 'abr', cap: -1, force: 4 });
    expect(resizeAction(autoMain, autoSmall, 4)).toEqual({ kind: 'none' });
  });

  it('same size class or a pinned quality: nothing', () => {
    expect(resizeAction(small, planQuality('match', TWITCH, vp(500, 280)), 1)).toEqual({ kind: 'none' });
    expect(resizeAction({ kind: 'pinned', level: 0 }, main, 0)).toEqual({ kind: 'none' });
    expect(resizeAction(small, { kind: 'pinned', level: 0 }, 0)).toEqual({ kind: 'none' });
  });
});

describe('portraitLevelsToDrop', () => {
  // Twitch's vertical (phone-format) copy next to the normal renditions: taller than wide.
  const withVertical: LevelLike[] = [...TWITCH, lvl(1920, 1080, 60, '1080p60'), lvl(1280, 720, 30, '720p')];

  it('drops vertical renditions when the stream also has landscape ones, highest index first', () => {
    const n = TWITCH.length;
    expect(portraitLevelsToDrop(withVertical)).toEqual([n + 1, n]);
  });

  it('so "best" is the landscape 1080p60 once they are gone', () => {
    const kept = withVertical.filter((_, i) => !portraitLevelsToDrop(withVertical).includes(i));
    const plan = planQuality('best', kept, { width: 1500, height: 840, dpr: 1 });
    expect(plan.kind === 'pinned' && kept[plan.level].width).toBe(1920);
  });

  it('keeps everything for a landscape-only or vertical-only stream', () => {
    expect(portraitLevelsToDrop(TWITCH)).toEqual([]);
    expect(portraitLevelsToDrop([lvl(1920, 1080, 30, '1080p'), lvl(1280, 720, 30, '720p')])).toEqual([]);
  });
});
