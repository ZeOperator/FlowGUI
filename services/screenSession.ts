import { GuiElement, Screen } from '../types';
import { normalizeSettings } from './target';

/** Undo steps kept for each open screen. */
export const UNDO_LIMIT = 50;

/** A screen open in a tab: the saved document plus its undo history, which lives only while the app runs. */
export interface OpenScreen extends Screen {
  history: GuiElement[][];
  historyIndex: number;
}

/**
 * Opens a saved or imported screen. Fields older versions stored (history, clipboard) are dropped,
 * and settings are brought up to date (see normalizeSettings).
 */
export const openScreen = ({ id, name, elements = [], settings }: Screen): OpenScreen =>
  ({ id, name, elements, settings: normalizeSettings(settings), history: [elements], historyIndex: 0 });

/** What gets saved and exported. */
export const toDocument = ({ id, name, elements, settings }: OpenScreen): Screen =>
  ({ id, name, elements, settings });

/** Sets the elements and records them as an undo step, discarding any redo steps. */
export const record = (s: OpenScreen, elements: GuiElement[] = s.elements): OpenScreen => {
  const history = [...s.history.slice(0, s.historyIndex + 1), elements].slice(-(UNDO_LIMIT + 1));
  return { ...s, elements, history, historyIndex: history.length - 1 };
};

/** Undo (-1) or redo (+1); a no-op at either end. */
export const step = (s: OpenScreen, delta: -1 | 1): OpenScreen => {
  const historyIndex = s.historyIndex + delta;
  if (historyIndex < 0 || historyIndex >= s.history.length) return s;
  return { ...s, historyIndex, elements: s.history[historyIndex] };
};
