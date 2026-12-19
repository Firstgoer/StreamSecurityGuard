import { en, ru, plural, pluralKey } from '../../src/shared/i18n';

const ruForms = { one: 'слот', few: 'слота', many: 'слотов', other: 'слота' };

describe('plural', () => {
  it.each([
    [1, 'слот'], [2, 'слота'], [5, 'слотов'], [11, 'слотов'],
    [21, 'слот'], [22, 'слота'], [25, 'слотов'], [0, 'слотов'],
  ])('ru %i → %s', (n, form) => {
    expect(plural(n, ruForms, 'ru')).toBe(form);
  });

  it('en uses one / other', () => {
    expect(plural(1, { one: 'tile', other: 'tiles' }, 'en')).toBe('tile');
    expect(plural(2, { one: 'tile', other: 'tiles' }, 'en')).toBe('tiles');
  });

  it('falls back to other when a form is missing', () => {
    expect(plural(1, { other: 'any' }, 'en')).toBe('any');
    expect(plural(3, { one: 'x', other: 'y' }, 'ru')).toBe('y');
  });
});

describe('pluralKey', () => {
  const fill = (s: string, n: number) => s.replace('{n}', String(n)).replace('{count}', String(n));

  it.each([
    [1, '1 слот'], [2, '2 слота'], [5, '5 слотов'], [11, '11 слотов'],
    [21, '21 слот'], [22, '22 слота'], [25, '25 слотов'],
  ])('ru edit_slots %i → %s', (n, text) => {
    expect(fill(ru[pluralKey('edit_slots', n, 'ru')], n)).toBe(text);
  });

  it('ru viewers and streams agree with the number', () => {
    expect(fill(ru[pluralKey('info_viewers', 21, 'ru')], 21)).toBe('21 зритель');
    expect(fill(ru[pluralKey('info_viewers', 3, 'ru')], 3)).toBe('3 зрителя');
    expect(fill(ru[pluralKey('modal_streamCount', 12, 'ru')], 12)).toBe('12 стримов');
  });

  it('en picks _one or _other, never a form English lacks', () => {
    expect(fill(en[pluralKey('edit_slots', 1, 'en')], 1)).toBe('1 tile');
    expect(fill(en[pluralKey('edit_slots', 2, 'en')], 2)).toBe('2 tiles');
    expect(fill(en[pluralKey('info_viewers', 1, 'en')], 1)).toBe('1 viewer');
  });

  it('uses _other when the locale lacks the form', () => {
    // Russian free-slot text needs no agreement, so it defines only _one / _other.
    expect(pluralKey('addStream_freeSlots', 5, 'ru')).toBe('addStream_freeSlots_other');
  });
});
