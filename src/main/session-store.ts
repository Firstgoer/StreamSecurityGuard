import ElectronStore from 'electron-store';
import { StoredData, Session, Preset, Preferences, Quality, AudioMode, WindowBounds } from '../shared/types';

const DEFAULTS: StoredData = {
  auth: null,
  lastSession: null,
  presets: [],
  preferences: { chatPanelOpen: false, defaultQuality: 'best', audioMode: 'multi', lowLatency: false, savePauseState: true, saveQualityState: true },
  streamQualities: {},
  windowBounds: null,
};

type ElectronStoreFix = {
  get<Key extends keyof StoredData>(key: Key): StoredData[Key];
  set<Key extends keyof StoredData>(key: Key, value?: StoredData[Key]): void;
}

export class SessionStore {
  private store: ElectronStore<StoredData> & ElectronStoreFix;

  constructor() {
    this.store = new ElectronStore<StoredData>({
      defaults: DEFAULTS,
      encryptionKey: 'ssg-v1',
    }) as ElectronStore<StoredData> & ElectronStoreFix;
  }

  getAuth(): StoredData['auth'] { return this.store.get('auth') as StoredData['auth']; }
  setAuth(auth: StoredData['auth']): void { this.store.set('auth', auth); }

  getLastSession(): Session | null { return this.store.get('lastSession') as Session | null; }
  saveLastSession(session: Session): void { this.store.set('lastSession', session); }

  getPresets(): Preset[] { return (this.store.get('presets') as Preset[]) ?? []; }
  savePreset(preset: Preset): void {
    const presets = this.getPresets().filter(p => p.name !== preset.name);
    this.store.set('presets', [...presets, preset]);
  }
  loadPreset(name: string): Preset | undefined {
    return this.getPresets().find(p => p.name === name);
  }
  deletePreset(name: string): void {
    this.store.set('presets', this.getPresets().filter(p => p.name !== name));
  }

  getPreferences(): Preferences {
    return (this.store.get('preferences') as Preferences) ?? DEFAULTS.preferences;
  }
  setDefaultQuality(q: Quality): void {
    this.store.set('preferences', { ...this.getPreferences(), defaultQuality: q });
  }
  setAudioMode(mode: AudioMode): void {
    this.store.set('preferences', { ...this.getPreferences(), audioMode: mode });
  }
  setLowLatency(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), lowLatency: enabled });
  }
  setChatPanelOpen(open: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), chatPanelOpen: open });
  }
  setSavePauseState(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), savePauseState: enabled });
  }
  setSaveQualityState(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), saveQualityState: enabled });
  }

  setLocale(locale: 'en' | 'ru'): void {
    this.store.set('preferences', { ...this.getPreferences(), locale });
  }

  getStreamQualities(): Record<string, Quality> {
    return (this.store.get('streamQualities') as Record<string, Quality>) ?? {};
  }
  setStreamQuality(channel: string, quality: Quality): void {
    this.store.set('streamQualities', { ...this.getStreamQualities(), [channel]: quality });
  }
  clearStreamQualities(): void {
    this.store.set('streamQualities', {});
  }

  getWindowBounds(): WindowBounds | null {
    return (this.store.get('windowBounds') as WindowBounds | null) ?? null;
  }
  saveWindowBounds(bounds: WindowBounds): void {
    this.store.set('windowBounds', bounds);
  }
}
