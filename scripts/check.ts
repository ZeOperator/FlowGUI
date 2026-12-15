// npm run check: asserts for the session and generator rules that have no UI test.
import assert from 'node:assert/strict';
import { ElementType, GuiElement, ModLoader, McVersion, ProjectSettings, Screen } from '../types';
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
