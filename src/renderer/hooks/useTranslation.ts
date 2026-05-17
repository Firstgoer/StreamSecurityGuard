import { en } from '../../shared/i18n/en';
import { ru } from '../../shared/i18n/ru';
import { uiStore } from '../store/ui-store';
import type { Translations } from '../../shared/i18n';

const translations: Record<'en' | 'ru', Translations> = { en, ru };

export function useTranslation() {
  const locale = uiStore(s => s.locale);
  return (key: keyof Translations) => translations[locale][key];
}
