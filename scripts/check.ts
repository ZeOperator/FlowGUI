// npm run check: asserts for the session and generator rules that have no UI test.
import assert from 'node:assert/strict';
import { ElementType, GuiElement, ModLoader, McVersion, Screen } from '../types';
import { UNDO_LIMIT, openScreen, record, step, toDocument } from '../services/screenSession';

const el = (n: number): GuiElement => ({ id: `e${n}`, type: ElementType.PANEL, x: n, y: 0, width: 10, height: 10, variableName: `panel_${n}` });
const doc: Screen = {
  id: 's', name: 'S', elements: [el(0)],
  settings: { loader: ModLoader.FORGE, version: McVersion.V1_20_1, className: 'S', screenWidth: 427, screenHeight: 240, responsive: false },
};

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
