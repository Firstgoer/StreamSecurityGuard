import React, { useEffect, useRef, useState } from 'react';
import { layoutStore } from './store/layout-store';
import { streamsStore } from './store/streams-store';
import { audioStore } from './store/audio-store';
import { uiStore } from './store/ui-store';
import { QUALITIES, Quality, Session, StreamStatus, SlotBounds, CHAT_PANEL_WIDTH } from '../shared/types';
import { computeLayout, isChatShown } from './layout/compute-layout';
import StreamSlot from './components/StreamSlot';
import TopBar from './components/TopBar';
import EditMode from './components/EditMode';
import SettingsPanel from './components/SettingsPanel';
import HelpOverlay from './components/HelpOverlay';
import ImportPresetModal from './components/ImportPresetModal';
import type {ElectronAPI} from "../preload";

declare const window: Window & { electronAPI: ElectronAPI };

/** The session as it would be saved right now. */
function currentSession(): Session {
  const { slotCount, mainSlot } = layoutStore.getState();
  const slots = streamsStore.getState().slots;
  const { audioSlot, unmutedSlots } = audioStore.getState();
  return {
    slotCount,
    streams: slots.map(s => s.channel),
    mainSlot,
    audioSlot,
    mutedSlots: Array.from(unmutedSlots),
    volumes: slots.map(s => s.volume),
    pausedSlots: uiStore.getState().savePauseState
      ? slots.map((s, i) => s.status === 'paused' ? i : -1).filter(i => i >= 0)
      : [],
  };
}

export default function App() {
  const { slotCount, mainSlot, windowWidth, windowHeight, setWindowSize } = layoutStore();
  const { slots } = streamsStore();
  const { chatOpen, editMode, settingsOpen, helpOpen, importOpen, statsOpen, magnifiedSlot, savePauseState } = uiStore();
  const audioMode = audioStore(s => s.mode);
  const audioSlot = audioStore(s => s.audioSlot);
  const unmutedSlots = audioStore(s => s.unmutedSlots);
  const [sessionReady, setSessionReady] = useState(false);
  const pausedOnRestoreRef = useRef<Set<number>>(new Set());
  const prevStatsSlotRef = useRef<number | null>(null);

  const mainChannel = mainSlot !== null ? (slots[mainSlot]?.channel ?? null) : null;
  // Only the fields that end up in the saved session. Delay and status reports
  // replace `slots` every couple of seconds per stream; they must not trigger a save.
  const sessionKey = JSON.stringify({
    slotCount, mainSlot, audioMode, audioSlot,
    unmuted: Array.from(unmutedSlots).sort((a, b) => a - b),
    slots: slots.map(s => [s.channel, s.quality, s.volume, savePauseState && s.status === 'paused']),
  });
  const layout = computeLayout({
    slotCount, mainSlot, windowWidth, windowHeight,
    chatOpen: isChatShown(chatOpen, mainChannel),
  });

  useEffect(() => {
    const update = () => setWindowSize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [setWindowSize]);

  useEffect(() => {
    window.electronAPI.getAuth().then((auth) => {
      if (auth) {
        uiStore.getState().setAuth(auth);
      }
    });

    // Pull session instead of waiting for push event (avoids timing race)
    window.electronAPI.loadSession().then((session) => {
      if (session) {
        layoutStore.getState().setSlotCount(session.slotCount);
        layoutStore.getState().setMainSlot(session.mainSlot);
        streamsStore.getState().setSlotCount(session.slotCount);
        if (Array.isArray(session.mutedSlots)) {
          audioStore.getState().initUnmuted(session.mutedSlots);
        }
        // Keep the audio store's main/audio slot in step with the restored layout,
        // otherwise single mode plays slot 0 and multi mode leaves two streams audible.
        audioStore.getState().restoreSlots(session.mainSlot, session.audioSlot);
        if (Array.isArray(session.volumes)) {
          session.volumes.forEach((v: number, i: number) => {
            streamsStore.getState().setVolume(i, v);
          });
        }
        if (Array.isArray(session.pausedSlots) && uiStore.getState().savePauseState) {
          session.pausedSlots.forEach((i: number) => pausedOnRestoreRef.current.add(i));
        }
        session.streams.forEach((ch: string | null, i: number) => {
          if (ch) {
            const q = uiStore.getState().getSavedQuality(ch);
            streamsStore.getState().setChannel(i, ch, q);
            window.electronAPI.addStream(i, ch, q);
          }
        });
      }
      if (!session || session.streams.every((ch: string | null) => !ch)) uiStore.getState().setImportOpen(true);
      setSessionReady(true);
    });

    window.electronAPI.onStreamStatus((idx: number, status: string) => {
      streamsStore.getState().setStatus(idx, status as StreamStatus);
      if (status === 'playing') {
        // Restore correct mute/volume state (player always starts muted for autoplay).
        window.electronAPI.setMute(idx, audioStore.getState().isSlotMuted(idx));
        /* istanbul ignore next */
        window.electronAPI.setVolume(idx, streamsStore.getState().slots[idx]?.volume ?? 1);
        // Restore paused state from previous session.
        if (pausedOnRestoreRef.current.has(idx)) {
          pausedOnRestoreRef.current.delete(idx);
          window.electronAPI.setPaused(idx, true);
          streamsStore.getState().setStatus(idx, 'paused');
        }
        // Fetch available qualities once per channel (cache survives quality switches).
        const slot = streamsStore.getState().slots[idx];
        if (slot?.channel && slot.availableQualities === null) {
          const channel = slot.channel;
          window.electronAPI.getAvailableQualities(channel).then((raw: string[]) => {
            // The slot may have switched to another channel while the list was loading.
            if (streamsStore.getState().slots[idx]?.channel !== channel) return;
            if (raw.length > 0) {
              const available = QUALITIES.filter((q: Quality) =>
                q === 'best' || q === 'worst' ||
                raw.some((r: string) => r.replace(/\s*\([^)]*\)/g, '').trim() === q)
              );
              if (available.length > 0) streamsStore.getState().setAvailableQualities(idx, available);
            }
          }).catch((err: unknown) => { console.error('[qualities] fetch failed:', err); });
        }
      }
    });
    window.electronAPI.onStreamDelay((idx: number, delay: number) => {
      streamsStore.getState().setDelay(idx, delay);
    });
    window.electronAPI.onStreamRetry((idx, at) => {
      streamsStore.getState().setRetryAt(idx, at);
    });

    window.electronAPI.onAuthChanged((auth) => {
      uiStore.getState().setAuth(auth);
    });

    window.electronAPI.onLoginFailed(() => {
      uiStore.getState().setDeviceLogin(null);
      uiStore.getState().setLoginFailed(true);
    });

    window.electronAPI.onTokenRefreshed(() => {
      const slots = streamsStore.getState().slots;
      slots.forEach((slot, i) => {
        if (slot.channel) {
          streamsStore.getState().setChannel(i, slot.channel, slot.quality);
          window.electronAPI.refreshStream(i, slot.channel, slot.quality);
        }
      });
    });

    window.electronAPI.onStreamlinkStatus((status) => {
      uiStore.getState().setStreamlinkStatus(status);
    });

    window.electronAPI.onUpdateAvailable((info) => {
      uiStore.getState().setUpdateInfo(info);
    });

    window.electronAPI.onUpdateReady(() => {
      uiStore.getState().setUpdateReady(true);
    });

    window.electronAPI.onUpdateProgress((percent) => {
      uiStore.getState().setUpdateProgress(percent);
    });

    window.electronAPI.onUpdateFailed(() => {
      uiStore.getState().setUpdateFailed(true);
    });

    window.electronAPI.onPrefsInit((prefs, presets, streamQualities, appVersion: string, appliedHardwareAcceleration: boolean) => {
      if (appVersion) uiStore.getState().setAppVersion(appVersion);
      audioStore.getState().setMode(prefs.audioMode);
      uiStore.getState().setChatOpen(prefs.chatPanelOpen);
      uiStore.getState().setLowLatency(prefs.lowLatency ?? false);
      uiStore.getState().setSavePauseState(prefs.savePauseState ?? true);
      uiStore.getState().setSaveQualityState(prefs.saveQualityState ?? true);
      uiStore.getState().setPresets(presets ?? []);
      uiStore.getState().setStreamQualities(streamQualities ?? {});
      uiStore.getState().setDefaultQuality(prefs.defaultQuality ?? 'best');
      uiStore.getState().setLocale(prefs.locale ?? 'en');
      uiStore.getState().setHardwareAcceleration(prefs.hardwareAcceleration ?? true);
      uiStore.getState().setAppliedHardwareAcceleration(appliedHardwareAcceleration);
    });

    // Release magnifier on middle-button up anywhere in the window
    window.addEventListener('mouseup', (e: MouseEvent) => {
      if (e.button !== 2) return;
      const idx = uiStore.getState().magnifiedSlot;
      if (idx !== null) {
        uiStore.getState().setMagnifiedSlot(null);
        window.electronAPI.demagnifySlot(idx);
      }
    });

    // Keyboard shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      const {
        editMode, settingsOpen, helpOpen, importOpen,
        setHelpOpen, setEditMode, setChatOpen, setSettingsOpen, setImportOpen,
      } = uiStore.getState();
      const { mainSlot, setMainSlot } = layoutStore.getState();
      const slots = streamsStore.getState().slots;
      const mainChannel = mainSlot !== null ? slots[mainSlot]?.channel : null;

      if (importOpen) {
        if (e.key === 'Escape') setImportOpen(false);
        return;
      }
      if (e.key === '?') { setHelpOpen(!helpOpen); return; }
      if (e.key === 'Escape') {
        if (helpOpen) { setHelpOpen(false); return; }
        if (settingsOpen) { setSettingsOpen(false); return; }
      }
      if (editMode && !helpOpen && (e.key === 'Escape' || e.key.toUpperCase() === 'E')) {
        window.electronAPI.exitEditMode();
        setEditMode(false);
        return;
      }
      if (helpOpen || editMode || settingsOpen) return;

      switch (e.key.toUpperCase()) {
        case 'E':
          window.electronAPI.enterEditMode();
          setEditMode(true);
          break;
        case 'C': setChatOpen(!uiStore.getState().chatOpen); break;
        case 'D': setMainSlot(null); break;
        case 'R':
          if (mainSlot !== null && mainChannel)
            window.electronAPI.refreshStream(mainSlot, mainChannel, slots[mainSlot].quality);
          break;
        case 'M':
          if (mainSlot !== null) {
            const { mode, toggleMute, audioSlot, singleMuted, setSingleMuted, setAudioSlot } = audioStore.getState();
            if (mode === 'multi') {
              toggleMute(mainSlot);
              window.electronAPI.setMute(mainSlot, audioStore.getState().isSlotMuted(mainSlot));
            } else if (mainSlot === audioSlot) {
              setSingleMuted(!singleMuted);
              window.electronAPI.setMute(mainSlot, !singleMuted);
            } else {
              setAudioSlot(mainSlot);
              for (let i = 0; i < slots.length; i++) window.electronAPI.setMute(i, i !== mainSlot);
            }
          }
          break;
        case ' ':
          e.preventDefault();
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Save session on unload
    window.addEventListener('beforeunload', () => {
      window.electronAPI.saveSession(currentSession());
    });

    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Persist chat panel open state whenever it changes
  useEffect(() => {
    if (!sessionReady) return;
    window.electronAPI.setChatPanelOpen(chatOpen);
  }, [chatOpen, sessionReady]);

  // Auto-save whenever a persisted field changes, but not before the session is restored.
  useEffect(() => {
    if (!sessionReady) return;
    window.electronAPI.saveSession(currentSession());
  }, [sessionKey, sessionReady]);

  const prevBoundsRef = useRef<string>('');
  useEffect(() => {
    const boundsMap: Record<number, SlotBounds> = {};
    layout.slots.forEach((b, i) => { boundsMap[i] = b; });
    const key = JSON.stringify(boundsMap);
    if (key !== prevBoundsRef.current) {
      prevBoundsRef.current = key;
      window.electronAPI.updateBounds(boundsMap);
    }
  }, [layout]);

  useEffect(() => {
    window.electronAPI.chatUpdate({
      open: chatOpen,
      channel: mainChannel,
      x: windowWidth - CHAT_PANEL_WIDTH,
      y: 48,
      width: CHAT_PANEL_WIDTH,
      height: windowHeight - 48,
    });
  }, [chatOpen, mainChannel, windowWidth, windowHeight]);

  // Keep modal z-order correct relative to the chat view.
  // chatOpen is included so that if a modal is already open when chat is toggled,
  // the correct z-order is applied immediately after the chat view is created.
  useEffect(() => {
    window.electronAPI.setModalOpen(settingsOpen || helpOpen || editMode || importOpen);
  }, [settingsOpen, helpOpen, editMode, importOpen, chatOpen]);

  // Enable stats on the current main slot; disable it on the slot that was main before.
  useEffect(() => {
    const prev = prevStatsSlotRef.current;
    if (prev !== null && prev !== mainSlot) {
      window.electronAPI.setStatsEnabled(prev, false);
    }
    if (mainSlot !== null) {
      window.electronAPI.setStatsEnabled(mainSlot, statsOpen);
    }
    prevStatsSlotRef.current = mainSlot;
  }, [statsOpen, mainSlot]);

  const magnW = Math.round(windowWidth * 0.6);
  const magnH = Math.round(magnW * 9 / 16);
  const magnX = Math.round((windowWidth - magnW) / 2);
  const magnY = Math.round((windowHeight - magnH) / 2);

  return (
    <div style={{ position: 'relative', width: windowWidth, height: windowHeight, background: 'transparent', userSelect: 'none' }}>
      <TopBar mainBounds={mainSlot !== null ? layout.slots[mainSlot] : undefined} />
      {slots.map((slot, i) => (
        <StreamSlot key={i} slotIndex={i} bounds={layout.slots[i]} isMain={mainSlot === i} />
      ))}
      {magnifiedSlot !== null && (
        <>
          {slots[magnifiedSlot]?.channel && (
            <div style={{
              position: 'absolute', left: magnX, top: magnY - 34, width: magnW,
              display: 'flex', justifyContent: 'center',
              pointerEvents: 'none', zIndex: 50,
            }}>
              <span style={{
                color: '#fff', fontSize: 14, fontFamily: 'system-ui', fontWeight: 500,
                background: 'rgba(0,0,0,0.65)', borderRadius: 4, padding: '4px 12px',
              }}>
                {slots[magnifiedSlot]!.channel}
              </span>
            </div>
          )}
          <div style={{
            position: 'absolute', left: magnX, top: magnY, width: magnW, height: magnH,
            border: '2px solid rgba(255,255,255,0.25)', borderRadius: 4,
            pointerEvents: 'none', zIndex: 50,
          }} />
        </>
      )}
      {editMode && <EditMode />}
      {settingsOpen && <SettingsPanel />}
      {helpOpen && <HelpOverlay />}
      {importOpen && <ImportPresetModal onClose={() => uiStore.getState().setImportOpen(false)} />}
    </div>
  );
}
