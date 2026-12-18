import { resolveWindowBounds, isUsableOnDisplays, centredDefault, MIN_VISIBLE } from '../../src/main/window-bounds';

const primary = { x: 0, y: 0, width: 2560, height: 1415 };   // menu bar / taskbar excluded
const secondary = { x: 2560, y: 0, width: 1920, height: 1040 };
const centredOnPrimary = { x: 320, y: 168, width: 1920, height: 1080 };

describe('resolveWindowBounds', () => {
  test('first launch (nothing saved) keeps the constructor default', () => {
    expect(resolveWindowBounds(null, [primary], primary)).toEqual({ bounds: null, maximized: false });
  });

  test('fully on-screen bounds are restored as saved', () => {
    const saved = { x: 100, y: 50, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary], primary)).toEqual({ bounds: saved, maximized: false });
  });

  test('bounds on a second display are restored while that display is connected', () => {
    const saved = { x: 2700, y: 100, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary, secondary], primary).bounds).toEqual(saved);
  });

  test('bounds on a removed display fall back to the default centred on the primary display', () => {
    const saved = { x: 2700, y: 100, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary], primary).bounds).toEqual(centredOnPrimary);
  });

  test('completely off-screen bounds fall back', () => {
    const saved = { x: -5000, y: -5000, width: 800, height: 600 };
    expect(resolveWindowBounds(saved, [primary, secondary], primary).bounds).toEqual(centredOnPrimary);
  });

  test('partially visible with enough on screen and the top edge inside is kept', () => {
    const saved = { x: -1000, y: 200, width: 1280, height: 720 }; // 280px visible on the left
    expect(resolveWindowBounds(saved, [primary], primary).bounds).toEqual(saved);
  });

  test('only a sliver visible falls back', () => {
    const saved = { x: primary.width - (MIN_VISIBLE - 1), y: 200, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary], primary).bounds).toEqual(centredOnPrimary);
  });

  test('top edge above the work area (title bar unreachable) falls back', () => {
    const saved = { x: 100, y: -300, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary], primary).bounds).toEqual(centredOnPrimary);
  });

  test('top edge near the bottom of the work area falls back', () => {
    const saved = { x: 100, y: primary.height - 50, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary], primary).bounds).toEqual(centredOnPrimary);
  });

  test('maximized flag is restored with on-screen bounds', () => {
    const saved = { x: 100, y: 50, width: 1280, height: 720, isMaximized: true };
    expect(resolveWindowBounds(saved, [primary], primary))
      .toEqual({ bounds: { x: 100, y: 50, width: 1280, height: 720 }, maximized: true });
  });

  test('maximized flag survives the off-screen fallback (maximizes on the primary display)', () => {
    const saved = { x: 9000, y: 50, width: 1280, height: 720, isMaximized: true };
    expect(resolveWindowBounds(saved, [primary], primary)).toEqual({ bounds: centredOnPrimary, maximized: true });
  });

  test('data saved by older versions (no flag) restores as not maximized', () => {
    const saved = { x: 100, y: 50, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [primary], primary).maximized).toBe(false);
  });

  test('no displays reported falls back to the primary work area', () => {
    const saved = { x: 100, y: 50, width: 1280, height: 720 };
    expect(resolveWindowBounds(saved, [], primary).bounds).toEqual(centredOnPrimary);
  });
});

describe('isUsableOnDisplays', () => {
  test.each([
    ['NaN', { x: NaN, y: 0, width: 800, height: 600 }],
    ['zero width', { x: 0, y: 0, width: 0, height: 600 }],
    ['negative height', { x: 0, y: 0, width: 800, height: -1 }],
    ['non-number', { x: '0' as unknown as number, y: 0, width: 800, height: 600 }],
  ])('rejects corrupt bounds (%s)', (_name, rect) => {
    expect(isUsableOnDisplays(rect, [primary])).toBe(false);
  });

  test('exactly MIN_VISIBLE x MIN_VISIBLE visible counts as usable', () => {
    const rect = { x: primary.width - MIN_VISIBLE, y: primary.height - MIN_VISIBLE, width: 800, height: 600 };
    expect(isUsableOnDisplays(rect, [primary])).toBe(true);
  });
});

describe('centredDefault', () => {
  test('shrinks the default size to a small work area', () => {
    expect(centredDefault({ x: 0, y: 25, width: 1440, height: 875 })).toEqual({ x: 0, y: 25, width: 1440, height: 875 });
  });

  test('centres within an offset work area', () => {
    expect(centredDefault({ x: -2560, y: 0, width: 2560, height: 1440 }))
      .toEqual({ x: -2240, y: 180, width: 1920, height: 1080 });
  });
});
