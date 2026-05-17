import { computeLayout } from '../../src/renderer/layout/compute-layout';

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
});
