import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from './shared/ipc-channels';
import type {SlotBounds, Quality, AudioMode, Session, Preset, Preferences} from './shared/types';
import type {AuthInfo, StreamlinkStatus, UpdateInfo} from "./renderer/store/ui-store";

const electronApi = {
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
  setLocale:                (locale: 'en' | 'ru') => ipcRenderer.invoke(IPC.SET_LOCALE, locale),
  getAvailableQualities:    (channel: string) => ipcRenderer.invoke(IPC.GET_AVAILABLE_QUALITIES, channel),
  getStreamInfo:            (channel: string) => ipcRenderer.invoke(IPC.GET_STREAM_INFO, channel),

  // Session + presets
  saveSession:   (session: Session) => ipcRenderer.invoke(IPC.SAVE_SESSION, session),
  loadSession:   () => ipcRenderer.invoke(IPC.LOAD_SESSION),
  savePreset:    (preset: Preset) => ipcRenderer.invoke(IPC.SAVE_PRESET, preset),
  loadPreset:    (name: string) => ipcRenderer.invoke(IPC.LOAD_PRESET, name),
  deletePreset:  (name: string) => ipcRenderer.invoke(IPC.DELETE_PRESET, name),

  // Auth
  getAuth:      () => ipcRenderer.invoke(IPC.AUTH_GET),
  login:        () => ipcRenderer.invoke(IPC.AUTH_LOGIN),
  logout:       () => ipcRenderer.invoke(IPC.AUTH_LOGOUT),
  getFollowing: () => ipcRenderer.invoke(IPC.GET_FOLLOWING),

  // Push events: main → renderer
  onStreamStatus:   (cb: (slotIndex: number, status: string) => void) =>
      ipcRenderer.on(IPC.STREAM_STATUS, (_e, idx, status) => cb(idx, status)),
  onStreamDelay:    (cb: (slotIndex: number, delay: number) => void) =>
      ipcRenderer.on(IPC.STREAM_DELAY, (_e, idx, delay) => cb(idx, delay)),
  onAuthChanged:    (cb: (auth: AuthInfo) => void) =>
      ipcRenderer.on(IPC.AUTH_CHANGED, (_e, auth) => cb(auth)),
  onTokenRefreshed: (cb: () => void) =>
      ipcRenderer.on(IPC.TOKEN_REFRESHED, () => cb()),
  onFollowingList:  (cb: (channels: string[]) => void) =>
      ipcRenderer.on(IPC.FOLLOWING_LIST, (_e, channels) => cb(channels)),
  onPrefsInit:      (cb: (prefs: Preferences, presets: Preset[], streamQualities: Record<string, Quality>, appVersion: string) => void) =>
      ipcRenderer.on('prefs:init', (_e, prefs, presets, streamQualities, appVersion) => cb(prefs, presets, streamQualities, appVersion)),
  onStreamlinkStatus: (cb: (status: StreamlinkStatus) => void) =>
      ipcRenderer.on(IPC.STREAMLINK_STATUS, (_e, status) => cb(status)),
  onUpdateAvailable: (cb: (info: { app?: UpdateInfo; streamlink?: UpdateInfo }) => void) =>
      ipcRenderer.on(IPC.UPDATE_AVAILABLE, (_e, info) => cb(info)),

  openExternal: (url: string) => ipcRenderer.invoke(IPC.OPEN_EXTERNAL, url),
  chatUpdate: (args: { open: boolean; channel: string | null; x: number; y: number; width: number; height: number }) =>
      ipcRenderer.invoke(IPC.CHAT_UPDATE, args),
}

export type ElectronAPI = typeof electronApi;

contextBridge.exposeInMainWorld('electronAPI', electronApi);
