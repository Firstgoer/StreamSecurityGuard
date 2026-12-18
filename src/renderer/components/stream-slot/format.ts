import type { Translations } from '../../../shared/i18n';

export type T = (key: keyof Translations) => string;

/** The countdown is shown only once the next retry is closer than this. */
export const RETRY_COUNTDOWN_MAX_MS = 5 * 60_000;

/** "Retrying in m:ss" for a retry `remainingMs` away, or null when it is ≥ 5 min away. */
export function formatRetryIn(remainingMs: number, t: T): string | null {
  if (remainingMs >= RETRY_COUNTDOWN_MAX_MS) return null;
  const secs = Math.max(0, Math.ceil(remainingMs / 1000));
  const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  return t('slot_retryIn').replace('{time}', time);
}

function formatNumber(n: number, digits: number, locale: string): string {
  return n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatDelay(delay: number, t: T, locale: string): string {
  return t('slot_delay').replace('{n}', formatNumber(delay, 2, locale));
}

export function formatViewers(count: number, t: T, locale: string): string {
  if (count >= 1_000_000) return t('slot_viewersMillions').replace('{n}', formatNumber(count / 1_000_000, 1, locale));
  if (count >= 1_000) return t('slot_viewersThousands').replace('{n}', formatNumber(count / 1_000, 1, locale));
  return count.toString();
}

export function formatDuration(startedAt: string, t: T): string {
  const secs = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  if (h > 0) return t('slot_durationHms').replace('{h}', String(h)).replace('{m}', m).replace('{s}', s);
  return t('slot_durationMs').replace('{m}', String(Math.floor(secs / 60))).replace('{s}', s);
}
