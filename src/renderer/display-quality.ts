import type { Quality } from '../shared/types';
import type { Translations } from '../shared/i18n';

/** A quality as shown to the user: the modes are translated, '720p60' etc. pass through. */
export function displayQuality(q: Quality, t: (key: keyof Translations) => string): string {
  if (q === 'auto') return t('quality_auto');
  if (q === 'match') return t('quality_match');
  if (q === 'best') return t('quality_best');
  if (q === 'worst') return t('quality_worst');
  return q;
}
