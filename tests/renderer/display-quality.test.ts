import { displayQuality } from '../../src/renderer/display-quality';
import { en } from '../../src/shared/i18n/en';
import type { Translations } from '../../src/shared/i18n';

const t = (key: keyof Translations) => en[key];

test('translates best and worst, passes other qualities through', () => {
  expect(displayQuality('best', t)).toBe(en.quality_best);
  expect(displayQuality('worst', t)).toBe(en.quality_worst);
  expect(displayQuality('720p60', t)).toBe('720p60');
});
