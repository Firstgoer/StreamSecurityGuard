import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AddStreamsTab, uiStore } from '../../store/ui-store';
import { tileElement } from '../../actions/tiles';
import { useTranslation } from '../../hooks/useTranslation';
import type { Translations } from '../../../shared/i18n';
import ChannelTab from './ChannelTab';
import FollowingTab from './FollowingTab';
import PasteListTab from './PasteListTab';
import { styles } from './styles';

const TABS: { id: AddStreamsTab; label: keyof Translations }[] = [
  { id: 'channel', label: 'addStreams_tabChannel' },
  { id: 'following', label: 'addStreams_tabFollowing' },
  { id: 'paste', label: 'addStreams_tabPaste' },
];

/**
 * The one Add streams panel (`uiStore.addStreams`): Channel, Following live and Paste list tabs.
 * Opened by an empty tile, the A key, the top bar's +, edit mode and Settings > Import list
 * (Paste list tab), and on a first run with no streams. Adding pauses nothing and leaves the main
 * tile as it is. Esc (handled in App), the backdrop and the close button close only this panel;
 * focus then goes back to what opened it, else to the tile it was opened for.
 */
export default function AddStreamsDialog() {
  const t = useTranslation();
  const request = uiStore(s => s.addStreams);
  const auth = uiStore(s => s.auth);
  const slot = request?.slot ?? null;
  const [tab, setTab] = useState<AddStreamsTab>(request?.tab ?? 'channel');
  const opener = useRef<Element | null>(document.activeElement);
  const panels = useRef<Partial<Record<AddStreamsTab, HTMLDivElement | null>>>({});
  const tabButtons = useRef<Partial<Record<AddStreamsTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    // Start in the open tab's main field (the Following tab has none: its tab then).
    const field = panels.current[tab]?.querySelector<HTMLElement>('[data-autofocus]');
    (field ?? tabButtons.current[tab])?.focus();
    return () => {
      const el = opener.current;
      if (el instanceof HTMLElement && el !== document.body && el.isConnected) el.focus();
      else if (slot !== null) tileElement(slot)?.focus();
    };
  }, []); // only on open and close

  const close = () => uiStore.getState().closeAddStreams();

  function onTabKey(e: React.KeyboardEvent) {
    const i = TABS.findIndex(x => x.id === tab);
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length
      : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? TABS.length - 1
      : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next].id);
    tabButtons.current[TABS[next].id]?.focus();
  }

  return (
    <div style={styles.backdrop} onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-streams-title"
        style={styles.box}
        onClick={e => e.stopPropagation()}
      >
        <div style={styles.header}>
          <span id="add-streams-title" style={styles.title}>{t('modal_title')}</span>
          <button style={styles.closeBtn} aria-label={t('a11y_close')} title={t('a11y_close')} onClick={close}><X size={16} /></button>
        </div>

        <div role="tablist" aria-label={t('addStreams_tablist')} style={styles.tablist} onKeyDown={onTabKey}>
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              ref={el => { tabButtons.current[id] = el; }}
              role="tab"
              id={`add-streams-tab-${id}`}
              aria-selected={tab === id}
              aria-controls={`add-streams-panel-${id}`}
              tabIndex={tab === id ? 0 : -1}
              style={{ ...styles.tab, ...(tab === id ? styles.tabSelected : {}) }}
              onClick={() => setTab(id)}
            >
              {t(label)}
            </button>
          ))}
        </div>

        {/* All panels stay mounted (hidden when not selected), so typed text survives a tab switch. */}
        {TABS.map(({ id }) => (
          <div
            key={id}
            ref={el => { panels.current[id] = el; }}
            role="tabpanel"
            id={`add-streams-panel-${id}`}
            aria-labelledby={`add-streams-tab-${id}`}
            hidden={tab !== id}
            style={tab === id ? styles.panel : undefined}
          >
            {id === 'channel' && <ChannelTab slot={slot} onDone={close} />}
            {id === 'following' && <FollowingTab slot={slot} onDone={close} />}
            {id === 'paste' && <PasteListTab onDone={close} />}
          </div>
        ))}

        {!auth && tab !== 'following' && <div style={styles.footerHint}>{t('addStreams_loggedOutHint')}</div>}
      </div>
    </div>
  );
}
