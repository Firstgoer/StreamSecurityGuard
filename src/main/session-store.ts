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

export class SessionStore {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private store: any;

  constructor() {
    this.store = new ElectronStore<StoredData>({
      defaults: DEFAULTS,
      encryptionKey: 'ssg-v1',
    });
  }

  getAuth(): StoredData['auth'] { return this.store.get('auth') as StoredData['auth']; }
  setAuth(auth: StoredData['auth']): void { this.store.set('auth', auth as any); }

  getLastSession(): Session | null { return this.store.get('lastSession') as Session | null; }
  saveLastSession(session: Session): void { this.store.set('lastSession', session as any); }

  getPresets(): Preset[] { return (this.store.get('presets') as Preset[]) ?? []; }
  savePreset(preset: Preset): void {
    const presets = this.getPresets().filter(p => p.name !== preset.name);
    this.store.set('presets', [...presets, preset] as any);
  }
  loadPreset(name: string): Preset | undefined {
    return this.getPresets().find(p => p.name === name);
  }
  deletePreset(name: string): void {
    this.store.set('presets', this.getPresets().filter(p => p.name !== name) as any);
  }

  getPreferences(): Preferences {
    return (this.store.get('preferences') as Preferences) ?? DEFAULTS.preferences;
  }
  setDefaultQuality(q: Quality): void {
    this.store.set('preferences', { ...this.getPreferences(), defaultQuality: q } as any);
  }
  setAudioMode(mode: AudioMode): void {
    this.store.set('preferences', { ...this.getPreferences(), audioMode: mode } as any);
  }
  setLowLatency(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), lowLatency: enabled } as any);
  }
  setChatPanelOpen(open: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), chatPanelOpen: open } as any);
  }
  setSavePauseState(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), savePauseState: enabled } as any);
  }
  setSaveQualityState(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), saveQualityState: enabled } as any);
  }

  setLocale(locale: 'en' | 'ru'): void {
    this.store.set('preferences', { ...this.getPreferences(), locale } as any);
  }

  getStreamQualities(): Record<string, Quality> {
    return (this.store.get('streamQualities') as Record<string, Quality>) ?? {};
  }
  setStreamQuality(channel: string, quality: Quality): void {
    this.store.set('streamQualities', { ...this.getStreamQualities(), [channel]: quality } as any);
  }
  clearStreamQualities(): void {
    this.store.set('streamQualities', {} as any);
  }

  getWindowBounds(): WindowBounds | null {
    return (this.store.get('windowBounds') as WindowBounds | null) ?? null;
  }
  saveWindowBounds(bounds: WindowBounds): void {
    this.store.set('windowBounds', bounds as any);
  }
}
