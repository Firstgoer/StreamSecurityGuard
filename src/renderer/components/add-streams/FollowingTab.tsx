import React, { useEffect, useRef, useState } from 'react';
import { uiStore } from '../../store/ui-store';
import { streamsStore } from '../../store/streams-store';
import { addChannels, freeTiles } from '../../actions/add-streams';
import { usePlural, useTranslation } from '../../hooks/useTranslation';
import { formatViewers } from '../stream-slot/format';
import { pluralKey } from '../../../shared/i18n/plural';
import type { FollowedLive } from '../../../shared/types';
import GrowTilesNotice from './GrowTilesNotice';
import { styles } from './styles';
import { Button, Hint } from '../ui';

import type { ElectronAPI } from '../../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

interface Props {
  /** The tile the panel was opened for (filled first); null: the first free ones. */
  slot: number | null;
  onDone: () => void;
}

/**
 * Live channels the user follows, to tick several at once. Needs a Twitch login; without one it
 * only says where to connect (the login page is never opened from here). Channels already in a
 * tile are marked "on screen" and cannot be ticked.
 */
export default function FollowingTab({ slot, onDone }: Props) {
  const t = useTranslation();
  const plural = usePlural();
  const locale = uiStore(s => s.locale);
  const auth = uiStore(s => s.auth);
  const slots = streamsStore(s => s.slots);
  const [live, setLive] = useState<FollowedLive[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const addRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!auth) return;
    let cancelled = false;
    window.electronAPI.getFollowing()
      .then(r => { if (!cancelled) setLive(Array.isArray(r?.live) ? r.live : []); })
      .catch(() => { if (!cancelled) setLive([]); });
    return () => { cancelled = true; };
  }, [auth]);

  if (!auth) return <div style={styles.panelBody}><Hint>{t('addStreams_connectHint')}</Hint></div>;
  if (live === null) return <div style={styles.panelBody}><Hint>{t('addStreams_loading')}</Hint></div>;
  if (live.length === 0) return <div style={styles.panelBody}><Hint>{t('addStreams_noneLive')}</Hint></div>;

  const onScreen = new Set(slots.map(s => s.channel).filter(Boolean));
  const picked = selected.filter(ch => !onScreen.has(ch));
  const free = freeTiles(slot).length;
  const canAdd = picked.length > 0 && picked.length <= free;

  function toggle(login: string) {
    setSelected(prev => prev.includes(login) ? prev.filter(l => l !== login) : [...prev, login]);
  }

  function add() {
    addChannels(picked, slot);
    onDone();
  }

  return (
    <>
      {/* Only the list scrolls: the grow notice and Add button stay in view however long it is. */}
      <div style={{ ...styles.panelBody, ...styles.list }}>
        {live.map(ch => {
          const already = onScreen.has(ch.login);
          const viewers = t(pluralKey('info_viewers', Math.min(ch.viewers, 1000), locale))
            .replace('{count}', formatViewers(ch.viewers, t, locale));
          return (
            <label key={ch.login} title={ch.title} style={{ ...styles.item, ...(already ? styles.itemDisabled : {}) }}>
              <input
                type="checkbox"
                style={styles.checkbox}
                checked={already || selected.includes(ch.login)}
                disabled={already}
                onChange={() => toggle(ch.login)}
              />
              <span style={styles.itemText}>
                <span style={styles.itemName}>{ch.login}</span>
                <span style={styles.itemMeta}>{[ch.game, viewers].filter(Boolean).join(' · ')}</span>
              </span>
              {already && <span style={styles.onScreenTag}>{t('addStreams_onScreen')}</span>}
            </label>
          );
        })}
      </div>
      <div style={styles.panelFooter} data-testid="add-streams-footer">
        <GrowTilesNotice wanted={picked.length} free={free} onGrown={() => addRef.current?.focus()} />
        <div style={styles.actions}>
          <Button ref={addRef} variant="primary" disabled={!canAdd} onClick={add}>
            {plural('addStreams_addCount', picked.length).replace('{n}', String(picked.length))}
          </Button>
        </div>
      </div>
    </>
  );
}
