/**
 * Normalises release tags to a dotted version: `v8.6.3` and the Windows build tag
 * `8.6.3-1` (the `-1` is a packaging revision of the same Streamlink version) both give `8.6.3`.
 */
export function normalizeVersion(tag: string): string {
  return tag.trim().replace(/^v/, '').replace(/-\d+$/, '');
}

/** True when `latest` is a strictly higher dotted version than `current` (missing parts count as 0). */
export function isNewerVersion(latest: string, current: string): boolean {
  const parse = (v: string) => normalizeVersion(v).split('.').map(Number);
  const l = parse(latest);
  const c = parse(current);
  for (let i = 0; i < Math.max(l.length, c.length); i++) {
    const a = l[i] ?? 0;
    const b = c[i] ?? 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return false;
}
