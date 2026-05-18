import ElectronStore from 'electron-store';
import { app, safeStorage } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { StoredData, Session, Preset, Preferences, Quality, AudioMode, WindowBounds } from '../shared/types';

const DEFAULTS: StoredData = {
  auth: null,
  lastSession: null,
  presets: [],
  preferences: { chatPanelOpen: false, defaultQuality: 'best', audioMode: 'multi', lowLatency: false, savePauseState: true, saveQualityState: true, hardwareAcceleration: true },
  streamQualities: {},
  windowBounds: null,
};

type ElectronStoreFix = {
  get<Key extends keyof StoredData>(key: Key): StoredData[Key];
  set<Key extends keyof StoredData>(key: Key, value?: StoredData[Key]): void;
}

type WithStoreAPI = ElectronStore<StoredData> & ElectronStoreFix;

export class SessionStore {
  private store: WithStoreAPI;

  constructor() {
    const encryptionKey = SessionStore.getOrCreateEncryptionKey();
    this.store = new ElectronStore<StoredData>({
      defaults: DEFAULTS,
      encryptionKey,
    }) as WithStoreAPI;
  }

  // Returns OS-backed safeStorage key; falls back to legacy key if unavailable.
  private static getOrCreateEncryptionKey(): string {
    if (!safeStorage.isEncryptionAvailable()) {
      return 'ssg-v1';
    }

    const keyFile = path.join(app.getPath('userData'), 'ssg-key.enc');

    if (fs.existsSync(keyFile)) {
      return safeStorage.decryptString(fs.readFileSync(keyFile));
    }

    const newKey = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, safeStorage.encryptString(newKey), { mode: 0o600 });

    return newKey;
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

  setHardwareAcceleration(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), hardwareAcceleration: enabled });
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
