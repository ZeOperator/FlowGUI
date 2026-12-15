// Turning editor values into Java source text.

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

// 0xAARRGGBB colour as a Java int literal
export const hex = (c: number) => '0x' + (c >>> 0).toString(16).toUpperCase().padStart(8, '0');

// "minecraft:diamond_sword" or "diamond_sword" -> DIAMOND_SWORD, the Items field name
export const itemField = (itemId?: string) =>
  (itemId || 'stone').replace(/^minecraft:/, '').toUpperCase().replace(/[^A-Z0-9]/g, '_');
