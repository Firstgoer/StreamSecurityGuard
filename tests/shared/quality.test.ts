import { parseQualityName, cleanQualityName, isNamedQuality, namedQualities } from '../../src/shared/quality';
import { qualityChoices, QUALITIES } from '../../src/shared/types';

test('parseQualityName reads height and frame rate (30 when the name has none)', () => {
  expect(parseQualityName('1080p60')).toEqual({ height: 1080, fps: 60 });
  expect(parseQualityName('480p')).toEqual({ height: 480, fps: 30 });
  expect(parseQualityName('160p30')).toEqual({ height: 160, fps: 30 });
  for (const n of ['best', 'auto', 'audio_only', '0p', 'p60', '720']) expect(parseQualityName(n)).toBeNull();
});

test('cleanQualityName and isNamedQuality', () => {
  expect(cleanQualityName('1080p60 (source)')).toBe('1080p60');
  expect(isNamedQuality('720p')).toBe(true);
  expect(isNamedQuality('match')).toBe(false);
});

test('namedQualities: renditions only, cleaned, deduplicated, highest first', () => {
  expect(namedQualities(['worst', '160p', '720p', '1080p60 (source)', '720p60', 'audio_only', 'best', '1080p60'])).toEqual(['1080p60', '720p60', '720p', '160p']);
});

test('qualityChoices: modes, best, renditions, worst; the usual list until known', () => {
  expect(qualityChoices(null)).toBe(QUALITIES);
  expect(QUALITIES.slice(0, 3)).toEqual(['auto', 'match', 'best']);
  expect(qualityChoices(['720p60', 'best', 'auto'])).toEqual(['auto', 'match', 'best', '720p60', 'worst']);
});
