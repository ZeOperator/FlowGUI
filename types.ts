
export enum ElementType {
  BUTTON = 'BUTTON',
  LABEL = 'LABEL',
  TEXT_FIELD = 'TEXT_FIELD',
  PANEL = 'PANEL',
  SCROLL_PANEL = 'SCROLL_PANEL',
  SLOT = 'SLOT',
  CHECKBOX = 'CHECKBOX',
  SLIDER = 'SLIDER',
  DROPDOWN = 'DROPDOWN',
  IMAGE = 'IMAGE',
  ENTITY = 'ENTITY',
  ITEM = 'ITEM',
  PROGRESS_BAR = 'PROGRESS_BAR'
}

export type ElementVariant = 'DEFAULT' | 'ICON'; // ICON: a button drawn as its image

export enum ModLoader {
  FABRIC = 'Fabric',
  FORGE = 'Forge',
  NEOFORGE = 'NeoForge',
  QUILT = 'Quilt'
}

export enum McVersion {
  V1_21 = '1.21',
  V1_20_4 = '1.20.4',
  V1_20_1 = '1.20.1',
  V1_19_4 = '1.19.4',
  V1_18_2 = '1.18.2'
}

export interface ProjectSettings {
  loader: ModLoader;
  version: McVersion;
  className: string;
  modId: string;       // MOD_ID for textures in your mod's assets
  packageName: string; // empty: no package line
  screenWidth: number;
  screenHeight: number;
  responsive: boolean; // Responsive layout in generated code
  backgroundColor?: string;
}

/** A saved screen document. Undo history and the clipboard are session state (services/screenSession.ts). */
export interface Screen {
  id: string;
  name: string;
  elements: GuiElement[];
  settings: ProjectSettings;
}

export interface GradientConfig {
  enabled: boolean;
  startColor: string;
  endColor: string;
  direction: 'vertical' | 'horizontal';
}

export interface ShadowConfig {
  enabled: boolean;
  color: string;
  xOffset: number;
  yOffset: number;
  blur: number;
}

export type HoverAnimationType = 'NONE' | 'SCALE' | 'LIFT' | 'SLIDE_RIGHT' | 'GLOW' | 'BORDER_PULSE';

export interface HoverConfig {
  enabled: boolean;
  type: HoverAnimationType;
  duration: number; // seconds
  scale: number; // e.g. 1.05
  liftAmount: number; // pixels
  slideAmount: number; // pixels
  glowColor: string;
  glowBlur: number;
  brightness: number; // e.g. 1.2
}

export enum EventType {
  ON_CLICK = 'ON_CLICK',
  ON_CHANGE = 'ON_CHANGE'
}

export enum ActionType {
  OPEN_SCREEN = 'OPEN_SCREEN',
  EXECUTE_COMMAND = 'EXECUTE_COMMAND',
  PLAY_SOUND = 'PLAY_SOUND',
  CUSTOM_CODE = 'CUSTOM_CODE'
}

export interface EventAction {
  type: ActionType;
  value: string; // Screen class name, command, sound ID, or custom code
}

export interface GuiElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
  color?: string;
  variableName: string;

  // Basic properties
  rotation?: number; // Degrees 0-360

  // Extended properties
  checked?: boolean;
  min?: number;
  max?: number;
  value?: number; // Current value for Slider
  step?: number;  // Step size for Slider
  texturePath?: string;
  variant?: ElementVariant;

  // Modern Styling
  borderRadius?: number; // For rounded corners
  opacity?: number;      // 0.0 - 1.0
  backdropBlur?: number; // 0 - 20px (Glassmorphism)

  // New Styling Features
  fontFamily?: 'Minecraft' | 'Modern' | 'Mono';
  textAlign?: 'left' | 'center' | 'right';
  textShadow?: boolean;
  borderColor?: string;
  borderWidth?: number;

  // Advanced Visuals (Lunar Client Style)
  gradient?: GradientConfig;
  shadow?: ShadowConfig;
  hover?: HoverConfig;

  // Events
  events?: Partial<Record<EventType, EventAction>>;

  // New Element Specifics
  entityType?: string; // For ENTITY
  itemId?: string;     // For ITEM
  scale?: number;      // For ITEM/ENTITY
  options?: string[];  // For DROPDOWN
  progress?: number;   // For PROGRESS_BAR (0-100)
  tooltip?: string;    // For all elements
}

export interface AiFeedbackState {
  isLoading: boolean;
  content: string | null;
  error: string | null;
}

// The only source of default values (services/appearance.ts merges these under what an element sets).
// Every default here is something the game draws, so a new element starts with no unexportable effects.
export const DEFAULT_SHADOW: ShadowConfig = { enabled: false, color: 'rgba(0,0,0,0.5)', xOffset: 2, yOffset: 2, blur: 0 };
export const DEFAULT_GRADIENT: GradientConfig = { enabled: false, startColor: '#000000', endColor: '#ffffff', direction: 'vertical' };
export const DEFAULT_HOVER: HoverConfig = {
  enabled: false, type: 'SCALE', duration: 0, scale: 1.05, liftAmount: 2, slideAmount: 2, glowColor: '#ffffff', glowBlur: 0, brightness: 1,
};

export const DEFAULT_ELEMENT_PROPS: Record<ElementType, Partial<GuiElement> & { width: number; height: number }> = {
  [ElementType.BUTTON]: { width: 100, height: 20, label: 'Button', variant: 'DEFAULT' },
  [ElementType.LABEL]: { width: 100, height: 10, label: 'Text Label', color: '#FFFFFF', fontFamily: 'Minecraft', textAlign: 'left', textShadow: true },
  [ElementType.TEXT_FIELD]: { width: 100, height: 20, label: '' },
  [ElementType.PANEL]: {
    width: 200, height: 100, color: '#000000', opacity: 0.6, borderColor: '#ffffff', borderWidth: 0,
    shadow: { ...DEFAULT_SHADOW, enabled: true, xOffset: 0, yOffset: 4 },
  },
  [ElementType.SLOT]: { width: 18, height: 18, color: '#8b8b8b' },
  [ElementType.CHECKBOX]: { width: 20, height: 20, label: 'Check', checked: false },
  [ElementType.SLIDER]: { width: 120, height: 20, label: 'Value', min: 0, max: 100, value: 50, step: 1 },
  [ElementType.IMAGE]: { width: 32, height: 32 },
  [ElementType.ENTITY]: { width: 30, height: 50, entityType: 'zombie' },
  [ElementType.ITEM]: { width: 16, height: 16, itemId: 'diamond_sword' },
  [ElementType.SCROLL_PANEL]: { width: 150, height: 200, color: '#000000', opacity: 0.5, borderColor: '#ffffff', borderWidth: 1 },
  [ElementType.DROPDOWN]: { width: 100, height: 20, label: 'Choice', options: ['Option 1', 'Option 2'] },
  [ElementType.PROGRESS_BAR]: { width: 100, height: 10, progress: 50, color: '#00FF00', borderColor: '#000000', borderWidth: 1 },
};

declare global {
  interface Window {
    electron?: {
      isElectron?: boolean;
      storage?: {
        loadScreens: () => Promise<Screen[]>;
        saveScreens: (screens: Screen[]) => Promise<unknown>;
        getPaths: () => Promise<{ dataRoot: string; screensDir: string; logsDir: string; }>;
        openScreensFolder: () => Promise<string>;
        openLogsFolder: () => Promise<string>;
        exportScreen: (screen: Screen) => Promise<boolean>;
        importScreen: () => Promise<Screen | null>;
      };
    };
  }
}

export { };
