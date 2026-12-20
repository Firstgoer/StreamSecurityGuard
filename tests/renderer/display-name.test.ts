import { displayName } from '../../src/renderer/display-name';

describe('displayName', () => {
  it('uses the display name when it only changes the capitalisation', () => {
    expect(displayName('xqc', { title: '', category: '', author: 'xQc' })).toBe('xQc');
    expect(displayName('blastpremier', { title: '', category: '', author: ' BLASTPremier ' })).toBe('BLASTPremier');
  });

  it('keeps the login for another name (e.g. CJK), no name or no metadata yet', () => {
    expect(displayName('kato_junichi0817', { title: '', category: '', author: '加藤純一' })).toBe('kato_junichi0817');
    expect(displayName('xqc', { title: '', category: '', author: '' })).toBe('xqc');
    expect(displayName('xqc', { title: '', category: '' })).toBe('xqc');
    expect(displayName('xqc', null)).toBe('xqc');
    expect(displayName('xqc', undefined)).toBe('xqc');
  });
});
