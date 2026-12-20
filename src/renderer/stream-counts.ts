import type { StreamSlotState, StreamStatus } from '../shared/types';
import type { Translations } from '../shared/i18n';
import { pluralKey } from '../shared/i18n/plural';
import { displayName } from './display-name';

/** Statuses the top bar's "N errors" count covers: can't play, and lost connection (retrying). */
export const ERROR_STATUSES: readonly StreamStatus[] = ['error', 'network_error'];
export const OFFLINE_STATUSES: readonly StreamStatus[] = ['offline'];

export interface StreamCounts {
  live: number;
  paused: number;
  offline: number;
  errors: number;
}

export function countStreams(slots: readonly Pick<StreamSlotState, 'status'>[]): StreamCounts {
  const count = (statuses: readonly StreamStatus[]) => slots.filter(s => statuses.includes(s.status)).length;
  return { live: count(['playing']), paused: count(['paused']), offline: count(OFFLINE_STATUSES), errors: count(ERROR_STATUSES) };
}

/** Tiles whose status is one of `statuses`, in tile order. */
export function tilesWithStatus(slots: readonly Pick<StreamSlotState, 'status'>[], statuses: readonly StreamStatus[]): number[] {
  return slots.map((s, i) => (statuses.includes(s.status) ? i : -1)).filter(i => i >= 0);
}

type T = (key: keyof Translations) => string;

/** The non-zero counts as text: "6 live", "1 paused", "1 offline", "2 errors". */
export function countLabels(c: StreamCounts, t: T, locale: string): string[] {
  const n = (s: string, v: number) => s.replace('{n}', String(v));
  return [
    c.live > 0 && n(t('topbar_live'), c.live),
    c.paused > 0 && n(t('topbar_paused'), c.paused),
    c.offline > 0 && n(t('topbar_offline'), c.offline),
    c.errors > 0 && n(t(pluralKey('topbar_errors', c.errors, locale)), c.errors),
  ].filter((s): s is string => !!s);
}

/**
 * The window title (taskbar, Alt+Tab): "shroud — 6 live · 1 offline". The main stream's channel
 * leads when there is one; with nothing at all it is just the app's name.
 */
export function windowTitle(slots: readonly Pick<StreamSlotState, 'status' | 'channel' | 'meta'>[], mainSlot: number | null, t: T, locale: string): string {
  const mainState = mainSlot !== null ? slots[mainSlot] : undefined;
  const main = mainState?.channel ? displayName(mainState.channel, mainState.meta) : null;
  const counts = countLabels(countStreams(slots), t, locale).join(' · ');
  const parts = [main, counts].filter(Boolean);
  return parts.length > 0 ? parts.join(' — ') : 'StreamSecurityGuard';
}

/** The tile that came back live most recently (newest `backLiveAt`), with its channel's display name; null: none. */
export function latestBackLive(slots: readonly Pick<StreamSlotState, 'channel' | 'meta' | 'backLiveAt'>[]): { at: number; name: string } | null {
  let best: { at: number; name: string } | null = null;
  for (const s of slots) {
    if (s.channel && typeof s.backLiveAt === 'number' && (!best || s.backLiveAt > best.at)) {
      best = { at: s.backLiveAt, name: displayName(s.channel, s.meta) };
    }
  }
  return best;
}
