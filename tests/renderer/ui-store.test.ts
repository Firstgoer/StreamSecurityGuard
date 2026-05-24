import { uiStore } from '../../src/renderer/store/ui-store';

beforeEach(() => {
  uiStore.setState({
    locale: 'en',
    saveQualityState: true,
    streamQualities:  {},
    dismissedUpdates: {},
    presets:          [],
  });
});

describe('uiStore hardwareAcceleration', () => {
  beforeEach(() => {
    uiStore.setState({ hardwareAcceleration: true, appliedHardwareAcceleration: true });
  });

  it('defaults to true', () => {
    expect(uiStore.getState().hardwareAcceleration).toBe(true);
  });

  it('setHardwareAcceleration updates the value', () => {
    uiStore.getState().setHardwareAcceleration(false);
    expect(uiStore.getState().hardwareAcceleration).toBe(false);
  });

  it('setAppliedHardwareAcceleration updates the applied value', () => {
    uiStore.getState().setAppliedHardwareAcceleration(false);
    expect(uiStore.getState().appliedHardwareAcceleration).toBe(false);
  });
});

describe('uiStore locale', () => {
  it('defaults to en', () => {
    expect(uiStore.getState().locale).toBe('en');
  });

  it('setLocale updates locale to ru', () => {
    uiStore.getState().setLocale('ru');
    expect(uiStore.getState().locale).toBe('ru');
  });

  it('setLocale updates locale back to en', () => {
    uiStore.getState().setLocale('ru');
    uiStore.getState().setLocale('en');
    expect(uiStore.getState().locale).toBe('en');
  });
});

describe('uiStore getSavedQuality', () => {
  it('returns best when saveQualityState is false', () => {
    uiStore.getState().setSaveQualityState(false);
    uiStore.getState().saveStreamQuality('xqc', '1080p60');
    expect(uiStore.getState().getSavedQuality('xqc')).toBe('best');
  });

  it('returns saved quality when saveQualityState is true', () => {
    uiStore.getState().setSaveQualityState(true);
    uiStore.getState().saveStreamQuality('xqc', '720p60');
    expect(uiStore.getState().getSavedQuality('xqc')).toBe('720p60');
  });

  it('returns best for unknown channel even when saveQualityState is true', () => {
    uiStore.getState().setSaveQualityState(true);
    expect(uiStore.getState().getSavedQuality('unknown_ch')).toBe('best');
  });
});

describe('uiStore dismissUpdate', () => {
  it('records the dismissed version by type', () => {
    uiStore.getState().dismissUpdate('app', '1.2.3');
    expect(uiStore.getState().dismissedUpdates.app).toBe('1.2.3');
    expect(uiStore.getState().dismissedUpdates.streamlink).toBeUndefined();
  });

  it('records both app and streamlink independently', () => {
    uiStore.getState().dismissUpdate('app', '1.0.0');
    uiStore.getState().dismissUpdate('streamlink', '2.0.0');
    expect(uiStore.getState().dismissedUpdates.app).toBe('1.0.0');
    expect(uiStore.getState().dismissedUpdates.streamlink).toBe('2.0.0');
  });
});

describe('uiStore presets and stream qualities', () => {
  it('setPresets stores and retrieves preset list', () => {
    const presets = [{ name: 'Morning', streams: ['xqc'], slotCount: 2 }];
    uiStore.getState().setPresets(presets);
    expect(uiStore.getState().presets).toHaveLength(1);
    expect(uiStore.getState().presets[0].name).toBe('Morning');
  });

  it('clearStreamQualities empties the saved quality map', () => {
    uiStore.getState().saveStreamQuality('ch1', '720p60');
    uiStore.getState().clearStreamQualities();
    expect(uiStore.getState().streamQualities).toEqual({});
  });
});
