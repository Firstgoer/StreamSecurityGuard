import { computeLayout, isChatShown, magnifierRect, toBoundsMap } from '../../src/renderer/layout/compute-layout';
import { CHAT_PANEL_WIDTH } from '../../src/shared/types';

const W = 1920, H = 1080;

describe('computeLayout', () => {
  it('1 stream, no main: fullscreen', () => {
    const r = computeLayout({ slotCount: 1, mainSlot: null, windowWidth: W, windowHeight: H, chatOpen: false });
    expect(r.slots[0]).toEqual({ x: 0, y: 0, width: W, height: H });
  });

  it('0 slots returns empty array', () => {
    const r = computeLayout({ slotCount: 0, mainSlot: null, windowWidth: W, windowHeight: H, chatOpen: false });
    expect(r.slots).toHaveLength(0);
  });

  it('7 streams with main=0: slot 0 gets main (large) bounds', () => {
    const r = computeLayout({ slotCount: 7, mainSlot: 0, windowWidth: W, windowHeight: H, chatOpen: false });
    expect(r.slots[0].width).toBeGreaterThan(r.slots[1].width);
  });

  it('chat open shrinks effective layout width by 320px', () => {
    const closed = computeLayout({ slotCount: 4, mainSlot: null, windowWidth: W, windowHeight: H, chatOpen: false });
    const open   = computeLayout({ slotCount: 4, mainSlot: null, windowWidth: W, windowHeight: H, chatOpen: true });
    expect(open.slots[0].width).toBeLessThan(closed.slots[0].width);
  });

  it('2 streams with main=0: main is wider than secondary', () => {
    const r = computeLayout({ slotCount: 2, mainSlot: 0, windowWidth: W, windowHeight: H, chatOpen: false });
    expect(r.slots[0].width).toBeGreaterThan(r.slots[1].width);
  });

  it('4 streams no main: 4 equal slots returned', () => {
    const r = computeLayout({ slotCount: 4, mainSlot: null, windowWidth: W, windowHeight: H, chatOpen: false });
    expect(r.slots).toHaveLength(4);
    expect(r.slots[0].width).toBe(r.slots[1].width);
  });

  it('3 streams with main=0: main left (wider), secondaries on the right at same x', () => {
    const r = computeLayout({ slotCount: 3, mainSlot: 0, windowWidth: W, windowHeight: H, chatOpen: false });
    expect(r.slots[0].x).toBe(0);
    expect(r.slots[0].width).toBeGreaterThan(r.slots[1].width);
    expect(r.slots[1].x).toBe(r.slots[2].x);
  });

  it('produces non-negative dimensions for all strategies with a tiny window', () => {
    const configs = [1, 2, 3, 4, 5, 6, 7, 10, 20].map(count => ({
      slotCount: count, mainSlot: 0, windowWidth: 100, windowHeight: 100, chatOpen: false,
    }));
    for (const cfg of configs) {
      const layout = computeLayout(cfg);
      for (const slot of layout.slots) {
        expect(slot.width).toBeGreaterThanOrEqual(0);
        expect(slot.height).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('treats out-of-range mainSlot as null (equal grid), returns exactly slotCount slots', () => {
    const layout = computeLayout({ slotCount: 4, mainSlot: 4, windowWidth: 1280, windowHeight: 720, chatOpen: false });
    expect(layout.slots).toHaveLength(4);
    // Equal-grid: all slots have the same width
    expect(layout.slots[0].width).toBe(layout.slots[1].width);
    for (const s of layout.slots) {
      expect(s.width).toBeGreaterThan(0);
    }
  });

  it('chat panel open reduces main content area width', () => {
    const withChat    = computeLayout({ slotCount: 1, mainSlot: 0, windowWidth: 1280, windowHeight: 720, chatOpen: true });
    const withoutChat = computeLayout({ slotCount: 1, mainSlot: 0, windowWidth: 1280, windowHeight: 720, chatOpen: false });
    expect(withChat.slots[0].width).toBeLessThan(withoutChat.slots[0].width);
  });

  it('2-stream layout has main slot occupying ~75% of width', () => {
    const layout = computeLayout({ slotCount: 2, mainSlot: 0, windowWidth: 1000, windowHeight: 600, chatOpen: false });
    expect(layout.slots[0].width).toBeCloseTo(1000 * 0.75, -1);
  });

  it('strategy boundary: 6 streams with main uses bottomRow (main is full width)', () => {
    const layout = computeLayout({ slotCount: 6, mainSlot: 0, windowWidth: 1280, windowHeight: 720, chatOpen: false });
    expect(layout.slots).toHaveLength(6);
    expect(layout.slots[0].width).toBeCloseTo(1280, -1);
  });

  it('strategy boundary: 7 streams with main uses l-shape (main not full width)', () => {
    const layout = computeLayout({ slotCount: 7, mainSlot: 0, windowWidth: 1280, windowHeight: 720, chatOpen: false });
    expect(layout.slots).toHaveLength(7);
    expect(layout.slots[0].width).toBeLessThan(1280);
  });

  it('3 streams with main on an ultrawide window: main is limited by height, pair centered', () => {
    const r = computeLayout({ slotCount: 3, mainSlot: 0, windowWidth: 3440, windowHeight: 1400, chatOpen: false });
    // 75% would be 2576 wide (1449 tall); height allows 2488. Rail keeps its 856 px.
    expect(r.slots[0]).toEqual({ x: 44, y: 0, width: 2488, height: 1400 });
    expect(r.slots[1]).toEqual({ x: 2540, y: 214, width: 856, height: 482 });
  });

  it('2 streams with main on a very wide window: the pair is centered horizontally', () => {
    const r = computeLayout({ slotCount: 2, mainSlot: 0, windowWidth: 4000, windowHeight: 900, chatOpen: false });
    expect(r.slots[0].height).toBe(900);
    expect(r.slots[0].x).toBeGreaterThan(0);
    expect(r.slots[1].x + r.slots[1].width).toBeLessThan(4000);
  });

  it('bottom row never takes more than half the height on a very wide window', () => {
    const r = computeLayout({ slotCount: 4, mainSlot: 0, windowWidth: 4000, windowHeight: 800, chatOpen: false });
    expect(r.slots[1].height).toBeLessThanOrEqual((800 - 8) / 2);
    expect(r.slots[0].height).toBeGreaterThanOrEqual(r.slots[1].height);
  });
});

describe('computeLayout: every slot fits the window', () => {
  // Common content sizes: maximized 1080p Windows, 720p, maximized 1440p, maximized 1366x768.
  const sizes: Array<[number, number]> = [[1920, 1009], [1280, 720], [2560, 1400], [1366, 705], [1920, 1080]];
  const cases: Array<[number, number, number, boolean, boolean]> = [];
  for (const [w, h] of sizes) {
    for (let n = 1; n <= 20; n++) {
      for (const withMain of [false, true]) {
        for (const chat of [false, true]) cases.push([w, h, n, withMain, chat]);
      }
    }
  }

  it.each(cases)('%ix%i, %i slots, main=%s, chat=%s', (w, h, n, withMain, chat) => {
    const layout = computeLayout({
      slotCount: n, mainSlot: withMain ? 0 : null, windowWidth: w, windowHeight: h, chatOpen: chat,
    });
    const areaW = w - (chat ? CHAT_PANEL_WIDTH : 0);
    expect(layout.slots).toHaveLength(n);
    for (const s of layout.slots) {
      expect(s.width).toBeGreaterThan(0);
      expect(s.height).toBeGreaterThan(0);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.x + s.width).toBeLessThanOrEqual(areaW);
      expect(s.y + s.height).toBeLessThanOrEqual(h);
    }
    // No two slots overlap
    for (let a = 0; a < n; a++) {
      for (let b = a + 1; b < n; b++) {
        const p = layout.slots[a], q = layout.slots[b];
        const overlap = p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height;
        expect(overlap).toBe(false);
      }
    }
  });
});

describe('isChatShown', () => {
  it('reserves chat space only when chat is open and the main slot has a channel', () => {
    expect(isChatShown(true, 'somechannel')).toBe(true);
    expect(isChatShown(true, null)).toBe(false);
    expect(isChatShown(true, undefined)).toBe(false);
    expect(isChatShown(true, '')).toBe(false);
    expect(isChatShown(false, 'somechannel')).toBe(false);
  });
});

describe('toBoundsMap', () => {
  it('keys each slot\'s bounds by its index', () => {
    const a = { x: 0, y: 0, width: 10, height: 10 };
    const b = { x: 10, y: 0, width: 10, height: 10 };
    expect(toBoundsMap({ slots: [a, b] })).toEqual({ 0: a, 1: b });
    expect(toBoundsMap({ slots: [] })).toEqual({});
  });
});

describe('magnifierRect', () => {
  it('is 60% of the window width, 16:9 and centred', () => {
    expect(magnifierRect(1280, 720)).toEqual({ x: 256, y: 144, width: 768, height: 432 });
  });
});
