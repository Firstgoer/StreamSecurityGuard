import React, { useEffect, useRef } from 'react';
import { layoutStore } from './store/layout-store';
import { streamsStore } from './store/streams-store';
import { audioStore } from './store/audio-store';
import { uiStore } from './store/ui-store';
import { computeLayout } from './layout/compute-layout';
import StreamSlot from './components/StreamSlot';
import TopBar from './components/TopBar';
import ChatPanel from './components/ChatPanel';
import EditMode from './components/EditMode';
import SettingsPanel from './components/SettingsPanel';
import HelpOverlay from './components/HelpOverlay';
import FullscreenOverlay from './components/FullscreenOverlay';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const window: Window & { electronAPI: any };

export default function App() {
  const { slotCount, mainSlot, windowWidth, windowHeight, setWindowSize } = layoutStore();
  const { slots } = streamsStore();
  const { chatOpen, editMode, settingsOpen, fullscreenSlot, helpOpen } = uiStore();

  const layout = computeLayout({ slotCount, mainSlot, windowWidth, windowHeight, chatOpen });

  useEffect(() => {
    const update = () => setWindowSize(window.innerWidth, window.innerHeight);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [setWindowSize]);

  useEffect(() => {
    let sessionRestored = false;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.electronAPI.onSessionRestore((session: any) => {
      sessionRestored = true;
      layoutStore.getState().setSlotCount(session.slotCount);
      layoutStore.getState().setMainSlot(session.mainSlot);
      streamsStore.getState().setSlotCount(session.slotCount);
      session.streams.forEach((ch: string | null, i: number) => {
        if (ch) {
          streamsStore.getState().setChannel(i, ch, 'best');
          window.electronAPI.addStream(i, ch, 'best');
        }
      });
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.electronAPI.onStreamStatus((idx: number, status: string) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      streamsStore.getState().setStatus(idx, status as any);
    });
    window.electronAPI.onStreamDelay((idx: number, delay: number) => {
      streamsStore.getState().setDelay(idx, delay);
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.electronAPI.onAuthChanged((auth: any) => {
      uiStore.getState().setAuth(auth);
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    window.electronAPI.onPrefsInit((prefs: any) => {
      audioStore.getState().setMode(prefs.audioMode);
      uiStore.getState().setChatOpen(prefs.chatPanelOpen);
      setTimeout(() => {
        if (!sessionRestored) {
          // First launch: 4 empty slots already set by store defaults
          // Open settings to prompt login if desired
        }
      }, 300);
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const {
        editMode, settingsOpen, helpOpen, fullscreenSlot,
        setHelpOpen, setEditMode, setChatOpen, setFullscreenSlot, setSettingsOpen,
      } = uiStore.getState();
      const { mainSlot, setMainSlot } = layoutStore.getState();
      const slots = streamsStore.getState().slots;
      const mainChannel = mainSlot !== null ? slots[mainSlot]?.channel : null;

      if (e.key === '?') { setHelpOpen(!helpOpen); return; }
      if (e.key === 'Escape') {
        if (helpOpen) { setHelpOpen(false); return; }
        if (fullscreenSlot !== null) { setFullscreenSlot(null); return; }
        if (settingsOpen) { setSettingsOpen(false); return; }
      }
      if (helpOpen || editMode || settingsOpen) return;

      switch (e.key.toUpperCase()) {
        case 'E':
          if (editMode) { window.electronAPI.exitEditMode(); setEditMode(false); }
          else { window.electronAPI.enterEditMode(); setEditMode(true); }
          break;
        case 'C': setChatOpen(!uiStore.getState().chatOpen); break;
        case 'D': setMainSlot(null); break;
        case 'F':
          if (fullscreenSlot !== null) setFullscreenSlot(null);
          else if (mainSlot !== null) setFullscreenSlot(mainSlot);
          break;
        case 'R':
          if (mainSlot !== null && mainChannel)
            window.electronAPI.refreshStream(mainSlot, mainChannel, slots[mainSlot]!.quality);
          break;
        case 'M':
          if (mainSlot !== null) {
            const { mode, toggleMute, setAudioSlot } = audioStore.getState();
            if (mode === 'multi') {
              toggleMute(mainSlot);
              window.electronAPI.setMute(mainSlot, audioStore.getState().isSlotMuted(mainSlot));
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
    });

    // Save session on unload
    window.addEventListener('beforeunload', () => {
      const { slotCount, mainSlot } = layoutStore.getState();
      const slots = streamsStore.getState().slots;
      const { audioSlot, unmutedSlots } = audioStore.getState();
      window.electronAPI.saveSession({
        slotCount,
        streams: slots.map(s => s.channel),
        mainSlot,
        audioSlot,
        mutedSlots: Array.from(unmutedSlots),
      });
    });
  }, []);

  const prevBoundsRef = useRef<string>('');
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const boundsMap: Record<number, any> = {};
    layout.slots.forEach((b, i) => { boundsMap[i] = b; });
    const key = JSON.stringify(boundsMap);
    if (key !== prevBoundsRef.current) {
      prevBoundsRef.current = key;
      window.electronAPI.updateBounds(boundsMap);
    }
  }, [layout]);

  return (
    <div style={{ position: 'relative', width: windowWidth, height: windowHeight, background: 'transparent' }}>
      <TopBar />
      {slots.map((slot, i) => (
        <StreamSlot key={i} slotIndex={i} bounds={layout.slots[i]} isMain={mainSlot === i} />
      ))}
      {chatOpen && <ChatPanel mainChannel={mainSlot !== null ? slots[mainSlot]?.channel : null} />}
      {fullscreenSlot !== null && <FullscreenOverlay slotIndex={fullscreenSlot} />}
      {editMode && <EditMode />}
      {settingsOpen && <SettingsPanel />}
      {helpOpen && <HelpOverlay />}
    </div>
  );
}
