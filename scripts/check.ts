// npm run check: asserts for the session and generator rules that have no UI test.
import assert from 'node:assert/strict';
import { DEFAULT_ELEMENT_PROPS, DEFAULT_HOVER, DEFAULT_SHADOW, ElementType, GuiElement, ModLoader, McVersion, ProjectSettings, Screen } from '../types';
import { argb, resolveAppearance } from '../services/appearance';
import { UNDO_LIMIT, openScreen, record, step, toDocument } from '../services/screenSession';
import { DEFAULT_SETTINGS, normalizeSettings, withLoader } from '../services/target';
import { generateJavaCode } from '../services/codeGenerator';

const el = (n: number): GuiElement => ({ id: `e${n}`, type: ElementType.PANEL, x: n, y: 0, width: 10, height: 10, variableName: `panel_${n}` });
const doc: Screen = { id: 's', name: 'S', elements: [el(0)], settings: DEFAULT_SETTINGS };
const old = (loader: string, version: string) => ({ loader, version, className: 'S' }) as unknown as ProjectSettings;

// Saved settings from removed targets open as Forge 1.20.1; missing fields get defaults.
for (const [loader, version] of [['Client (LWJGL 2)', '1.8.9'], ['Fabric', '1.16.5'], ['Forge', '1.12.2']]) {
  const s = normalizeSettings(old(loader, version));
  assert.deepEqual([s.loader, s.version, s.modId, s.packageName], [ModLoader.FORGE, McVersion.V1_20_1, 'modid', '']);
}
assert.equal(normalizeSettings(old('NeoForge', '1.18.2')).version, McVersion.V1_20_1); // NeoForge starts at 1.20.1
assert.equal(normalizeSettings(old('Fabric', '1.18.2')).version, McVersion.V1_18_2);
assert.equal(withLoader({ ...DEFAULT_SETTINGS, version: McVersion.V1_19_4 }, ModLoader.NEOFORGE).version, McVersion.V1_20_1);
assert.equal(withLoader({ ...DEFAULT_SETTINGS, loader: ModLoader.NEOFORGE, version: McVersion.V1_21 }, ModLoader.FABRIC).version, McVersion.V1_21);

// One generator: the loader only changes the client annotation and the header.
const image: GuiElement = { ...el(1), type: ElementType.IMAGE, texturePath: 'data:image/png;base64,' };
const fabric = generateJavaCode([image], { ...DEFAULT_SETTINGS, loader: ModLoader.QUILT, modId: 'mymod', packageName: 'com.me.gui' });
assert.match(fabric, /^package com\.me\.gui;\n/);
assert.match(fabric, /@Environment\(EnvType\.CLIENT\)/);
assert.doesNotMatch(fabric, /OnlyIn|minecraftforge/);
assert.match(fabric, /MOD_ID = "mymod";/);
assert.doesNotMatch(generateJavaCode([], DEFAULT_SETTINGS), /^package/);

// Appearance: one answer for the preview and the generator.
assert.equal(argb('#ff000080', 0.5), 0x40FF0000);
for (const type of Object.values(ElementType)) {
  const fresh = { ...el(0), ...DEFAULT_ELEMENT_PROPS[type], type } as GuiElement;
  assert.deepEqual(resolveAppearance(fresh).unexportable, [], `new ${type} starts with nothing that won't export`);
}
const styledButton = resolveAppearance({ ...el(0), type: ElementType.BUTTON, borderRadius: 4, rotation: 30,
  gradient: { enabled: true, startColor: '#fff', endColor: '#000', direction: 'horizontal' }, hover: { ...DEFAULT_HOVER, enabled: true } });
assert.equal(styledButton.widget, true);
assert.deepEqual([styledButton.unexportable, styledButton.rotation, styledButton.hover], [[], 0, null]); // vanilla widgets ignore styling
const glassPanel = resolveAppearance({ ...el(0), borderRadius: 4, backdropBlur: 6, fontFamily: 'Mono',
  gradient: { enabled: true, startColor: '#ffffff', endColor: '#000000', direction: 'horizontal' },
  shadow: { ...DEFAULT_SHADOW, enabled: true, blur: 3 }, hover: { ...DEFAULT_HOVER, enabled: true, type: 'GLOW' } });
assert.deepEqual([...glassPanel.unexportable].sort(), ['backdropBlur', 'cornerRadius', 'font', 'glowHover', 'horizontalGradient', 'shadowBlur']);
assert.deepEqual(glassPanel.fill, { top: 0xFFFFFFFF, bottom: 0xFF000000 }); // drawn top to bottom
const pulse = { ...el(2), borderWidth: 1, borderColor: '#808080', hover: { ...DEFAULT_HOVER, enabled: true, type: 'BORDER_PULSE' as const } };
assert.equal(resolveAppearance(pulse).border?.hoverColor, 0xFFFFFFFF);

const java = generateJavaCode([
  pulse,
  { ...el(3), hover: { ...DEFAULT_HOVER, enabled: true, type: 'GLOW' } },
  { ...el(4), type: ElementType.DROPDOWN, label: 'Mode', options: ['A', ' ', 'B'] },
  { ...el(5), type: ElementType.BUTTON, variant: 'ICON', texturePath: 'minecraft:textures/gui/x.png' },
], DEFAULT_SETTINGS);
assert.match(java, /int panel_2Border = panel_2Hovered \? 0xFFFFFFFF : 0xFF808080;/);
assert.match(java, /\/\/ Not drawn: glow on hover/);
assert.match(java, /CycleButton\.<String>builder\(value -> Component\.literal\(value\)\)\.withValues\("A", "B"\)/);
assert.ok(java.indexOf('PANEL_5_TEXTURE, ') > java.indexOf('super.render('), 'image button drawn after the widgets');

// Saved files from older versions carry history and clipboard; opening drops them, saving never writes them.
const legacy = { ...doc, history: [[], [el(9)]], historyIndex: 1, clipboard: el(9) } as Screen;
const opened = openScreen(legacy);
assert.deepEqual(opened.history, [[el(0)]]);
assert.deepEqual(Object.keys(toDocument(opened)).sort(), ['elements', 'id', 'name', 'settings']);

// Undo history is capped at UNDO_LIMIT steps.
let s = opened;
for (let i = 1; i <= UNDO_LIMIT + 10; i++) s = record(s, [el(i)]);
assert.equal(s.history.length, UNDO_LIMIT + 1);
for (let i = 0; i < UNDO_LIMIT + 5; i++) s = step(s, -1);
assert.equal(s.historyIndex, 0);
assert.deepEqual(s.elements, [el(10)]); // oldest kept step

// Recording after an undo drops the redo steps.
s = step(record(record(opened, [el(1)]), [el(2)]), -1);
s = record(s, [el(3)]);
assert.deepEqual(s.history, [[el(0)], [el(1)], [el(3)]]);
assert.equal(step(s, 1), s);

console.log('check: ok');
