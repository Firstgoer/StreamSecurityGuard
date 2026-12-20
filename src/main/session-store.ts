import ElectronStore from 'electron-store';
import { app, safeStorage } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';
import { isNewerVersion } from './version';
import { StoredData, Session, Preset, Preferences, Quality, AudioMode, MinAutoQuality, WindowBounds, SlotBounds, CHAT_WIDTH_MIN, CHAT_WIDTH_MAX, RECENT_CHANNELS_MAX } from '../shared/types';

const DEFAULTS: StoredData = {
  auth: null,
  lastSession: null,
  presets: [],
  preferences: { chatPanelOpen: false, defaultQuality: 'best', audioMode: 'multi', lowLatency: false, catchUp: true, savePauseState: true, saveQualityState: true, hardwareAcceleration: true, alwaysOnTop: false },
  streamQualities: {},
  channelVolumes: {},
  windowBounds: null,
  lastRunVersion: null,
  chatPopoutBounds: null,
  recentChannels: [],
};

type ElectronStoreFix = {
  get<Key extends keyof StoredData>(key: Key): StoredData[Key];
  set<Key extends keyof StoredData>(key: Key, value?: StoredData[Key]): void;
}

// Renames a broken file to `<name>.broken-<timestamp>` next to it. Never deletes user data.
function moveAside(file: string): void {
  if (!fs.existsSync(file)) return;
  const target = `${file}.broken-${Date.now()}`;
  try {
    fs.renameSync(file, target);
    console.error(`[session-store] moved ${file} to ${target}`);
  } catch (err) {
    console.error(`[session-store] could not move ${file} aside:`, err);
  }
}

type WithStoreAPI = ElectronStore<StoredData> & ElectronStoreFix;

export class SessionStore {
  private store: WithStoreAPI;

  constructor() {
    const encryptionKey = SessionStore.getOrCreateEncryptionKey();
    const create = () => new ElectronStore<StoredData>({
      defaults: DEFAULTS,
      encryptionKey,
    }) as WithStoreAPI;
    try {
      this.store = create();
    } catch (err) {
      // Unreadable or corrupt settings must not stop the app from starting: keep the file
      // for the user (renamed, never deleted) and start over with defaults.
      console.error('[session-store] settings file could not be loaded, starting with defaults:', err);
      moveAside(SessionStore.configFile());
      this.store = create();
    }
  }

  private static configFile(): string {
    return path.join(app.getPath('userData'), 'config.json');
  }

  // Returns OS-backed safeStorage key; falls back to legacy key if unavailable.
  private static getOrCreateEncryptionKey(): string {
    if (!safeStorage.isEncryptionAvailable()) {
      return 'ssg-v1';
    }

    const keyFile = path.join(app.getPath('userData'), 'ssg-key.enc');

    if (fs.existsSync(keyFile)) {
      try {
        return safeStorage.decryptString(fs.readFileSync(keyFile));
      } catch (err) {
        // Without the key the settings file cannot be read either: set both aside together
        // so they can still be recovered, then continue with a fresh key and defaults.
        console.error('[session-store] encryption key could not be read, starting with defaults:', err);
        moveAside(keyFile);
        moveAside(SessionStore.configFile());
      }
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
  setCatchUp(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), catchUp: enabled });
  }
  setMinAutoQuality(min: MinAutoQuality): void {
    this.store.set('preferences', { ...this.getPreferences(), minAutoQuality: min });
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

  setAlwaysOnTop(enabled: boolean): void {
    this.store.set('preferences', { ...this.getPreferences(), alwaysOnTop: enabled });
  }

  /** Chat panel width, rounded and clamped to CHAT_WIDTH_MIN–CHAT_WIDTH_MAX; a non-number is ignored. */
  setChatPanelWidth(width: number): void {
    if (typeof width !== 'number' || !Number.isFinite(width)) return;
    const w = Math.round(Math.min(CHAT_WIDTH_MAX, Math.max(CHAT_WIDTH_MIN, width)));
    this.store.set('preferences', { ...this.getPreferences(), chatPanelWidth: w });
  }

  getChatPopoutBounds(): SlotBounds | null {
    return (this.store.get('chatPopoutBounds') as SlotBounds | null) ?? null;
  }
  saveChatPopoutBounds(bounds: SlotBounds): void {
    this.store.set('chatPopoutBounds', bounds);
  }

  getRecentChannels(): string[] {
    const list = this.store.get('recentChannels') as string[] | undefined;
    return Array.isArray(list) ? list : [];
  }
  /** Put `channel` (lowercased) first in the recent list, dropping an older entry and the oldest beyond RECENT_CHANNELS_MAX. */
  addRecentChannel(channel: string): void {
    if (typeof channel !== 'string' || !channel) return;
    const name = channel.toLowerCase();
    const list = this.getRecentChannels();
    if (list[0] === name) return;
    this.store.set('recentChannels', [name, ...list.filter(c => c !== name)].slice(0, RECENT_CHANNELS_MAX));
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

  getChannelVolumes(): Record<string, number> {
    return (this.store.get('channelVolumes') as Record<string, number>) ?? {};
  }
  /** Remember `channel`'s volume (clamped to 0–1). An empty name or a non-number is ignored. */
  setChannelVolume(channel: string, volume: number): void {
    if (typeof channel !== 'string' || !channel || typeof volume !== 'number' || !Number.isFinite(volume)) return;
    const v = Math.min(1, Math.max(0, volume));
    this.store.set('channelVolumes', { ...this.getChannelVolumes(), [channel.toLowerCase()]: v });
  }
  clearChannelVolumes(): void {
    this.store.set('channelVolumes', {});
  }

  getWindowBounds(): WindowBounds | null {
    return (this.store.get('windowBounds') as WindowBounds | null) ?? null;
  }
  saveWindowBounds(bounds: WindowBounds): void {
    this.store.set('windowBounds', bounds);
  }

  /**
   * Records this launch's app version. Returns it when the previous launch ran an older
   * version (the app was updated), else null: also on the first launch ever, when there is no
   * previous version to compare with.
   */
  recordRunVersion(current: string): string | null {
    const previous = (this.store.get('lastRunVersion') as string | null) ?? null;
    if (previous !== current) this.store.set('lastRunVersion', current);
    return previous && isNewerVersion(current, previous) ? current : null;
  }
}
