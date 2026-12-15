import { DEFAULT_GRADIENT, DEFAULT_HOVER, DEFAULT_SHADOW, ElementType, GuiElement } from '../types';

// What the game draws for an element. The preview (Canvas) and the generator both read this, so
// they cannot disagree; effects the game cannot draw are listed in `unexportable` and drawn by neither.

export type Argb = number; // 0xAARRGGBB

export type UnexportableEffect =
  | 'cornerRadius' | 'backdropBlur' | 'glowHover' | 'hoverBrightness' | 'font' | 'horizontalGradient' | 'shadowBlur';

/** How the Inspector and the generated comments name each effect, and what the game does instead. */
export const UNEXPORTABLE_LABEL: Record<UnexportableEffect, string> = {
  cornerRadius: 'rounded corners (the game draws square ones)',
  backdropBlur: 'backdrop blur (needs a custom shader)',
  glowHover: 'glow on hover',
  hoverBrightness: 'brightness on hover',
  font: 'Modern/Mono font (the game uses its own font)',
  horizontalGradient: 'horizontal gradient (drawn top to bottom)',
  shadowBlur: 'shadow blur (the shadow is drawn hard-edged)',
};

export interface Appearance {
  /** Minecraft draws the element itself (a vanilla widget); only its shadow comes from FlowGUI. */
  widget: boolean;
  /** Solid when top === bottom. The game only draws vertical gradients. */
  fill: { top: Argb; bottom: Argb };
  border: { width: number; color: Argb; hoverColor: Argb } | null;
  shadow: { dx: number; dy: number; color: Argb } | null;
  /** Applied around the element's centre while the mouse is over it. */
  hover: { scale: number; dx: number; dy: number } | null;
  rotation: number;
  text: { color: Argb; shadow: boolean; align: 'left' | 'center' | 'right' };
  opacity: number;
  unexportable: UnexportableEffect[];
}

export const WIDGET_TYPES: readonly ElementType[] =
  [ElementType.BUTTON, ElementType.TEXT_FIELD, ElementType.CHECKBOX, ElementType.SLIDER, ElementType.DROPDOWN];

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Parses #rgb, #rrggbb, #rrggbbaa, rgb() and rgba(); `opacity` multiplies the alpha. */
export const argb = (color: string | undefined, opacity = 1, fallback = 0xFFFFFF): Argb => {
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
  return ((Math.round(clamp01(a * opacity) * 255) << 24) | rgb) >>> 0;
};

/** The colour Minecraft's font uses for a text shadow: the text colour at a quarter brightness. */
export const textShadowColor = (c: Argb): Argb => ((c & 0xFF000000) | ((c & 0xFCFCFC) >> 2)) >>> 0;

const NONE: Appearance['fill'] = { top: 0, bottom: 0 };

export function resolveAppearance(el: GuiElement): Appearance {
  const widget = WIDGET_TYPES.includes(el.type);
  const shadowCfg = { ...DEFAULT_SHADOW, ...el.shadow };
  const shadow = shadowCfg.enabled
    ? { dx: Math.round(shadowCfg.xOffset), dy: Math.round(shadowCfg.yOffset), color: argb(shadowCfg.color, widget ? 1 : el.opacity ?? 1, 0) }
    : null;

  if (widget) {
    return {
      widget, shadow, fill: NONE, border: null, hover: null, rotation: 0, opacity: 1,
      text: { color: 0xFFFFFFFF, shadow: true, align: 'center' },
      unexportable: shadowCfg.enabled && shadowCfg.blur > 0 ? ['shadowBlur'] : [],
    };
  }

  const opacity = clamp01(el.opacity ?? 1);
  const unexportable: UnexportableEffect[] = [];
  const flag = (cond: boolean | undefined, effect: UnexportableEffect) => { if (cond) unexportable.push(effect); };

  const gradient = { ...DEFAULT_GRADIENT, ...el.gradient };
  const fill = gradient.enabled
    ? { top: argb(gradient.startColor, opacity), bottom: argb(gradient.endColor, opacity) }
    : { top: argb(el.color, opacity), bottom: argb(el.color, opacity) };
  flag(gradient.enabled && gradient.direction === 'horizontal', 'horizontalGradient');

  const hoverCfg = { ...DEFAULT_HOVER, ...el.hover };
  const hovering = hoverCfg.enabled ? hoverCfg.type : 'NONE';
  const hover =
    hovering === 'SCALE' ? { scale: hoverCfg.scale, dx: 0, dy: 0 } :
    hovering === 'LIFT' ? { scale: 1, dx: 0, dy: -hoverCfg.liftAmount } :
    hovering === 'SLIDE_RIGHT' ? { scale: 1, dx: hoverCfg.slideAmount, dy: 0 } : null;
  flag(hovering === 'GLOW', 'glowHover');
  flag(hovering !== 'NONE' && hoverCfg.brightness !== 1, 'hoverBrightness');

  const borderColor = argb(el.borderColor, opacity);
  const border = el.borderWidth && el.borderWidth > 0
    ? { width: Math.round(el.borderWidth), color: borderColor, hoverColor: hovering === 'BORDER_PULSE' ? argb(hoverCfg.glowColor, opacity) : borderColor }
    : null;

  flag(shadowCfg.enabled && shadowCfg.blur > 0, 'shadowBlur');
  flag((el.borderRadius ?? 0) > 0, 'cornerRadius');
  flag((el.backdropBlur ?? 0) > 0, 'backdropBlur');
  flag(el.fontFamily === 'Modern' || el.fontFamily === 'Mono', 'font');

  return {
    widget, fill, border, shadow, hover, opacity, unexportable,
    rotation: el.rotation ?? 0,
    text: { color: argb(el.color, opacity), shadow: el.textShadow !== false, align: el.textAlign ?? 'left' },
  };
}
