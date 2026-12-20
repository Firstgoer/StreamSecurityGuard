import React, { useEffect, useRef, useState } from 'react';
import { streamsStore } from '../../store/streams-store';
import { addChannels, channelsOnScreen, freeTiles } from '../../actions/add-streams';
import { channelFromInput, isValidChannel } from '../../channel-input';
import { useTranslation } from '../../hooks/useTranslation';
import GrowTilesNotice from './GrowTilesNotice';
import { styles } from './styles';
import { Button } from '../ui';

import type { ElectronAPI } from '../../../preload';
declare const window: Window & { electronAPI: ElectronAPI };

/** How many recently added channels the tab offers. */
export const RECENT_SHOWN = 10;

interface Props {
  /** The tile the panel was opened for; null: the first free one. */
  slot: number | null;
  onDone: () => void;
}

/** Type a channel name or paste a Twitch link. Problems show inline under the field. */
export default function ChannelTab({ slot, onDone }: Props) {
  const t = useTranslation();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Set when Add found no free tile: offers to add one.
  const [needTile, setNeedTile] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  // Channels added before (main keeps the list), newest first.
  const [recent, setRecent] = useState<string[]>([]);
  // Re-render when tiles empty or fill, so the free-tile notice stays right.
  streamsStore(s => s.slots);
  const free = freeTiles(slot).length;

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(window.electronAPI.getRecentChannels())
      .then(list => { if (!cancelled && Array.isArray(list)) setRecent(list); })
      .catch(() => { /* no quick picks then */ });
    return () => { cancelled = true; };
  }, []);
  // Channels already in a tile are left out.
  const onScreen = channelsOnScreen();
  const picks = recent.filter(ch => !onScreen.has(ch) && isValidChannel(ch)).slice(0, RECENT_SHOWN);

  function submit(typed = input) {
    const name = channelFromInput(typed);
    if (!name) { setError(t('addStreams_errorEmpty')); return; }
    if (!isValidChannel(name)) { setError(t('addStreams_errorInvalid')); return; }
    if (channelsOnScreen().has(name)) { setError(t('addStreams_errorOnScreen').replace('{channel}', name)); return; }
    if (addChannels([name], slot) === 0) { setNeedTile(true); return; }
    onDone();
  }

  return (
    <>
      <div style={{ ...styles.panelBody, ...styles.field }}>
        <label htmlFor="add-streams-channel" style={styles.label}>{t('addStreams_channelLabel')}</label>
        <div style={styles.row}>
          <input
            id="add-streams-channel"
            data-autofocus
            style={{ ...styles.input, ...(error ? styles.inputInvalid : {}) }}
            placeholder={t('addStreams_channelPlaceholder')}
            value={input}
            aria-invalid={!!error}
            aria-describedby={error ? 'add-streams-channel-error' : undefined}
            onChange={e => { setInput(e.target.value); setError(null); }}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
          />
          <Button ref={addRef} variant="primary" onClick={() => submit()}>{t('addStream_button')}</Button>
        </div>
        {error && <div id="add-streams-channel-error" role="alert" style={styles.error}>{error}</div>}
        {picks.length > 0 && (
          <div style={styles.field}>
            <span id="add-streams-recent" style={styles.label}>{t('addStreams_recent')}</span>
            <div role="group" aria-labelledby="add-streams-recent" style={styles.chips}>
              {picks.map(ch => (
                <button
                  key={ch}
                  type="button"
                  className="ssg-chip"
                  style={styles.chip}
                  title={t('addStreams_recentAdd').replace('{channel}', ch)}
                  // Same as typing the name and pressing Add.
                  onClick={() => { setInput(ch); setError(null); submit(ch); }}
                >{ch}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      {/* Pinned under the field like the other tabs' action rows; gone once a tile is free. */}
      {needTile && free < 1 && (
        <div style={styles.panelFooter} data-testid="add-streams-footer">
          <GrowTilesNotice wanted={1} free={free} onGrown={() => addRef.current?.focus()} />
        </div>
      )}
    </>
  );
}
