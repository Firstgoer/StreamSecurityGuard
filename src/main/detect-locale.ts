export type AppLocale = 'en' | 'ru';

const SUPPORTED: readonly AppLocale[] = ['en', 'ru'];

// Picks the first language in the user's OS preference order that the app supports
// (e.g. ['de-DE', 'ru-RU', 'en-US'] -> 'ru'), falling back to English.
export function detectLocale(preferred: readonly string[]): AppLocale {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    const match = SUPPORTED.find(l => l === base);
    if (match) return match;
  }
  return 'en';
}
