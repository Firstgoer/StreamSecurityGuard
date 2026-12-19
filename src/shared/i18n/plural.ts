import { en, type LocaleTranslations, type PluralBase, type Translations } from './en';
import { ru } from './ru';

/** The plural forms of one string: `other` is required, the rest are used when the locale has them. */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

const rulesCache = new Map<string, Intl.PluralRules>();

/** Picks the form of `forms` that matches `n` in `locale` (ru: 1 слот, 2 слота, 5 слотов, 21 слот). */
export function plural(n: number, forms: PluralForms, locale: string): string {
  let rules = rulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    rulesCache.set(locale, rules);
  }
  return forms[rules.select(n)] ?? forms.other;
}

/**
 * The translation key of the counted string `base` for `n`, e.g.
 * `t(pluralKey('edit_slots', 2, 'ru'))` → '{n} слота'. Placeholders are left to the caller.
 */
export function pluralKey(base: PluralBase, n: number, locale: string): keyof Translations {
  const dict: LocaleTranslations = locale === 'ru' ? ru : en;
  const forms: PluralForms = { other: `${base}_other` };
  for (const form of ['one', 'few', 'many'] as const) {
    const key = `${base}_${form}` as keyof LocaleTranslations;
    if (dict[key] !== undefined) forms[form] = key;
  }
  // A `_few` / `_many` key is returned only when this locale defines it, so `t()` finds a string.
  return plural(n, forms, locale) as keyof Translations;
}
