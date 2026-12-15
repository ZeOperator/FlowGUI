import { McVersion, ModLoader, ProjectSettings } from '../types';

// The loader/version pairs FlowGUI generates code for, and how saved settings map onto them.

// McVersion values are plain version strings, so numeric collation orders them (1.18.2 < 1.20.1 < 1.21).
export const atLeast = (version: McVersion, min: McVersion) =>
  version.localeCompare(min, undefined, { numeric: true }) >= 0;

/** Versions offered for a loader, newest first. NeoForge starts at 1.20.1. */
export const versionsFor = (loader: ModLoader): McVersion[] =>
  Object.values(McVersion).filter(v => loader !== ModLoader.NEOFORGE || atLeast(v, McVersion.V1_20_1));

/** Switches loader, moving the version to the nearest one that exists for it. */
export const withLoader = (s: ProjectSettings, loader: ModLoader): ProjectSettings => {
  const versions = versionsFor(loader);
  return { ...s, loader, version: versions.includes(s.version) ? s.version : versions[versions.length - 1] };
};

// Forge's mod id rule; Java package names (an empty package writes no package line).
export const MOD_ID_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;
export const PACKAGE_PATTERN = /^$|^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;

export const DEFAULT_SETTINGS: ProjectSettings = {
  loader: ModLoader.FORGE,
  version: McVersion.V1_20_1,
  className: 'MyCustomScreen',
  modId: 'modid',
  packageName: '',
  screenWidth: 427,
  screenHeight: 240,
  responsive: true,
  backgroundColor: '#000000',
};

/** Settings from a saved file. Targets that were removed (LWJGL 2, 1.8.9, 1.12.2, 1.16.5) open as Forge 1.20.1. */
export const normalizeSettings = (saved: Partial<ProjectSettings>): ProjectSettings => {
  const s = { ...DEFAULT_SETTINGS, ...saved };
  const supported = Object.values(ModLoader).includes(s.loader) && Object.values(McVersion).includes(s.version);
  return supported ? withLoader(s, s.loader) : { ...s, loader: DEFAULT_SETTINGS.loader, version: DEFAULT_SETTINGS.version };
};
