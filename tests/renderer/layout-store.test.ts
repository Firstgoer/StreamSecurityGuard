/**
 * @jest-environment jsdom
 */
import { layoutStore } from '../../src/renderer/store/layout-store';

describe('layoutStore', () => {
  beforeEach(() => {
    layoutStore.setState({
      slotCount: 4,
      mainSlot: null,
      windowWidth: 1280,
      windowHeight: 720,
    });
  });

  it('initialises with positive window dimensions', () => {
    const { windowWidth, windowHeight } = layoutStore.getState();
    expect(windowWidth).toBeGreaterThan(0);
    expect(windowHeight).toBeGreaterThan(0);
  });

  it('setWindowSize updates both dimensions', () => {
    layoutStore.getState().setWindowSize(1920, 1080);
    expect(layoutStore.getState().windowWidth).toBe(1920);
    expect(layoutStore.getState().windowHeight).toBe(1080);
  });

  it('setSlotCount updates slotCount', () => {
    layoutStore.getState().setSlotCount(8);
    expect(layoutStore.getState().slotCount).toBe(8);
  });

  it('setMainSlot sets and clears main slot', () => {
    layoutStore.getState().setMainSlot(2);
    expect(layoutStore.getState().mainSlot).toBe(2);
    layoutStore.getState().setMainSlot(null);
    expect(layoutStore.getState().mainSlot).toBeNull();
  });
});
