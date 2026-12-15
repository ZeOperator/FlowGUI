import * as React from 'react';
import { ElementType, GuiElement } from '../types';
import { Argb, resolveAppearance, textShadowColor } from '../services/appearance';
import { Box, Check, User } from 'lucide-react';

// Draws one element the way the game will (services/appearance.ts decides what that is).
// Items and entities need game assets, so they are drawn as labelled stand-ins.

const css = (c: Argb) => `rgba(${(c >>> 16) & 255}, ${(c >>> 8) & 255}, ${c & 255}, ${(((c >>> 24) & 255) / 255).toFixed(3)})`;

// Minecraft's font is 8px tall and about 6px wide per glyph, in GUI pixels (the canvas draws one GUI
// pixel per CSS pixel). Press Start 2P is 8px wide, so it is squeezed to 0.75 around the text's anchor.
const gameText = (color: Argb, shadow: boolean, anchor: 'left' | 'center' | 'right' = 'center'): React.CSSProperties => ({
  display: 'inline-block',
  fontFamily: '"Press Start 2P", monospace',
  fontSize: 8,
  lineHeight: '9px',
  whiteSpace: 'nowrap',
  transform: 'scaleX(0.75)',
  transformOrigin: anchor,
  color: css(color),
  textShadow: shadow ? `1px 1px 0 ${css(textShadowColor(color))}` : 'none',
});
const WIDGET_TEXT = gameText(0xFFFFFFFF, true);

// The vanilla button look (1.20.2+ sprites): black outline, grey face, white outline on hover.
const vanillaButton = (hovered: boolean, dropShadow?: string, extra?: React.CSSProperties): React.CSSProperties => ({
  position: 'relative',
  background: '#6f6f6f',
  border: `1px solid ${hovered ? '#ffffff' : '#000000'}`,
  boxShadow: [dropShadow, 'inset 0 1px 0 #a8a8a8', 'inset 0 -2px 0 #4c4c4c'].filter(Boolean).join(', '),
  ...extra,
});

// What the game shows for a texture file it cannot find
const MISSING_TEXTURE = 'repeating-conic-gradient(#f800f8 0 25%, #000000 0 50%) 0 0 / 50% 50%';

interface Props {
  el: GuiElement;
  hovered: boolean;
  /** Checkbox state, slider value, text field text or dropdown option index while previewing */
  previewValue: unknown;
  isPreview: boolean;
  onTextChange: (text: string) => void;
}

const ElementVisual: React.FC<Props> = ({ el, hovered, previewValue, isPreview, onTextChange }) => {
  const a = resolveAppearance(el);
  const dropShadow = a.shadow ? `${a.shadow.dx}px ${a.shadow.dy}px 0 0 ${css(a.shadow.color)}` : undefined;
  const fill = a.fill.top === a.fill.bottom ? css(a.fill.top) : `linear-gradient(to bottom, ${css(a.fill.top)}, ${css(a.fill.bottom)})`;
  const box: React.CSSProperties = {
    position: 'relative',
    width: '100%',
    height: '100%',
    boxShadow: dropShadow,
    border: a.border ? `${a.border.width}px solid ${css(hovered ? a.border.hoverColor : a.border.color)}` : undefined,
    transform: hovered && a.hover ? `translate(${a.hover.dx}px, ${a.hover.dy}px) scale(${a.hover.scale})` : undefined,
  };
  const centred = 'w-full h-full flex items-center justify-center overflow-hidden';

  switch (el.type) {
    case ElementType.BUTTON:
      return (
        <div style={vanillaButton(hovered, dropShadow)} className={centred}>
          <span style={WIDGET_TEXT}>{el.label}</span>
          {el.variant === 'ICON' && (
            <div className="absolute inset-[-1px]" style={el.texturePath ? undefined : { background: MISSING_TEXTURE }}>
              {el.texturePath && <img src={el.texturePath} alt={el.label ?? ''} className="w-full h-full" style={{ objectFit: 'fill' }} draggable={false} />}
            </div>
          )}
        </div>
      );

    case ElementType.DROPDOWN: {
      const options = (el.options ?? []).map(o => o.trim()).filter(Boolean);
      const values = options.length ? options : [el.label ?? ''];
      const index = typeof previewValue === 'number' ? previewValue % values.length : 0;
      return (
        <div style={vanillaButton(hovered, dropShadow)} className={centred}>
          <span style={WIDGET_TEXT}>{el.label}: {values[index]}</span>
        </div>
      );
    }

    case ElementType.TEXT_FIELD:
      return (
        <div style={{ ...box, background: '#000000', border: '1px solid #a0a0a0' }} className="flex items-center overflow-hidden">
          {isPreview
            ? <input type="text" value={typeof previewValue === 'string' ? previewValue : ''} onChange={(e) => onTextChange(e.target.value)} aria-label={el.label || el.variableName}
                className="w-full h-full bg-transparent px-1 outline-none" style={{ ...gameText(0xFFE0E0E0, true, 'left'), transform: undefined }} />
            : null}
        </div>
      );

    case ElementType.CHECKBOX: {
      const checked = isPreview && typeof previewValue === 'boolean' ? previewValue : !!el.checked;
      const size = Math.min(20, el.height);
      return (
        <div style={{ ...box, border: undefined }} className="flex items-center">
          <div style={vanillaButton(hovered, undefined, { width: size, height: size, flexShrink: 0 })} className="flex items-center justify-center">
            {checked && <Check size={size - 6} strokeWidth={4} color="#ffffff" />}
          </div>
          <span style={{ ...gameText(0xFFE0E0E0, true, 'left'), marginLeft: 4 }}>{el.label}</span>
        </div>
      );
    }

    case ElementType.SLIDER: {
      const min = el.min ?? 0, max = el.max ?? 100;
      const value = typeof previewValue === 'number' ? previewValue : el.value ?? min;
      const pct = max === min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)));
      return (
        <div style={{ ...box, background: '#3a3a3a', border: '1px solid #000000' }} className={centred}>
          <div style={vanillaButton(hovered, undefined, { position: 'absolute', width: 8, left: `calc(${pct} * (100% - 8px))`, top: -1, bottom: -1 })} />
          <span style={{ ...WIDGET_TEXT, position: 'relative' }}>{el.label}: {Math.round(value)}</span>
        </div>
      );
    }

    case ElementType.LABEL:
      return (
        <div style={{ ...box, textAlign: a.text.align }}>
          <span style={gameText(a.text.color, a.text.shadow, a.text.align)}>{el.label}</span>
        </div>
      );

    case ElementType.SLOT:
      return <div style={{ ...box, background: fill, boxShadow: [dropShadow, 'inset 1px 1px 0 #373737', 'inset -1px -1px 0 #ffffff'].filter(Boolean).join(', ') }} />;

    case ElementType.IMAGE:
      return (
        <div style={{ ...box, background: el.texturePath ? undefined : MISSING_TEXTURE, opacity: a.opacity }}>
          {el.texturePath && <img src={el.texturePath} alt={el.variableName} className="w-full h-full" style={{ objectFit: 'fill' }} draggable={false} />}
        </div>
      );

    case ElementType.PROGRESS_BAR: {
      const p = Math.min(100, Math.max(0, el.progress ?? 0));
      return (
        <div style={{ ...box, background: '#555555' }}>
          <div className="h-full" style={{ width: `${p}%`, background: css(a.fill.top) }} />
        </div>
      );
    }

    case ElementType.ITEM:
      return (
        <div style={box} className={centred} title={`Item: ${el.itemId}`}>
          <Box size={Math.max(8, Math.min(el.width, el.height) * 0.75)} className="text-gray-300" />
        </div>
      );

    case ElementType.ENTITY:
      return (
        <div style={box} className="w-full h-full flex flex-col items-center justify-end overflow-hidden" title={`Entity: ${el.entityType}`}>
          <User size={Math.min(el.width, el.height) * 0.6} className="text-gray-300" />
          <span className="text-[8px] text-gray-300 truncate max-w-full">{el.entityType}</span>
        </div>
      );

    default: // PANEL, SCROLL_PANEL
      return <div style={{ ...box, background: fill }} />;
  }
};

export default ElementVisual;
