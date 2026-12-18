import { detectLocale } from '../../src/main/detect-locale';

describe('detectLocale', () => {
  test('Russian system language -> ru', () => {
    expect(detectLocale(['ru-RU', 'en-US'])).toBe('ru');
  });

  test('first supported language in preference order wins', () => {
    expect(detectLocale(['de-DE', 'ru-RU', 'en-US'])).toBe('ru');
    expect(detectLocale(['fr-FR', 'en-GB', 'ru-RU'])).toBe('en');
  });

  test('handles bare and underscore tags, any case', () => {
    expect(detectLocale(['RU'])).toBe('ru');
    expect(detectLocale(['ru_UA'])).toBe('ru');
  });

  test('falls back to English when nothing is supported or list is empty', () => {
    expect(detectLocale(['ja-JP', 'de-DE'])).toBe('en');
    expect(detectLocale([])).toBe('en');
  });
});
