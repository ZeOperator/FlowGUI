import { McVersion } from '../types';

// Shared by both generators: turning editor values into Java source text.

// McVersion values are plain version strings, so numeric collation orders them (1.8.9 < 1.12.2 < 1.20.4 < 1.21).
export const atLeast = (version: McVersion, min: McVersion) =>
  version.localeCompare(min, undefined, { numeric: true }) >= 0;

// The screens an OPEN_SCREEN action can target
export type ScreenRef = { id: string; settings: { className: string } };

// Helper to calculate responsive position code
export const getPosCode = (val: number, size: number, totalSize: number, isX: boolean, responsive: boolean): string => {
  if (!responsive) return `${Math.round(val)}`;
  const center = val + size / 2;
  const ratio = center / totalSize;
  if (ratio < 0.33) return `${Math.round(val)}`;
  else if (ratio > 0.66) {
    const offset = totalSize - val;
    return `this.${isX ? 'width' : 'height'} - ${Math.round(offset)}`;
  } else {
    const offset = val - (totalSize / 2);
    const sign = offset >= 0 ? '+' : '-';
    return `this.${isX ? 'width' : 'height'} / 2 ${sign} ${Math.abs(Math.round(offset))}`;
  }
};

// Java string literal
export const jstr = (s: string | undefined) =>
  `"${(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n')}"`;

// Accepts #rgb, #rrggbb, #rrggbbaa, rgb(), rgba(); returns a Java int literal 0xAARRGGBB
export const argbLiteral = (color: string | undefined, opacity: number = 1, fallback: number = 0xFFFFFF): string => {
  let rgb = fallback;
  let a = 1;
  const c = (color ?? '').trim();
  const m = c.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
  if (m) {
    rgb = ((+m[1] & 255) << 16) | ((+m[2] & 255) << 8) | (+m[3] & 255);
    if (m[4] !== undefined) a = parseFloat(m[4]);
  } else if (c) {
    let h = c.replace('#', '');
    if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map(ch => ch + ch).join('');
    if (/^[0-9a-f]{8}$/i.test(h)) { a = parseInt(h.slice(6), 16) / 255; h = h.slice(0, 6); }
    if (/^[0-9a-f]{6}$/i.test(h)) rgb = parseInt(h, 16);
  }
  const alpha = Math.round(Math.max(0, Math.min(1, a * (opacity ?? 1))) * 255);
  return '0x' + ((((alpha & 255) << 24) | rgb) >>> 0).toString(16).toUpperCase().padStart(8, '0');
};

// "minecraft:diamond_sword" or "diamond_sword" -> DIAMOND_SWORD, the Items field name
export const itemField = (itemId?: string) =>
  (itemId || 'stone').replace(/^minecraft:/, '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
