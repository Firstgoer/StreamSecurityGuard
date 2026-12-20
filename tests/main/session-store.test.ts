// Must mock electron-store before importing SessionStore
jest.mock('electron-store');
jest.mock('fs');
jest.mock('crypto');

import { SessionStore } from '../../src/main/session-store';
import ElectronStore from 'electron-store';
import { StoredData } from '../../src/shared/types';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { safeStorage, app } from 'electron';

const MockStore = ElectronStore as jest.MockedClass<typeof ElectronStore>;

function setupStore(): SessionStore {
  const stored: Record<string, unknown> = {};
  MockStore.mockImplementation((({ defaults }: { defaults?: StoredData }) => ({
    get: (key: string) => stored[key] ?? defaults?.[key as keyof StoredData],
    set: (key: string, val: unknown) => { stored[key] = val; },
  })) as unknown as (...args: ConstructorParameters<typeof ElectronStore>) => InstanceType<typeof ElectronStore>);
  return new SessionStore();
}

describe('SessionStore', () => {
  beforeEach(() => {
    MockStore.mockClear();
  });

  it('getPreferences returns defaults when nothing stored', () => {
    const store = setupStore();
    const prefs = store.getPreferences();
    expect(prefs.audioMode).toBe('multi');
    expect(prefs.defaultQuality).toBe('best');
    expect(prefs.chatPanelOpen).toBe(false);
  });

  it('savePreset and getPresets round-trip', () => {
    const store = setupStore();
    store.savePreset({ name: 'Morning', streams: ['xqc', null], slotCount: 4 });
    const presets = store.getPresets();
    expect(presets).toHaveLength(1);
    expect(presets[0].name).toBe('Morning');
  });

  it('savePreset replaces preset with same name', () => {
    const store = setupStore();
    store.savePreset({ name: 'A', streams: ['ch1'], slotCount: 2 });
    store.savePreset({ name: 'A', streams: ['ch2'], slotCount: 3 });
    expect(store.getPresets()).toHaveLength(1);
    expect(store.getPresets()[0].slotCount).toBe(3);
  });

  it('deletePreset removes by name', () => {
    const store = setupStore();
    store.savePreset({ name: 'X', streams: [], slotCount: 1 });
    store.deletePreset('X');
    expect(store.getPresets()).toHaveLength(0);
  });

  it('setLocale persists locale to preferences', () => {
    const store = setupStore();
    store.setLocale('ru');
    expect(store.getPreferences().locale).toBe('ru');
  });

  it('hardwareAcceleration defaults to true', () => {
    const store = setupStore();
    expect(store.getPreferences().hardwareAcceleration).toBe(true);
  });

  it('setHardwareAcceleration persists to preferences', () => {
    const store = setupStore();
    store.setHardwareAcceleration(false);
    expect(store.getPreferences().hardwareAcceleration).toBe(false);
  });

  it('alwaysOnTop defaults to false', () => {
    const store = setupStore();
    expect(store.getPreferences().alwaysOnTop).toBe(false);
  });

  it('setAlwaysOnTop persists to preferences', () => {
    const store = setupStore();
    store.setAlwaysOnTop(true);
    expect(store.getPreferences().alwaysOnTop).toBe(true);
  });

  it('setChatPanelWidth saves a rounded width within 260–600; non-numbers are ignored', () => {
    const store = setupStore();
    expect(store.getPreferences().chatPanelWidth).toBeUndefined();
    store.setChatPanelWidth(421.6);
    expect(store.getPreferences().chatPanelWidth).toBe(422);
    store.setChatPanelWidth(10);
    expect(store.getPreferences().chatPanelWidth).toBe(260);
    store.setChatPanelWidth(9999);
    expect(store.getPreferences().chatPanelWidth).toBe(600);
    store.setChatPanelWidth(NaN);
    store.setChatPanelWidth('400' as unknown as number);
    expect(store.getPreferences().chatPanelWidth).toBe(600);
  });

  it('chat pop-out bounds: null until saved', () => {
    const store = setupStore();
    expect(store.getChatPopoutBounds()).toBeNull();
    store.saveChatPopoutBounds({ x: 1, y: 2, width: 380, height: 700 });
    expect(store.getChatPopoutBounds()).toEqual({ x: 1, y: 2, width: 380, height: 700 });
  });

  it('recent channels: newest first, lowercased, no repeats, at most 20', () => {
    const store = setupStore();
    expect(store.getRecentChannels()).toEqual([]);
    store.addRecentChannel('Shroud');
    store.addRecentChannel('xqc');
    store.addRecentChannel('shroud');
    store.addRecentChannel('shroud');
    store.addRecentChannel('');
    store.addRecentChannel(42 as unknown as string);
    expect(store.getRecentChannels()).toEqual(['shroud', 'xqc']);
    for (let i = 0; i < 25; i++) store.addRecentChannel(`c${i}`);
    expect(store.getRecentChannels()).toHaveLength(20);
    expect(store.getRecentChannels()[0]).toBe('c24');
  });

  it('recent channels: a broken stored value reads as empty', () => {
    const stored: Record<string, unknown> = { recentChannels: 'oops' };
    MockStore.mockImplementation((() => ({
      get: (key: string) => stored[key],
      set: (key: string, val: unknown) => { stored[key] = val; },
    })) as unknown as (...args: ConstructorParameters<typeof ElectronStore>) => InstanceType<typeof ElectronStore>);
    const store = new SessionStore();
    expect(store.getRecentChannels()).toEqual([]);
    expect(store.getChatPopoutBounds()).toBeNull();
  });

  it('setDefaultQuality persists to preferences', () => {
    const store = setupStore();
    store.setDefaultQuality('720p60');
    expect(store.getPreferences().defaultQuality).toBe('720p60');
  });

  it('setAudioMode persists to preferences', () => {
    const store = setupStore();
    store.setAudioMode('single');
    expect(store.getPreferences().audioMode).toBe('single');
  });

  it('catchUp defaults to true and setCatchUp persists it', () => {
    const store = setupStore();
    expect(store.getPreferences().catchUp).toBe(true);
    store.setCatchUp(false);
    expect(store.getPreferences().catchUp).toBe(false);
    expect(store.getPreferences().lowLatency).toBe(false);
  });

  it('minAutoQuality is unset by default and setMinAutoQuality persists it', () => {
    const store = setupStore();
    expect(store.getPreferences().minAutoQuality).toBeUndefined();
    store.setMinAutoQuality('480p');
    expect(store.getPreferences().minAutoQuality).toBe('480p');
    expect(store.getPreferences().catchUp).toBe(true);
  });

  it('setLowLatency persists to preferences', () => {
    const store = setupStore();
    store.setLowLatency(true);
    expect(store.getPreferences().lowLatency).toBe(true);
  });

  it('setChatPanelOpen persists to preferences', () => {
    const store = setupStore();
    store.setChatPanelOpen(true);
    expect(store.getPreferences().chatPanelOpen).toBe(true);
  });

  it('setSavePauseState persists to preferences', () => {
    const store = setupStore();
    store.setSavePauseState(false);
    expect(store.getPreferences().savePauseState).toBe(false);
  });

  it('setSaveQualityState persists to preferences', () => {
    const store = setupStore();
    store.setSaveQualityState(false);
    expect(store.getPreferences().saveQualityState).toBe(false);
  });

  it('getStreamQualities returns empty object by default', () => {
    const store = setupStore();
    expect(store.getStreamQualities()).toEqual({});
  });

  it('setStreamQuality persists per-channel quality', () => {
    const store = setupStore();
    store.setStreamQuality('xqc', '720p60');
    expect(store.getStreamQualities()['xqc']).toBe('720p60');
  });

  it('clearStreamQualities empties the stream quality map', () => {
    const store = setupStore();
    store.setStreamQuality('xqc', '720p60');
    store.clearStreamQualities();
    expect(store.getStreamQualities()).toEqual({});
  });

  it('getChannelVolumes returns empty object by default', () => {
    expect(setupStore().getChannelVolumes()).toEqual({});
  });

  it('setChannelVolume persists one channel, lowercased, clamped to 0–1', () => {
    const store = setupStore();
    store.setChannelVolume('xQc', 0.4);
    store.setChannelVolume('shroud', 1.7);
    store.setChannelVolume('pokimane', -2);
    expect(store.getChannelVolumes()).toEqual({ xqc: 0.4, shroud: 1, pokimane: 0 });
    store.setChannelVolume('xqc', 0.9);
    expect(store.getChannelVolumes().xqc).toBe(0.9);
  });

  it('setChannelVolume ignores an empty name or a non-number', () => {
    const store = setupStore();
    store.setChannelVolume('', 0.5);
    store.setChannelVolume('xqc', NaN);
    store.setChannelVolume('xqc', '0.5' as unknown as number);
    store.setChannelVolume(42 as unknown as string, 0.5);
    expect(store.getChannelVolumes()).toEqual({});
  });

  it('clearChannelVolumes empties the volume map and leaves qualities', () => {
    const store = setupStore();
    store.setStreamQuality('xqc', '720p60');
    store.setChannelVolume('xqc', 0.3);
    store.clearChannelVolumes();
    expect(store.getChannelVolumes()).toEqual({});
    expect(store.getStreamQualities()).toEqual({ xqc: '720p60' });
  });

  it('getWindowBounds returns null by default', () => {
    const store = setupStore();
    expect(store.getWindowBounds()).toBeNull();
  });

  it('saveWindowBounds persists and retrieves window bounds', () => {
    const store = setupStore();
    store.saveWindowBounds({ x: 100, y: 200, width: 1280, height: 720 });
    expect(store.getWindowBounds()).toEqual({ x: 100, y: 200, width: 1280, height: 720 });
  });

  it('saveWindowBounds keeps the maximized flag', () => {
    const store = setupStore();
    store.saveWindowBounds({ x: 10, y: 20, width: 1280, height: 720, isMaximized: true });
    expect(store.getWindowBounds()).toEqual({ x: 10, y: 20, width: 1280, height: 720, isMaximized: true });
  });

  it('getAuth returns stored auth', () => {
    const store = setupStore();
    const auth = { twitchToken: 't', refreshToken: 'r', username: 'user', avatar: '' };
    store.setAuth(auth);
    expect(store.getAuth()).toEqual(auth);
  });

  it('saveLastSession and getLastSession round-trip', () => {
    const store = setupStore();
    const session = { slotCount: 4, streams: ['xqc', null, null, null], mainSlot: 0, audioSlot: 0, mutedSlots: [0], volumes: [1, 1, 1, 1], pausedSlots: [] };
    store.saveLastSession(session as any);
    expect(store.getLastSession()?.slotCount).toBe(4);
  });

  it('getPresets returns empty array when store.get returns null', () => {
    MockStore.mockImplementation((() => ({
      get: jest.fn().mockReturnValue(null),
      set: jest.fn(),
    })) as any);
    const store = new SessionStore();
    expect(store.getPresets()).toEqual([]);
  });

  it('getPreferences returns defaults when store.get returns null', () => {
    MockStore.mockImplementation((() => ({
      get: jest.fn().mockReturnValue(null),
      set: jest.fn(),
    })) as any);
    const store = new SessionStore();
    expect(store.getPreferences().audioMode).toBe('multi');
  });

  describe('recordRunVersion', () => {
    it('shows nothing on the first launch ever and records the version', () => {
      const store = setupStore();
      expect(store.recordRunVersion('1.2.3')).toBeNull();
      // The next launch of the same version is not an update either.
      expect(store.recordRunVersion('1.2.3')).toBeNull();
    });

    it('returns the new version on the first launch after an update, once', () => {
      const store = setupStore();
      store.recordRunVersion('1.2.2');
      expect(store.recordRunVersion('1.2.3')).toBe('1.2.3');
      expect(store.recordRunVersion('1.2.3')).toBeNull();
    });

    it('does not report a downgrade as an update', () => {
      const store = setupStore();
      store.recordRunVersion('1.3.0');
      expect(store.recordRunVersion('1.2.9')).toBeNull();
      // ...but remembers it, so going up again is reported.
      expect(store.recordRunVersion('1.3.0')).toBe('1.3.0');
    });
  });

  it('getStreamQualities returns empty object when store.get returns null', () => {
    MockStore.mockImplementation((() => ({
      get: jest.fn().mockReturnValue(null),
      set: jest.fn(),
    })) as any);
    const store = new SessionStore();
    expect(store.getStreamQualities()).toEqual({});
  });

  it('getChannelVolumes returns empty object when store.get returns null', () => {
    MockStore.mockImplementation((() => ({
      get: jest.fn().mockReturnValue(null),
      set: jest.fn(),
    })) as any);
    expect(new SessionStore().getChannelVolumes()).toEqual({});
  });
});

describe('SessionStore getOrCreateEncryptionKey', () => {
  const MockStore = ElectronStore as jest.MockedClass<typeof ElectronStore>;

  beforeEach(() => {
    MockStore.mockClear();
    jest.clearAllMocks();
    MockStore.mockImplementation((() => ({
      get: jest.fn().mockReturnValue(undefined),
      set: jest.fn(),
    })) as any);
  });

  it('uses fallback key when safeStorage is unavailable', () => {
    (safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValue(false);
    new SessionStore();
    expect(MockStore).toHaveBeenCalledWith(expect.objectContaining({ encryptionKey: 'ssg-v1' }));
  });

  it('reads existing key file when safeStorage is available and key file exists', () => {
    (safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValue(true);
    (app.getPath as jest.Mock).mockReturnValue('/tmp');
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.readFileSync as jest.Mock).mockReturnValue(Buffer.from('encrypted'));
    (safeStorage.decryptString as jest.Mock).mockReturnValue('decrypted-key');

    new SessionStore();
    expect(safeStorage.decryptString).toHaveBeenCalled();
    expect(MockStore).toHaveBeenCalledWith(expect.objectContaining({ encryptionKey: 'decrypted-key' }));
  });

  it('creates a new key file when safeStorage is available and key file does not exist', () => {
    (safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValue(true);
    (app.getPath as jest.Mock).mockReturnValue('/tmp');
    (fs.existsSync as jest.Mock).mockReturnValue(false);
    (crypto.randomBytes as jest.Mock).mockReturnValue({ toString: () => 'new-random-key' });
    (safeStorage.encryptString as jest.Mock).mockReturnValue(Buffer.from('encrypted-new'));

    new SessionStore();
    expect(fs.writeFileSync).toHaveBeenCalled();
    expect(MockStore).toHaveBeenCalledWith(expect.objectContaining({ encryptionKey: 'new-random-key' }));
  });

  it('moves a key file that cannot be decrypted (and its settings) aside and starts fresh', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(Date, 'now').mockReturnValue(1234);
    (safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValue(true);
    (app.getPath as jest.Mock).mockReturnValue('/data');
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.readFileSync as jest.Mock).mockReturnValue(Buffer.from('garbage'));
    (safeStorage.decryptString as jest.Mock).mockImplementation(() => { throw new Error('decrypt failed'); });
    (crypto.randomBytes as jest.Mock).mockReturnValue({ toString: () => 'fresh-key' });
    (safeStorage.encryptString as jest.Mock).mockReturnValue(Buffer.from('enc'));

    new SessionStore();

    expect(fs.renameSync).toHaveBeenCalledWith(expect.stringContaining('ssg-key.enc'), expect.stringMatching(/ssg-key\.enc\.broken-1234$/));
    expect(fs.renameSync).toHaveBeenCalledWith(expect.stringContaining('config.json'), expect.stringMatching(/config\.json\.broken-1234$/));
    expect(fs.unlinkSync).not.toHaveBeenCalled();
    expect(fs.writeFileSync).toHaveBeenCalled();
    expect(MockStore).toHaveBeenCalledWith(expect.objectContaining({ encryptionKey: 'fresh-key' }));
    jest.restoreAllMocks();
  });
});

describe('SessionStore broken settings file', () => {
  const MockStore = ElectronStore as jest.MockedClass<typeof ElectronStore>;

  beforeEach(() => {
    jest.clearAllMocks();
    MockStore.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    (safeStorage.isEncryptionAvailable as jest.Mock).mockReturnValue(false);
    (app.getPath as jest.Mock).mockReturnValue('/data');
  });

  afterEach(() => { jest.restoreAllMocks(); });

  function failFirstLoad() {
    MockStore
      .mockImplementationOnce((() => { throw new SyntaxError('Unexpected token'); }) as any)
      .mockImplementation((() => ({ get: jest.fn().mockReturnValue(undefined), set: jest.fn() })) as any);
  }

  it('moves an unreadable settings file aside and starts with defaults', () => {
    failFirstLoad();
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    jest.spyOn(Date, 'now').mockReturnValue(42);

    const store = new SessionStore();

    expect(fs.renameSync).toHaveBeenCalledWith(expect.stringContaining('config.json'), expect.stringMatching(/config\.json\.broken-42$/));
    expect(MockStore).toHaveBeenCalledTimes(2);
    expect(store.getPreferences().audioMode).toBe('multi');
  });

  it('does not try to move a settings file that does not exist', () => {
    failFirstLoad();
    (fs.existsSync as jest.Mock).mockReturnValue(false);
    new SessionStore();
    expect(fs.renameSync).not.toHaveBeenCalled();
    expect(MockStore).toHaveBeenCalledTimes(2);
  });

  it('logs and carries on when the broken file cannot be renamed', () => {
    failFirstLoad();
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.renameSync as jest.Mock).mockImplementationOnce(() => { throw new Error('EPERM'); });
    expect(() => new SessionStore()).not.toThrow();
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('could not move'), expect.any(Error));
  });
});
