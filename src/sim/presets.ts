import type { BodyKind, MassPreset, TrailMode } from './types';

export const MASS_PRESETS: readonly MassPreset[] = [
  {
    id: 'moonlet',
    label: 'Moonlet',
    keyHint: '1',
    mass: 1.8,
    radius: 4.5,
    color: '#cbd5e1',
    secondaryColor: '#64748b',
    atmosphereColor: 'rgba(186, 230, 253, 0.25)',
    palette: ['#cbd5e1', '#b8c7d9', '#d6d3d1', '#94a3b8'],
    densityExponent: 0.34,
    description: 'Low-mass ice shard for slingshots and comet arcs',
  },
  {
    id: 'rocky',
    label: 'Rocky',
    keyHint: '2',
    mass: 16,
    radius: 7.5,
    color: '#5ea8d6',
    secondaryColor: '#1e3a5f',
    atmosphereColor: 'rgba(96, 165, 250, 0.42)',
    palette: ['#5ea8d6', '#d98a5f', '#72b8a3', '#c8b489', '#8aa2d3'],
    densityExponent: 0.34,
    description: 'Terrestrial world with clean stable orbits',
  },
  {
    id: 'giant',
    label: 'Gas Giant',
    keyHint: '3',
    mass: 95,
    radius: 13.5,
    color: '#e0a96d',
    secondaryColor: '#8c5332',
    atmosphereColor: 'rgba(245, 193, 120, 0.36)',
    palette: ['#e0a96d', '#c99364', '#74b3c9', '#d4a373', '#9faec4'],
    densityExponent: 0.34,
    hasRingChance: 0.55,
    description: 'Heavy ringed giant that bends nearby trajectories',
  },
  {
    id: 'star',
    label: 'Star',
    keyHint: '4',
    mass: 1000,
    radius: 23,
    color: '#ffd27d',
    secondaryColor: '#e87a24',
    atmosphereColor: 'rgba(255, 186, 73, 0.55)',
    palette: ['#ffd27d', '#ffb35c', '#93c5fd', '#ff8c69'],
    densityExponent: 0.3,
    description: 'Luminous gravity anchor for planetary systems',
  },
  {
    id: 'blackhole',
    label: 'Singularity',
    keyHint: '5',
    mass: 2800,
    radius: 15,
    color: '#07090e',
    secondaryColor: '#f59e0b',
    atmosphereColor: 'rgba(249, 115, 22, 0.65)',
    palette: ['#07090e'],
    densityExponent: 0.24,
    description: 'Dense relativistic well with extreme slingshots',
  },
] as const;

export const PRESET_BY_KIND: Record<BodyKind, MassPreset> = MASS_PRESETS.reduce(
  (acc, preset) => {
    acc[preset.id] = preset;
    return acc;
  },
  {} as Record<BodyKind, MassPreset>,
);

export const TRAIL_LENGTH_BY_MODE: Record<TrailMode, number> = {
  off: 0,
  short: 90,
  medium: 240,
  long: 540,
  persist: 1300,
};

export const TRAIL_MODE_OPTIONS: ReadonlyArray<{ id: TrailMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'short', label: 'Short' },
  { id: 'medium', label: 'Med' },
  { id: 'long', label: 'Long' },
  { id: 'persist', label: 'Full' },
];

export const TIME_SCALE_STEPS = [0.25, 0.5, 1, 2, 3.5] as const;
