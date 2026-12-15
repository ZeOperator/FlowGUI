// Writes an "every element" test screen for loader/version pairs that cover every version gate in the
// generator, so the output can be compiled in a real MDK. Run: npm run samples [outDir]   (default: samples/)
// Each file is <outDir>/<Loader>-<version>/<Class>.java in package com.example.flowtest.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateJavaCode } from '../services/codeGenerator';
import { DEFAULT_SETTINGS } from '../services/target';
import { ActionType, ElementType, EventType, GuiElement, McVersion, ModLoader, ProjectSettings } from '../types';

const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const hover = (type: 'LIFT' | 'SCALE' | 'GLOW' | 'BORDER_PULSE') =>
  ({ enabled: true, type, duration: 0.2, scale: 1.1, liftAmount: 2, slideAmount: 0, glowColor: '#ffffff', glowBlur: 4, brightness: 1 });
const click = (type: ActionType, value: string) => ({ [EventType.ON_CLICK]: { type, value } });

let n = 0;
const el = (type: ElementType, x: number, y: number, width: number, height: number, extra: Partial<GuiElement> = {}): GuiElement =>
  ({ id: `e${n}`, variableName: `${type.toLowerCase().replace(/_(.)/g, (_, c) => c.toUpperCase())}${n++}`, type, x, y, width, height, ...extra });

const ELEMENTS: GuiElement[] = [
  el(ElementType.PANEL, 10, 10, 200, 120, { color: '#000000', opacity: 0.6, borderWidth: 1, borderColor: '#ffffff',
    shadow: { enabled: true, color: 'rgba(0,0,0,0.5)', xOffset: 2, yOffset: 2, blur: 0 }, backdropBlur: 4, tooltip: 'Panel "quoted"\\tip' }),
  el(ElementType.PANEL, 220, 10, 60, 40, { rotation: 15, gradient: { enabled: true, startColor: '#f00', endColor: '#0000ff80', direction: 'vertical' } }),
  el(ElementType.SLOT, 20, 20, 18, 18, { color: '#8b8b8b' }),
  el(ElementType.LABEL, 20, 45, 100, 10, { label: 'Left', textAlign: 'left', color: '#FFFFFF' }),
  el(ElementType.LABEL, 20, 57, 100, 10, { label: 'Center', textAlign: 'center', color: '#ffff00', hover: hover('SCALE') }),
  el(ElementType.LABEL, 20, 69, 100, 10, { label: 'Right', textAlign: 'right', textShadow: false }),
  el(ElementType.IMAGE, 130, 20, 32, 32, { texturePath: PNG_1PX, hover: hover('LIFT'), opacity: 0.8 }),
  el(ElementType.IMAGE, 170, 20, 32, 32, { texturePath: 'minecraft:textures/gui/presets/isles.png', hover: hover('GLOW') }),
  el(ElementType.BUTTON, 300, 20, 100, 20, { label: 'Open', events: click(ActionType.OPEN_SCREEN, 'self') }),
  el(ElementType.BUTTON, 300, 45, 100, 20, { label: 'Cmd', events: click(ActionType.EXECUTE_COMMAND, '/say hi') }),
  el(ElementType.BUTTON, 300, 70, 100, 20, { label: 'Sound', events: click(ActionType.PLAY_SOUND, 'entity.experience_orb.pickup'), tooltip: 'Plays a sound' }),
  el(ElementType.BUTTON, 300, 95, 100, 20, { label: 'Code', events: click(ActionType.CUSTOM_CODE, 'System.out.println("custom");'),
    shadow: { enabled: true, color: '#000000', xOffset: 2, yOffset: 2, blur: 0 }, rotation: 5, hover: hover('SCALE') }),
  el(ElementType.TEXT_FIELD, 20, 140, 100, 20, { label: 'Name', borderWidth: 1, borderColor: '#a0a0a0' }),
  el(ElementType.CHECKBOX, 130, 140, 20, 20, { label: 'Check', checked: true }),
  el(ElementType.SLIDER, 20, 165, 120, 20, { label: 'Value', min: 10, max: 30, value: 15 }),
  el(ElementType.ITEM, 160, 165, 16, 16, { itemId: 'minecraft:diamond_sword' }),
  el(ElementType.ENTITY, 190, 140, 30, 50, { entityType: 'zombie' }),
  el(ElementType.PROGRESS_BAR, 20, 195, 100, 10, { progress: 65, color: '#00FF00', borderWidth: 1, borderColor: '#000000' }),
  el(ElementType.SCROLL_PANEL, 300, 130, 150, 100, { color: '#000000', opacity: 0.5, borderWidth: 1, borderColor: '#ffffff' }),
  el(ElementType.DROPDOWN, 130, 195, 100, 20, { label: 'Mode', options: ['One', 'Two'] }),
  el(ElementType.BUTTON, 410, 20, 20, 20, { label: 'Icon', variant: 'ICON', texturePath: 'minecraft:textures/gui/presets/isles.png' }),
  el(ElementType.PANEL, 240, 195, 50, 20, { color: '#202020', borderWidth: 1, borderColor: '#808080', hover: hover('BORDER_PULSE') }),
];

// [loader, version, mod id of the test MDK]
const TARGETS: Array<[ModLoader, McVersion, string]> = [
  [ModLoader.FORGE, McVersion.V1_20_1, 'template_mod'],
  [ModLoader.NEOFORGE, McVersion.V1_21, 'examplemod'],
  [ModLoader.FORGE, McVersion.V1_20_4, 'examplemod'],
  [ModLoader.FORGE, McVersion.V1_19_4, 'template_mod'],
  [ModLoader.FORGE, McVersion.V1_18_2, 'template_mod'],
  [ModLoader.FABRIC, McVersion.V1_21, 'template_mod'],
];

const outDir = process.argv[2] ?? 'samples';
for (const [loader, version, modId] of TARGETS) {
  const dir = join(outDir, `${loader}-${version}`);
  mkdirSync(dir, { recursive: true });
  for (const responsive of [false, true]) {
    const className = responsive ? 'FlowTestResponsive' : 'FlowTestFixed';
    const settings: ProjectSettings = {
      ...DEFAULT_SETTINGS, loader, version, className, modId, packageName: 'com.example.flowtest', screenWidth: 480, screenHeight: 270, responsive,
    };
    const elements = ELEMENTS.map(e => e.events?.[EventType.ON_CLICK]?.value === 'self'
      ? { ...e, events: click(ActionType.OPEN_SCREEN, 'screen') } : e);
    const java = generateJavaCode(elements, settings, [{ id: 'screen', settings: { className } }]);

    // Cheap structural checks; the real check is compiling the output.
    const count = (re: RegExp) => (java.match(re) ?? []).length;
    if (count(/{/g) !== count(/}/g)) throw new Error(`${dir}/${className}: unbalanced braces`);
    if (count(/pushPose\(\)/g) !== count(/popPose\(\)/g)) throw new Error(`${dir}/${className}: unbalanced pushPose/popPose`);
    if (/\b(DrawContext|Text\.literal|TextFieldWidget|getMatrices)\b/.test(java)) throw new Error(`${dir}/${className}: Yarn name in output`);

    writeFileSync(join(dir, `${className}.java`), java);
  }
  console.log(`wrote ${dir}`);
}
