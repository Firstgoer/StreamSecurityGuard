import type { NamedQuality } from './types';

/** Height and frame rate a rendition name stands for ('720p60' → 720 / 60, '480p' → 480 / 30). */
export interface QualityShape {
  height: number;
  fps: number;
}

/** Twitch names renditions without a frame rate when it is 30 ('480p'); older names carry it ('480p30'). */
const DEFAULT_FPS = 30;

/** The shape of a rendition name, or null for anything else ('best', 'auto', 'audio_only'…). */
export function parseQualityName(name: string): QualityShape | null {
  const m = /^(\d+)p(\d+)?$/.exec(name);
  if (!m) return null;
  const height = Number(m[1]);
  if (!(height > 0)) return null;
  return { height, fps: m[2] ? Number(m[2]) : DEFAULT_FPS };
}

/** Strip suffixes such as ' (source)' that streamlink and Twitch add to rendition names. */
export function cleanQualityName(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, '').trim();
}

/** True for a rendition name ('720p60'), false for modes like 'auto' or 'best'. */
export function isNamedQuality(q: string): q is NamedQuality {
  return parseQualityName(q) !== null;
}

/** Rendition names among `names` (cleaned, deduplicated), highest first (by height, then frame rate). */
export function namedQualities(names: readonly string[]): NamedQuality[] {
  const seen = new Set<string>();
  const out: { name: NamedQuality; shape: QualityShape }[] = [];
  for (const raw of names) {
    const name = cleanQualityName(raw);
    const shape = parseQualityName(name);
    if (!shape || seen.has(name)) continue;
    seen.add(name);
    out.push({ name: name as NamedQuality, shape });
  }
  return out
    .sort((a, b) => b.shape.height - a.shape.height || b.shape.fps - a.shape.fps)
    .map(e => e.name);
}
