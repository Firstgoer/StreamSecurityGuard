// Must mock electron-store before importing SessionStore
jest.mock('electron-store');

import { SessionStore } from '../../src/main/session-store';
import ElectronStore from 'electron-store';

const MockStore = ElectronStore as jest.MockedClass<typeof ElectronStore>;

describe('SessionStore', () => {
  beforeEach(() => {
    MockStore.mockClear();
  });

  it('getPreferences returns defaults when nothing stored', () => {
    const stored: Record<string, unknown> = {};
    MockStore.mockImplementation(({ defaults }: any) => ({
      get: (key: string) => stored[key] ?? (defaults as any)[key],
      set: (key: string, val: unknown) => { stored[key] = val; },
    }) as any);

    const store = new SessionStore();
    const prefs = store.getPreferences();
    expect(prefs.audioMode).toBe('multi');
    expect(prefs.defaultQuality).toBe('best');
    expect(prefs.chatPanelOpen).toBe(false);
  });

  it('savePreset and getPresets round-trip', () => {
    const stored: Record<string, unknown> = {};
    MockStore.mockImplementation(({ defaults }: any) => ({
      get: (key: string) => stored[key] ?? (defaults as any)[key],
      set: (key: string, val: unknown) => { stored[key] = val; },
    }) as any);

    const store = new SessionStore();
    store.savePreset({ name: 'Morning', streams: ['xqc', null], slotCount: 4 });
    const presets = store.getPresets();
    expect(presets).toHaveLength(1);
    expect(presets[0].name).toBe('Morning');
  });

  it('savePreset replaces preset with same name', () => {
    const stored: Record<string, unknown> = {};
    MockStore.mockImplementation(({ defaults }: any) => ({
      get: (key: string) => stored[key] ?? (defaults as any)[key],
      set: (key: string, val: unknown) => { stored[key] = val; },
    }) as any);

    const store = new SessionStore();
    store.savePreset({ name: 'A', streams: ['ch1'], slotCount: 2 });
    store.savePreset({ name: 'A', streams: ['ch2'], slotCount: 3 });
    expect(store.getPresets()).toHaveLength(1);
    expect(store.getPresets()[0].slotCount).toBe(3);
  });

  it('deletePreset removes by name', () => {
    const stored: Record<string, unknown> = {};
    MockStore.mockImplementation(({ defaults }: any) => ({
      get: (key: string) => stored[key] ?? (defaults as any)[key],
      set: (key: string, val: unknown) => { stored[key] = val; },
    }) as any);

    const store = new SessionStore();
    store.savePreset({ name: 'X', streams: [], slotCount: 1 });
    store.deletePreset('X');
    expect(store.getPresets()).toHaveLength(0);
  });

  it('setLocale persists locale to preferences', () => {
    const stored: Record<string, unknown> = {};
    MockStore.mockImplementation(({ defaults }: any) => ({
      get: (key: string) => stored[key] ?? (defaults as any)[key],
      set: (key: string, val: unknown) => { stored[key] = val; },
    }) as any);

    const store = new SessionStore();
    store.setLocale('ru');
    expect(store.getPreferences().locale).toBe('ru');
  });
});
