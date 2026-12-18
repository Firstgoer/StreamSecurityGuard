import 'electron-log/preload';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from './shared/ipc-channels';
import type {SlotBounds, Quality, AudioMode, Session, Preset, Preferences, DeviceCodeInfo} from './shared/types';
import type {AuthInfo, StreamlinkStatus, UpdateInfo} from "./renderer/store/ui-store";

const electronApi = {
  // Stats
  setStatsEnabled: (slotIndex: number, enabled: boolean) =>
      ipcRenderer.invoke(IPC.SET_STATS_ENABLED, slotIndex, enabled),

  // Stream control
  addStream:     (slotIndex: number, channel: string, quality: Quality) =>
      ipcRenderer.invoke(IPC.ADD_STREAM, slotIndex, channel, quality),
  removeStream:  (slotIndex: number) =>
      ipcRenderer.invoke(IPC.REMOVE_STREAM, slotIndex),
  refreshStream: (slotIndex: number, channel: string, quality: Quality) =>
      ipcRenderer.invoke(IPC.REFRESH_STREAM, slotIndex, channel, quality),
  setQuality:    (slotIndex: number, channel: string, quality: Quality) =>
      ipcRenderer.invoke(IPC.SET_QUALITY, slotIndex, channel, quality),
  setMute:       (slotIndex: number, muted: boolean) =>
      ipcRenderer.invoke(IPC.SET_MUTE, slotIndex, muted),
  setVolume:     (slotIndex: number, volume: number) =>
      ipcRenderer.invoke(IPC.SET_VOLUME, slotIndex, volume),
  setPaused:     (slotIndex: number, paused: boolean) =>
      ipcRenderer.invoke(IPC.SET_PAUSED, slotIndex, paused),
  magnifySlot:   (slotIndex: number, bounds: SlotBounds) =>
      ipcRenderer.invoke(IPC.MAGNIFY_SLOT, slotIndex, bounds),
  demagnifySlot: (slotIndex: number) =>
      ipcRenderer.invoke(IPC.DEMAGNIFY_SLOT, slotIndex),
  swapStreams:   (boundsMap: Record<number, SlotBounds>) =>
      ipcRenderer.invoke(IPC.SWAP_STREAMS, boundsMap),
  updateBounds:  (boundsMap: Record<number, SlotBounds>) =>
      ipcRenderer.invoke(IPC.UPDATE_BOUNDS, boundsMap),

  // Slot count / edit mode
  setSlotCount:   (boundsMap: Record<number, SlotBounds>, removedSlots: number[]) =>
      ipcRenderer.invoke(IPC.SET_SLOT_COUNT, boundsMap, removedSlots),
  enterEditMode:  () => ipcRenderer.invoke(IPC.ENTER_EDIT_MODE),
  exitEditMode:   () => ipcRenderer.invoke(IPC.EXIT_EDIT_MODE),

  // Preferences
  setDefaultQuality:    (q: Quality) => ipcRenderer.invoke(IPC.SET_DEFAULT_QUALITY, q),
  setAudioMode:         (mode: AudioMode) => ipcRenderer.invoke(IPC.SET_AUDIO_MODE, mode),
  setLowLatency:        (enabled: boolean) => ipcRenderer.invoke(IPC.SET_LOW_LATENCY, enabled),
  setStreamQuality:     (channel: string, quality: Quality) => ipcRenderer.invoke(IPC.SET_STREAM_QUALITY, channel, quality),
  clearStreamQualities: () => ipcRenderer.invoke(IPC.CLEAR_STREAM_QUALITIES),
  setSavePauseState:    (enabled: boolean) => ipcRenderer.invoke(IPC.SET_SAVE_PAUSE_STATE, enabled),
  setSaveQualityState:      (enabled: boolean) => ipcRenderer.invoke(IPC.SET_SAVE_QUALITY_STATE, enabled),
  setChatPanelOpen:         (v: boolean) => ipcRenderer.invoke(IPC.SET_CHAT_PANEL_OPEN, v),
  setLocale:                (locale: 'en' | 'ru') => ipcRenderer.invoke(IPC.SET_LOCALE, locale),
  setHardwareAcceleration:  (enabled: boolean) => ipcRenderer.invoke(IPC.SET_HARDWARE_ACCELERATION, enabled),
  restartApp:               () => ipcRenderer.invoke(IPC.RESTART_APP),
  getAvailableQualities:    (channel: string) => ipcRenderer.invoke(IPC.GET_AVAILABLE_QUALITIES, channel),
  getStreamInfo:            (channel: string): Promise<{ viewerCount: number; startedAt: string } | null> => ipcRenderer.invoke(IPC.GET_STREAM_INFO, channel),

  // Session + presets
  saveSession:   (session: Session) => ipcRenderer.invoke(IPC.SAVE_SESSION, session),
  loadSession:   () => ipcRenderer.invoke(IPC.LOAD_SESSION),
  savePreset:    (preset: Preset) => ipcRenderer.invoke(IPC.SAVE_PRESET, preset),
  loadPreset:    (name: string) => ipcRenderer.invoke(IPC.LOAD_PRESET, name),
  deletePreset:  (name: string) => ipcRenderer.invoke(IPC.DELETE_PRESET, name),

  // Auth
  getAuth:      () => ipcRenderer.invoke(IPC.AUTH_GET),
  login:        (): Promise<DeviceCodeInfo | null> => ipcRenderer.invoke(IPC.AUTH_LOGIN),
  cancelLogin:  () => ipcRenderer.invoke(IPC.AUTH_LOGIN_CANCEL),
  logout:       () => ipcRenderer.invoke(IPC.AUTH_LOGOUT),
  getFollowing: (): Promise<{ live: { login: string; title: string }[]; offline: string[] }> => ipcRenderer.invoke(IPC.GET_FOLLOWING),

  // Push events: main → renderer
  onStreamStatus:   (cb: (slotIndex: number, status: string) => void) => {
      ipcRenderer.on(IPC.STREAM_STATUS, (_e, idx, status) => cb(idx, status));
    },
  onStreamDelay:    (cb: (slotIndex: number, delay: number) => void) => {
      ipcRenderer.on(IPC.STREAM_DELAY, (_e, idx, delay) => cb(idx, delay));
    },
  onStreamStats:    (cb: (slotIndex: number, stats: { width: number; height: number; bufferLength: number; bandwidth: number }) => void) => {
      ipcRenderer.on(IPC.STREAM_STATS, (_e, idx, stats) => cb(idx, stats));
    },
  onAuthChanged:    (cb: (auth: AuthInfo) => void) => {
      ipcRenderer.on(IPC.AUTH_CHANGED, (_e, auth) => cb(auth));
    },
  onLoginFailed:    (cb: () => void) => {
      ipcRenderer.on(IPC.AUTH_LOGIN_FAILED, () => cb());
    },
  onTokenRefreshed: (cb: () => void) => {
      ipcRenderer.on(IPC.TOKEN_REFRESHED, () => cb());
    },
  onFollowingList:  (cb: (channels: string[]) => void) => {
      ipcRenderer.on(IPC.FOLLOWING_LIST, (_e, channels) => cb(channels));
    },
  onPrefsInit:      (cb: (prefs: Preferences, presets: Preset[], streamQualities: Record<string, Quality>, appVersion: string, appliedHardwareAcceleration: boolean) => void) => {
      ipcRenderer.on('prefs:init', (_e, prefs, presets, streamQualities, appVersion, appliedHardwareAcceleration) => cb(prefs, presets, streamQualities, appVersion, appliedHardwareAcceleration));
    },
  onStreamlinkStatus: (cb: (status: StreamlinkStatus) => void) => {
      ipcRenderer.on(IPC.STREAMLINK_STATUS, (_e, status) => cb(status));
    },
  onUpdateAvailable: (cb: (info: { app?: UpdateInfo; streamlink?: UpdateInfo }) => void) => {
      ipcRenderer.on(IPC.UPDATE_AVAILABLE, (_e, info) => cb(info));
    },
  onUpdateReady: (cb: () => void) => {
      ipcRenderer.on(IPC.UPDATE_READY, () => cb());
    },
  onUpdateProgress: (cb: (percent: number) => void) => {
      ipcRenderer.on(IPC.UPDATE_PROGRESS, (_e, percent) => cb(percent));
    },
  onUpdateFailed: (cb: () => void) => {
      ipcRenderer.on(IPC.UPDATE_FAILED, () => cb());
    },
  installUpdate: () => ipcRenderer.invoke(IPC.INSTALL_UPDATE),

  openExternal: (url: string) => ipcRenderer.invoke(IPC.OPEN_EXTERNAL, url),
  copyText:     (text: string) => ipcRenderer.invoke(IPC.CLIPBOARD_WRITE, text),
  chatUpdate: (args: { open: boolean; channel: string | null; x: number; y: number; width: number; height: number }) =>
      ipcRenderer.invoke(IPC.CHAT_UPDATE, args),
  setModalOpen: (open: boolean) => ipcRenderer.invoke(IPC.SET_MODAL_OPEN, open),
  setAlwaysOnTop: (value: boolean) => ipcRenderer.invoke(IPC.SET_ALWAYS_ON_TOP, value),
}

export type ElectronAPI = typeof electronApi;

contextBridge.exposeInMainWorld('electronAPI', electronApi);
