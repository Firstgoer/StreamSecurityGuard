import { uiStore } from '../../src/renderer/store/ui-store';

beforeEach(() => {
  uiStore.setState({
    locale: 'en',
    saveQualityState: true,
    streamQualities:  {},
    channelVolumes:   {},
    defaultQuality:   'best',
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

describe('uiStore alwaysOnTop', () => {
  it('defaults to false and setAlwaysOnTop updates it', () => {
    expect(uiStore.getState().alwaysOnTop).toBe(false);
    uiStore.getState().setAlwaysOnTop(true);
    expect(uiStore.getState().alwaysOnTop).toBe(true);
    uiStore.getState().setAlwaysOnTop(false);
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

  it('falls back to the default quality for a channel without a saved one', () => {
    uiStore.getState().setDefaultQuality('480p');
    uiStore.getState().saveStreamQuality('xqc', '720p60');
    expect(uiStore.getState().defaultQuality).toBe('480p');
    expect(uiStore.getState().getSavedQuality('unknown_ch')).toBe('480p');
    expect(uiStore.getState().getSavedQuality('xqc')).toBe('720p60');
  });

  it('uses the default quality for every channel when quality memory is off', () => {
    uiStore.getState().setDefaultQuality('360p');
    uiStore.getState().setSaveQualityState(false);
    uiStore.getState().saveStreamQuality('xqc', '720p60');
    expect(uiStore.getState().getSavedQuality('xqc')).toBe('360p');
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

describe('uiStore remaining setters', () => {
  it('setStatsOpen updates statsOpen', () => {
    uiStore.setState({ statsOpen: false });
    uiStore.getState().setStatsOpen(true);
    expect(uiStore.getState().statsOpen).toBe(true);
  });

  it('catchUp is on by default and setCatchUp changes it', () => {
    expect(uiStore.getInitialState().catchUp).toBe(true);
    uiStore.getState().setCatchUp(false);
    expect(uiStore.getState().catchUp).toBe(false);
  });

  it('setLowLatency updates lowLatency', () => {
    uiStore.setState({ lowLatency: false });
    uiStore.getState().setLowLatency(true);
    expect(uiStore.getState().lowLatency).toBe(true);
  });

  it('setSavePauseState updates savePauseState', () => {
    uiStore.setState({ savePauseState: true });
    uiStore.getState().setSavePauseState(false);
    expect(uiStore.getState().savePauseState).toBe(false);
  });

  it('setSaveQualityState updates saveQualityState', () => {
    uiStore.setState({ saveQualityState: true });
    uiStore.getState().setSaveQualityState(false);
    expect(uiStore.getState().saveQualityState).toBe(false);
  });

  it('setStreamQualities replaces the entire quality map', () => {
    uiStore.getState().setStreamQualities({ xqc: '720p60', shroud: '1080p60' });
    expect(uiStore.getState().streamQualities.xqc).toBe('720p60');
    expect(uiStore.getState().streamQualities.shroud).toBe('1080p60');
  });

  it('setStreamlinkStatus updates streamlinkStatus', () => {
    uiStore.setState({ streamlinkStatus: null });
    uiStore.getState().setStreamlinkStatus({ available: true, version: '7.0.0' });
    expect(uiStore.getState().streamlinkStatus?.version).toBe('7.0.0');
  });

  it('setUpdateInfo updates updateInfo', () => {
    uiStore.getState().setUpdateInfo({ streamlink: { latestVersion: '7.0.0', releaseUrl: 'https://github.com/r' } });
    expect(uiStore.getState().updateInfo?.streamlink?.latestVersion).toBe('7.0.0');
  });

  it('setUpdateInfo merges: a streamlink push keeps a known app update', () => {
    uiStore.setState({ updateInfo: null });
    uiStore.getState().setUpdateInfo({ app: { latestVersion: '1.3.0', releaseUrl: 'a' } });
    uiStore.getState().setUpdateInfo({ streamlink: { latestVersion: '7.0.0', releaseUrl: 's' } });
    expect(uiStore.getState().updateInfo).toEqual({
      app: { latestVersion: '1.3.0', releaseUrl: 'a' },
      streamlink: { latestVersion: '7.0.0', releaseUrl: 's' },
    });
    uiStore.getState().setUpdateInfo(null);
    expect(uiStore.getState().updateInfo).toBeNull();
  });

  it('manual check, installing card and "updated to" setters', () => {
    uiStore.getState().setManualUpdateCheck({ status: 'checking' });
    expect(uiStore.getState().manualUpdateCheck).toEqual({ status: 'checking' });
    uiStore.getState().setInstallingUpdate('1.3.0');
    expect(uiStore.getState().installingUpdate).toBe('1.3.0');
    uiStore.getState().setUpdatedTo('1.2.3');
    expect(uiStore.getState().updatedTo).toBe('1.2.3');
  });

  it('a failed update takes the installing card down; clearing the failure does not', () => {
    uiStore.setState({ installingUpdate: '1.3.0' });
    uiStore.getState().setUpdateFailed(false);
    expect(uiStore.getState().installingUpdate).toBe('1.3.0');
    uiStore.getState().setUpdateFailed(true);
    expect(uiStore.getState().installingUpdate).toBeNull();
  });

  it('setUpdateReady updates updateReady', () => {
    uiStore.setState({ updateReady: false });
    uiStore.getState().setUpdateReady(true);
    expect(uiStore.getState().updateReady).toBe(true);
  });

  it('setAppVersion updates appVersion', () => {
    uiStore.setState({ appVersion: null });
    uiStore.getState().setAppVersion('1.0.25');
    expect(uiStore.getState().appVersion).toBe('1.0.25');
  });
});

describe('app update state', () => {
  beforeEach(() => {
    uiStore.setState({ updateReady: false, updateProgress: null, updateFailed: false });
  });

  it('progress clears an earlier failure (download retried)', () => {
    uiStore.getState().setUpdateFailed(true);
    uiStore.getState().setUpdateProgress(30);
    expect(uiStore.getState()).toMatchObject({ updateProgress: 30, updateFailed: false });
  });

  it('a failure clears progress', () => {
    uiStore.getState().setUpdateProgress(60);
    uiStore.getState().setUpdateFailed(true);
    expect(uiStore.getState()).toMatchObject({ updateProgress: null, updateFailed: true });
  });

  it('ready clears progress and failure', () => {
    uiStore.getState().setUpdateProgress(99);
    uiStore.getState().setUpdateReady(true);
    expect(uiStore.getState()).toMatchObject({ updateReady: true, updateProgress: null, updateFailed: false });
  });
});

describe('uiStore channel volumes', () => {
  it('saveChannelVolume stores by lowercased channel; getSavedVolume reads it case-insensitively', () => {
    uiStore.getState().saveChannelVolume('xQc', 0.4);
    expect(uiStore.getState().channelVolumes).toEqual({ xqc: 0.4 });
    expect(uiStore.getState().getSavedVolume('XQC')).toBe(0.4);
  });

  it('getSavedVolume falls back to 1, or to the given fallback', () => {
    expect(uiStore.getState().getSavedVolume('nobody')).toBe(1);
    expect(uiStore.getState().getSavedVolume('nobody', 0.25)).toBe(0.25);
    uiStore.getState().saveChannelVolume('xqc', 0);
    expect(uiStore.getState().getSavedVolume('xqc', 0.25)).toBe(0); // 0 is a saved value, not missing
  });

  it('setChannelVolumes replaces the map; clearChannelVolumes empties it', () => {
    uiStore.getState().setChannelVolumes({ a: 0.1, b: 0.2 });
    expect(uiStore.getState().channelVolumes).toEqual({ a: 0.1, b: 0.2 });
    uiStore.getState().clearChannelVolumes();
    expect(uiStore.getState().channelVolumes).toEqual({});
  });
});
