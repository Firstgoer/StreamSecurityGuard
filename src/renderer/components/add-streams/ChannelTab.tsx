import React, { useRef, useState } from 'react';
import { streamsStore } from '../../store/streams-store';
import { addChannels, channelsOnScreen, freeTiles } from '../../actions/add-streams';
import { channelFromInput, isValidChannel } from '../../channel-input';
import { useTranslation } from '../../hooks/useTranslation';
import GrowTilesNotice from './GrowTilesNotice';
import { styles } from './styles';
import { Button } from '../ui';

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
  // Re-render when tiles empty or fill, so the free-tile notice stays right.
  streamsStore(s => s.slots);
  const free = freeTiles(slot).length;

  function submit() {
    const name = channelFromInput(input);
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
          <Button ref={addRef} variant="primary" onClick={submit}>{t('addStream_button')}</Button>
        </div>
        {error && <div id="add-streams-channel-error" role="alert" style={styles.error}>{error}</div>}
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
