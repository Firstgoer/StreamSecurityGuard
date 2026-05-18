// Must mock electron-store before importing SessionStore
jest.mock('electron-store');

import { SessionStore } from '../../src/main/session-store';
import ElectronStore from 'electron-store';
import { StoredData } from '../../src/shared/types';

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
});
