import React, { useEffect, useRef, useState } from 'react';
import { layoutStore } from './store/layout-store';
import { streamsStore } from './store/streams-store';
import { audioStore } from './store/audio-store';
import { uiStore } from './store/ui-store';
import { Session, StreamStatus, CHAT_PANEL_WIDTH } from '../shared/types';
import { chatPanelRects, clampChatWidth } from './layout/chat-panel';
import { computeLayout, isChatShown, magnifierRect, toBoundsMap } from './layout/compute-layout';
import { statsStore } from './store/stats-store';
import { playerMuted, toggleMute } from './actions/audio';
import { installWallKeys } from './actions/wall-keys';
import { displayName } from './display-name';
import { flushChannelVolumes } from './actions/channel-volume';
import {
  addTarget, changeVolume, chatTarget, endQuickLook, focusedTile, makeMain, quickLook, refreshTile,
  tileElement, togglePause, VOLUME_STEP,
} from './actions/tiles';
import { ARROW_DIRECTIONS, neighbourTile } from './layout/tile-navigation';
import StreamSlot from './components/StreamSlot';
import TopBar from './components/TopBar';
import EditMode from './components/EditMode';
import SettingsPanel from './components/SettingsPanel';
import HelpOverlay from './components/HelpOverlay';
import InstallingUpdateCard from './components/InstallingUpdateCard';
import AddStreamsDialog from './components/add-streams/AddStreamsDialog';
import ChatPanelChrome from './components/ChatPanelChrome';
import TileHighlights from './components/TileHighlights';
import { useWindowTitle } from './hooks/useWindowTitle';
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
  const { chatOpen, chatWidth: savedChatWidth, chatResizing, editMode, settingsOpen, helpOpen, statsOpen, magnifiedSlot, savePauseState, addStreams, installingUpdate } = uiStore();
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
  const chatShown = isChatShown(chatOpen, mainChannel);
  const chatWidth = clampChatWidth(savedChatWidth, windowWidth);
  const chatRects = chatPanelRects(windowWidth, windowHeight, chatWidth);
  const layout = computeLayout({ slotCount, mainSlot, windowWidth, windowHeight, chatOpen: chatShown, chatWidth });
  useWindowTitle();
  // Arrow-key tile navigation runs in a window listener; it needs the current tile positions.
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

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

    // Settings > About: pulled too, since the PREFS_INIT / STREAMLINK_STATUS pushes may have come
    // before this subscribed (or before a renderer reload). Main answers in order with its pushes,
    // so a status in the reply is never older than one already received.
    window.electronAPI.getAppInfo().then((info) => {
      if (info?.appVersion) uiStore.getState().setAppVersion(info.appVersion);
      if (info?.streamlinkStatus) uiStore.getState().setStreamlinkStatus(info.streamlinkStatus);
      if (info?.updatedTo) uiStore.getState().setUpdatedTo(info.updatedTo);
    }).catch((err: unknown) => { console.error('[app-info] fetch failed:', err); });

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
        if (Array.isArray(session.pausedSlots) && uiStore.getState().savePauseState) {
          session.pausedSlots.forEach((i: number) => pausedOnRestoreRef.current.add(i));
        }
        session.streams.forEach((ch: string | null, i: number) => {
          if (ch) {
            const q = uiStore.getState().getSavedQuality(ch);
            // The channel's remembered volume wins; the session's per-tile one is the fallback (older data).
            const saved = Array.isArray(session.volumes) ? session.volumes[i] : undefined;
            const v = uiStore.getState().getSavedVolume(ch, typeof saved === 'number' ? saved : 1);
            streamsStore.getState().setChannel(i, ch, q, v);
            window.electronAPI.addStream(i, ch, q);
          }
        });
      }
      // First run (or nothing saved): the Add streams panel on its Paste list tab.
      if (!session || session.streams.every((ch: string | null) => !ch)) uiStore.getState().openAddStreams(null, 'paste');
      setSessionReady(true);
    });

    const { electronAPI: api } = window;
    const unsubscribers = [
      api.onStreamStatus((idx, status, reason) => {
        streamsStore.getState().setStatus(idx, status as StreamStatus, reason);
        if (status === 'playing') {
          // Restore correct mute/volume state (player always starts muted for autoplay).
          window.electronAPI.setMute(idx, playerMuted(idx));
          /* istanbul ignore next */
          window.electronAPI.setVolume(idx, streamsStore.getState().slots[idx]?.volume ?? 1);
          // Restore paused state from previous session.
          if (pausedOnRestoreRef.current.has(idx)) {
            pausedOnRestoreRef.current.delete(idx);
            window.electronAPI.setPaused(idx, true);
            streamsStore.getState().setStatus(idx, 'paused');
          }
        }
      }),
      api.onStreamDelay((idx: number, delay: number) => {
        streamsStore.getState().setDelay(idx, delay);
      }),
      api.onStreamRetry((idx, at) => {
        streamsStore.getState().setRetryAt(idx, at);
      }),
      // The channel's renditions: from the player's levels, or streamlink's list (fallback).
      api.onStreamQualities((idx, qualities) => {
        if (qualities.length > 0) streamsStore.getState().setAvailableQualities(idx, qualities);
      }),
      api.onStreamMeta((idx, meta) => {
        streamsStore.getState().setMeta(idx, meta);
      }),
      api.onStreamLevel((idx, level) => {
        streamsStore.getState().setPlayingLevel(idx, level);
      }),
      api.onStreamFrozen((idx, frozen) => {
        streamsStore.getState().setFrozen(idx, frozen);
      }),
      // One listener for every tile's stats; StreamSlot reads its own entry.
      api.onStreamStats((idx, stats) => {
        statsStore.getState().setStats(idx, stats);
      }),

      api.onAuthChanged((auth) => {
        uiStore.getState().setAuth(auth);
      }),

      api.onLoginFailed(() => {
        uiStore.getState().setDeviceLogin(null);
        uiStore.getState().setLoginFailed(true);
      }),

      api.onStreamlinkStatus((status) => {
        uiStore.getState().setStreamlinkStatus(status);
      }),

      api.onUpdateAvailable((info) => {
        uiStore.getState().setUpdateInfo(info);
      }),

      api.onUpdateReady(() => {
        uiStore.getState().setUpdateReady(true);
      }),

      api.onUpdateProgress((percent) => {
        uiStore.getState().setUpdateProgress(percent);
      }),

      api.onUpdateFailed(() => {
        uiStore.getState().setUpdateFailed(true);
      }),

      api.onPrefsInit((prefs, presets, streamQualities, appVersion: string, appliedHardwareAcceleration: boolean, channelVolumes) => {
        if (appVersion) uiStore.getState().setAppVersion(appVersion);
        audioStore.getState().setMode(prefs.audioMode);
        uiStore.getState().setChatOpen(prefs.chatPanelOpen);
        uiStore.getState().setChatWidth(prefs.chatPanelWidth ?? CHAT_PANEL_WIDTH);
        uiStore.getState().setLowLatency(prefs.lowLatency ?? false);
        uiStore.getState().setCatchUp(prefs.catchUp ?? true);
        uiStore.getState().setMinAutoQuality(prefs.minAutoQuality ?? 'any');
        uiStore.getState().setSavePauseState(prefs.savePauseState ?? true);
        uiStore.getState().setSaveQualityState(prefs.saveQualityState ?? true);
        uiStore.getState().setPresets(presets ?? []);
        uiStore.getState().setStreamQualities(streamQualities ?? {});
        uiStore.getState().setChannelVolumes(channelVolumes ?? {});
        uiStore.getState().setDefaultQuality(prefs.defaultQuality ?? 'best');
        uiStore.getState().setLocale(prefs.locale ?? 'en');
        uiStore.getState().setHardwareAcceleration(prefs.hardwareAcceleration ?? true);
        uiStore.getState().setAlwaysOnTop(prefs.alwaysOnTop ?? false);
        uiStore.getState().setAppliedHardwareAcceleration(appliedHardwareAcceleration);
      }),
    ];

    // Release magnifier on right-button up anywhere in the window
    const handleMouseUp = (e: MouseEvent) => {
      if (e.button !== 2) return;
      endQuickLook();
    };
    window.addEventListener('mouseup', handleMouseUp);

    // Hold Z: quick look like a right-hold. The tile overlays unmount meanwhile, so the
    // keyboard focus is put back on the tile when Z is released.
    let zHeld: { slot: number; refocus: boolean } | null = null;
    const releaseZ = () => {
      if (!zHeld) return;
      const { slot, refocus } = zHeld;
      zHeld = null;
      endQuickLook();
      if (refocus) requestAnimationFrame(() => tileElement(slot)?.focus());
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key.toUpperCase() === 'Z') releaseZ();
    };
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', releaseZ);

    // Keyboard shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const {
        editMode, settingsOpen, helpOpen, addStreams, installingUpdate,
        setHelpOpen, setEditMode, setChatOpen, setSettingsOpen, openAddStreams, closeAddStreams,
      } = uiStore.getState();
      // The app is about to quit for the installer: no shortcuts under the installing card.
      if (installingUpdate !== null) return;
      // The Add streams panel's fields have focus, so Esc is handled before the typing guard.
      // It closes only the panel: edit mode or Settings under it stay open.
      if (addStreams !== null) {
        if (e.key === 'Escape') closeAddStreams();
        return;
      }
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      const { mainSlot, setMainSlot } = layoutStore.getState();
      const slots = streamsStore.getState().slots;
      const mainChannel = mainSlot !== null ? slots[mainSlot]?.channel : null;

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
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const focused = focusedTile();
      // 1-9 pick tiles 1-9, 0 picks tile 10.
      if (/^[0-9]$/.test(e.key)) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        if (idx >= slots.length) return;
        makeMain(idx);
        // Keep the focus ring on the tile the user is working with.
        if (focused !== null) tileElement(idx)?.focus();
        return;
      }
      const dir = ARROW_DIRECTIONS[e.key];
      if (dir) {
        e.preventDefault();
        const from = focused ?? mainSlot ?? 0;
        const to = focused === null ? from : neighbourTile(layoutRef.current.slots, from, dir);
        tileElement(to)?.focus();
        return;
      }
      if (e.key === 'Escape' && focused !== null) {
        (document.activeElement as HTMLElement).blur();
        return;
      }

      // Tile keys act on the focused tile, else the main one.
      const tile = focused ?? mainSlot;
      switch (e.key.toUpperCase()) {
        case 'E':
          window.electronAPI.enterEditMode();
          setEditMode(true);
          break;
        case 'C': {
          // In the equal grid there is no main tile for the chat to follow: pick one first.
          const pick = mainChannel ? null : chatTarget(focused);
          if (pick !== null) {
            makeMain(pick);
            setChatOpen(true);
          } else {
            setChatOpen(!uiStore.getState().chatOpen);
          }
          break;
        }
        case 'D': setMainSlot(null); break;
        case 'R': if (tile !== null) refreshTile(tile); break;
        case 'P': if (tile !== null) togglePause(tile); break;
        case 'Q':
          if (tile !== null && slots[tile]?.channel) {
            tileElement(tile)?.focus();
            uiStore.getState().setQualityPickerSlot(tile);
          }
          break;
        case '+': case '=': if (tile !== null) changeVolume(tile, VOLUME_STEP); break;
        case '-': case '_': if (tile !== null) changeVolume(tile, -VOLUME_STEP); break;
        case 'A':
          // For the focused empty tile, else the first empty one; with none, the panel offers more tiles.
          // The panel focuses its Channel field at once: keep this keystroke's "a" out of it.
          e.preventDefault();
          openAddStreams(addTarget(focused));
          break;
        case 'Z':
          if (!e.repeat && zHeld === null && tile !== null && slots[tile]?.channel && uiStore.getState().magnifiedSlot === null) {
            zHeld = { slot: tile, refocus: focused !== null };
            quickLook(tile);
          }
          break;
        case 'M': {
          // The focused tile, else main: a keyboard / trackpad path to the middle-click mute.
          if (tile !== null) toggleMute(tile);
          break;
        }
        case ' ':
          // Stops a mouse-clicked button from firing again on Space, but lets
          // keyboard users press the button they tabbed to.
          if (!(target instanceof HTMLElement && target.matches(':focus-visible'))) e.preventDefault();
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Save session on unload
    const handleBeforeUnload = () => {
      window.electronAPI.saveSession(currentSession());
      flushChannelVolumes();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      unsubscribers.forEach(unsubscribe => unsubscribe());
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', releaseZ);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Hold S (one tile alone) and the tile numbers after digit / arrow keys.
  useEffect(() => installWallKeys(), []);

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
    const boundsMap = toBoundsMap(layout);
    const key = JSON.stringify(boundsMap);
    if (key !== prevBoundsRef.current) {
      prevBoundsRef.current = key;
      window.electronAPI.updateBounds(boundsMap);
    }
  }, [layout]);

  // The chat view gets the column minus the UI-shell strips (handle, header): see chatPanelRects.
  const { view: chatView } = chatRects;
  useEffect(() => {
    window.electronAPI.chatUpdate({ open: chatOpen, channel: mainChannel, ...chatView });
  }, [chatOpen, mainChannel, chatView.x, chatView.y, chatView.width, chatView.height]);

  // Keep modal z-order correct relative to the chat view.
  // chatOpen is included so that if a modal is already open when chat is toggled,
  // the correct z-order is applied immediately after the chat view is created.
  useEffect(() => {
    // Dragging the chat's edge too: the UI shell must keep the pointer when it moves over the chat.
    window.electronAPI.setModalOpen(settingsOpen || helpOpen || editMode || addStreams !== null || installingUpdate !== null || chatResizing);
  }, [settingsOpen, helpOpen, editMode, addStreams, chatOpen, installingUpdate, chatResizing]);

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

  const { x: magnX, y: magnY, width: magnW, height: magnH } = magnifierRect(windowWidth, windowHeight);

  return (
    <div style={{ position: 'relative', width: windowWidth, height: windowHeight, background: 'transparent', userSelect: 'none' }}>
      <TopBar mainBounds={mainSlot !== null ? layout.slots[mainSlot] : undefined} />
      {slots.map((slot, i) => (
        <StreamSlot key={i} slotIndex={i} bounds={layout.slots[i]} isMain={mainSlot === i} />
      ))}
      <TileHighlights slots={layout.slots} />
      {chatShown && mainChannel && <ChatPanelChrome rects={chatRects} channel={mainChannel} label={mainSlot !== null ? displayName(mainChannel, slots[mainSlot]?.meta) : undefined} windowWidth={windowWidth} />}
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
                {displayName(slots[magnifiedSlot]!.channel!, slots[magnifiedSlot]!.meta)}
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
      {addStreams !== null && <AddStreamsDialog />}
      {installingUpdate !== null && <InstallingUpdateCard version={installingUpdate} />}
    </div>
  );
}
