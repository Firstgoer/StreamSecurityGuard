import { en } from '../../shared/i18n/en';
import { ru } from '../../shared/i18n/ru';
import { pluralKey } from '../../shared/i18n/plural';
import { uiStore } from '../store/ui-store';
import type { PluralBase, Translations } from '../../shared/i18n';

const translations: Record<'en' | 'ru', Translations> = { en, ru };

export function useTranslation() {
  const locale = uiStore(s => s.locale);
  return (key: keyof Translations) => translations[locale][key];
}

/** `plural('edit_slots', 2)` → '{n} tiles' / '{n} слота'; the caller fills in the placeholders. */
export function usePlural() {
  const locale = uiStore(s => s.locale);
  return (base: PluralBase, n: number): string => translations[locale][pluralKey(base, n, locale)];
}
