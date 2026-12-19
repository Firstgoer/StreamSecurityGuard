import React from 'react';
import { addTiles, tilesLeft } from '../../actions/add-streams';
import { usePlural, useTranslation } from '../../hooks/useTranslation';
import { MAX_SLOTS } from '../../../shared/types';
import { styles } from './styles';
import { Button } from '../ui';

interface Props {
  /** Streams the user wants to add. */
  wanted: number;
  /** Free tiles they would go to. */
  free: number;
  /** Called after the tiles were added (e.g. to move focus to the Add button). */
  onGrown?: () => void;
}

/**
 * "Only N free tiles. [Add M more tiles]" when more streams are picked than there are free tiles;
 * the button adds the missing tiles (never more than MAX_SLOTS in all). Nothing otherwise.
 */
export default function GrowTilesNotice({ wanted, free, onGrown }: Props) {
  const t = useTranslation();
  const plural = usePlural();
  if (wanted <= free) return null;
  const missing = Math.min(wanted - free, tilesLeft());
  const freeText = free === 0 ? t('addStreams_noFree') : plural('addStreams_onlyFree', free).replace('{n}', String(free));

  return (
    <div style={styles.notice} role="status">
      <span>{freeText}</span>
      {missing > 0 ? (
        <Button
          variant="quiet"
          size="sm"
          // Focus moves on once the new tiles have rendered (the Add button is enabled by then).
          onClick={async () => { await addTiles(missing); requestAnimationFrame(() => onGrown?.()); }}
        >
          {plural('addStreams_growTiles', missing).replace('{n}', String(missing))}
        </Button>
      ) : (
        <span>{t('addStreams_allTilesUsed').replace('{max}', String(MAX_SLOTS))}</span>
      )}
    </div>
  );
}
