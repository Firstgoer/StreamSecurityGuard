import { countLabels, countStreams, tilesWithStatus, windowTitle, ERROR_STATUSES } from '../../src/renderer/stream-counts';
import { en } from '../../src/shared/i18n/en';
import { ru } from '../../src/shared/i18n/ru';
import type { StreamStatus } from '../../src/shared/types';

const tEn = (k: keyof typeof en) => en[k];
const tRu = (k: keyof typeof en) => (ru as Record<string, string>)[k];
const slot = (status: StreamStatus, channel: string | null = 'x') => ({ status, channel });

describe('stream counts', () => {
  const slots = [slot('playing', 'shroud'), slot('playing'), slot('paused'), slot('offline'), slot('error'), slot('network_error'), slot('empty', null), slot('loading')];

  test('countStreams: errors include lost connections', () => {
    expect(countStreams(slots)).toEqual({ live: 2, paused: 1, offline: 1, errors: 2 });
  });

  test('tilesWithStatus lists matching tiles in order', () => {
    expect(tilesWithStatus(slots, ERROR_STATUSES)).toEqual([4, 5]);
    expect(tilesWithStatus(slots, ['offline'])).toEqual([3]);
  });

  test('countLabels shows only non-zero counts, with plurals', () => {
    expect(countLabels(countStreams(slots), tEn, 'en')).toEqual(['2 live', '1 paused', '1 offline', '2 errors']);
    expect(countLabels({ live: 0, paused: 0, offline: 0, errors: 1 }, tEn, 'en')).toEqual(['1 error']);
    expect(countLabels({ live: 0, paused: 0, offline: 0, errors: 5 }, tRu, 'ru')).toEqual(['5 ошибок']);
  });

  test('windowTitle: main channel first, then the counts', () => {
    expect(windowTitle(slots, 0, tEn, 'en')).toBe('shroud — 2 live · 1 paused · 1 offline · 2 errors');
    expect(windowTitle([slot('playing', 'a'), slot('offline', 'b')], null, tEn, 'en')).toBe('1 live · 1 offline');
    expect(windowTitle([slot('loading', 'a')], 0, tEn, 'en')).toBe('a');
    expect(windowTitle([slot('empty', null)], 0, tEn, 'en')).toBe('StreamSecurityGuard');
    expect(windowTitle([], 3, tEn, 'en')).toBe('StreamSecurityGuard');
    expect(windowTitle([slot('playing', 'a')], 0, tRu, 'ru')).toBe('a — 1 в эфире');
  });
});
