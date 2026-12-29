export type BodyKind = 'moonlet' | 'rocky' | 'giant' | 'star' | 'blackhole';

export type TrailMode = 'off' | 'short' | 'medium' | 'long' | 'persist';

export interface Vec2 {
  x: number;
  y: number;
}

export interface MassPreset {
  id: BodyKind;
  label: string;
  keyHint: string;
  mass: number;
  radius: number;
  color: string;
  secondaryColor: string;
  atmosphereColor: string;
  palette: readonly string[];
  densityExponent: number;
  hasRingChance?: number;
  description: string;
}

export interface BodyTrail {
  /** Interleaved world x, y coordinates in a fixed ring buffer */
  coords: Float64Array;
  head: number;
  count: number;
  capacity: number;
  lastX: number;
  lastY: number;
}

export interface Body {
  id: number;
  name: string;
  kind: BodyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  mass: number;
  radius: number;
  color: string;
  secondaryColor: string;
  atmosphereColor: string;
  hasRing: boolean;
  ringTilt: number;
  ringInnerScale: number;
  ringOuterScale: number;
  ringColor: string;
  rotation: number;
  spin: number;
  pinned: boolean;
  trail: BodyTrail;
  /** Visual hit flash 0..1 when a body absorbs another */
  flash: number;
}

export interface CollisionEvent {
  x: number;
  y: number;
  vx: number;
  vy: number;
  energy: number;
  colorA: string;
  colorB: string;
  mergedRadius: number;
  absorbedIntoId: number;
  involvedBlackHole: boolean;
  massDestroyed: number;
}

export interface StepResult {
  collisions: CollisionEvent[];
  substepsUsed: number;
}

export interface TrajectoryPreview {
  points: Vec2[];
  impactPoint: Vec2 | null;
  impactBodyId: number | null;
  launchSpeed: number;
  circularSpeed: number | null;
  isNearCircular: boolean;
  orbitState: 'free' | 'bound' | 'circular' | 'escape' | 'impact';
  dominantBodyId: number | null;
  dominantBodyName: string | null;
}

export interface ScenarioBodySpec {
  name: string;
  kind: BodyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass?: number;
  radius?: number;
  color?: string;
  secondaryColor?: string;
  atmosphereColor?: string;
  hasRing?: boolean;
  ringTilt?: number;
  ringColor?: string;
  pinned?: boolean;
}

export interface ScenarioSpec {
  id: string;
  label: string;
  shortDesc: string;
  recommendedZoom: number;
  recommendedTrail?: TrailMode;
  build: () => ScenarioBodySpec[];
}

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  targetX: number;
  targetY: number;
  targetZoom: number;
}

export interface OverlayOptions {
  showPreview: boolean;
  showVectors: boolean;
  showGrid: boolean;
  trailMode: TrailMode;
}

export interface SelectedBodyInfo {
  id: number;
  name: string;
  kind: BodyKind;
  mass: number;
  radius: number;
  speed: number;
  color: string;
  distanceToPrimary: number | null;
  primaryName: string | null;
  orbitState: 'bound' | 'escape' | 'primary';
  following: boolean;
}

export interface HudSnapshot {
  bodyCount: number;
  simTime: number;
  collisionCount: number;
  paused: boolean;
  timeScale: number;
  activeScenarioId: string;
  selectedBody: SelectedBodyInfo | null;
  canUndoClear: boolean;
  systemEnergy: number;
  lastEventText: string | null;
  lastEventSeq: number;
}
