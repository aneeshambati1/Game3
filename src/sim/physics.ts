import { PRESET_BY_KIND } from './presets';
import type {
  Body,
  BodyKind,
  BodyTrail,
  CollisionEvent,
  ScenarioBodySpec,
  StepResult,
  TrajectoryPreview,
  Vec2,
} from './types';

/** Gravitational constant tuned for crisp visual choreography in world px units */
export const GRAVITY_G = 1200;

/** Plummer softening length to avoid singular spikes during near-misses */
export const SOFTENING_EPS = 3.5;

/** Fixed integration step size (seconds of simulated time) */
export const BASE_FIXED_DT = 1 / 120;

/** Maximum frame delta accepted before clamping (protects against tab switches) */
export const MAX_FRAME_DT = 0.05;

/** Drag pixels -> launch speed multiplier */
export const LAUNCH_VELOCITY_SCALE = 1.45;

/** Maximum launch speed clamp (world px/s) */
export const MAX_LAUNCH_SPEED = 420;

/** Max trail ring buffer capacity allocated per body */
export const MAX_TRAIL_CAPACITY = 1350;

// Yoshida 4th-order symplectic integrator coefficients
const CBRT_2 = Math.cbrt(2);
const YOSHIDA_W0 = -CBRT_2 / (2 - CBRT_2);
const YOSHIDA_W1 = 1 / (2 - CBRT_2);
const YOSHIDA_C1 = YOSHIDA_W1 / 2;
const YOSHIDA_C2 = (YOSHIDA_W0 + YOSHIDA_W1) / 2;
const YOSHIDA_C3 = YOSHIDA_C2;
const YOSHIDA_C4 = YOSHIDA_C1;
const YOSHIDA_D1 = YOSHIDA_W1;
const YOSHIDA_D2 = YOSHIDA_W0;
const YOSHIDA_D3 = YOSHIDA_W1;

const KIND_RANK: Record<BodyKind, number> = {
  moonlet: 0,
  rocky: 1,
  giant: 2,
  star: 3,
  blackhole: 4,
};

const NAME_SYLLABLES_A = [
  'Vex', 'Kael', 'Oru', 'Thal', 'Nyx', 'Sola', 'Aeri', 'Cyra', 'Lyra', 'Vela',
  'Orin', 'Kora', 'Zeph', 'Taro', 'Mira', 'Eris', 'Nero', 'Hali', 'Bore', 'Cael',
];
const NAME_SYLLABLES_B = [
  'on', 'is', 'ara', 'en', 'os', 'um', 'ia', 'yx', 'or', 'ea', 'el', 'an', 'ir',
];

let globalBodySeq = 1;

export function resetBodySequence(): void {
  globalBodySeq = 1;
}

export function generateBodyName(kind: BodyKind, id: number): string {
  const a = NAME_SYLLABLES_A[(id * 7 + 3) % NAME_SYLLABLES_A.length];
  const b = NAME_SYLLABLES_B[(id * 5 + 1) % NAME_SYLLABLES_B.length];
  if (kind === 'blackhole') return `Sgr-${id}`;
  if (kind === 'star') return `${a}${b} Major`;
  if (kind === 'moonlet') return `${a}-${(id * 13) % 89 + 10}`;
  return `${a}${b}`;
}

export function createEmptyTrail(x: number, y: number, capacity = MAX_TRAIL_CAPACITY): BodyTrail {
  const coords = new Float64Array(capacity * 2);
  coords[0] = x;
  coords[1] = y;
  return {
    coords,
    head: 1,
    count: 1,
    capacity,
    lastX: x,
    lastY: y,
  };
}

export function recordTrailPoint(body: Body, minDistWorld = 2.4): void {
  const trail = body.trail;
  const dx = body.x - trail.lastX;
  const dy = body.y - trail.lastY;
  if (dx * dx + dy * dy < minDistWorld * minDistWorld) return;

  const idx = trail.head * 2;
  trail.coords[idx] = body.x;
  trail.coords[idx + 1] = body.y;
  trail.head = (trail.head + 1) % trail.capacity;
  if (trail.count < trail.capacity) {
    trail.count += 1;
  }
  trail.lastX = body.x;
  trail.lastY = body.y;
}

export function clearAllTrails(bodies: Body[]): void {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    b.trail.coords[0] = b.x;
    b.trail.coords[1] = b.y;
    b.trail.head = 1;
    b.trail.count = 1;
    b.trail.lastX = b.x;
    b.trail.lastY = b.y;
  }
}

export function radiusForMass(kind: BodyKind, mass: number): number {
  const preset = PRESET_BY_KIND[kind];
  const ratio = Math.max(0.25, mass / preset.mass);
  const scaled = preset.radius * Math.pow(ratio, preset.densityExponent);
  const minR = kind === 'blackhole' ? 11 : 3.2;
  const maxR = kind === 'blackhole' ? 32 : kind === 'star' ? 46 : 30;
  return Math.min(maxR, Math.max(minR, scaled));
}

export function createBody(spec: ScenarioBodySpec, idOverride?: number): Body {
  const preset = PRESET_BY_KIND[spec.kind];
  const id = idOverride ?? globalBodySeq++;
  const colorIdx = id % preset.palette.length;
  const color = spec.color ?? preset.palette[colorIdx];
  const mass = spec.mass ?? preset.mass;
  const radius = spec.radius ?? radiusForMass(spec.kind, mass);

  const shouldHaveRing =
    spec.hasRing ??
    (spec.kind === 'giant' && ((id * 37) % 100) / 100 < (preset.hasRingChance ?? 0));

  let secondaryColor = spec.secondaryColor ?? preset.secondaryColor;
  let atmosphereColor = spec.atmosphereColor ?? preset.atmosphereColor;
  if (spec.kind === 'star' && !spec.atmosphereColor) {
    if (color === '#93c5fd') {
      secondaryColor = '#3b82f6';
      atmosphereColor = 'rgba(147, 197, 253, 0.58)';
    } else if (color === '#ff8c69') {
      secondaryColor = '#c2410c';
      atmosphereColor = 'rgba(255, 130, 90, 0.55)';
    }
  } else if (spec.kind === 'rocky' && !spec.secondaryColor) {
    if (color === '#d98a5f') {
      secondaryColor = '#7c2d12';
      atmosphereColor = 'rgba(251, 146, 60, 0.34)';
    } else if (color === '#72b8a3') {
      secondaryColor = '#134e4a';
      atmosphereColor = 'rgba(94, 234, 212, 0.34)';
    } else if (color === '#c8b489') {
      secondaryColor = '#713f12';
      atmosphereColor = 'rgba(253, 224, 71, 0.28)';
    }
  }

  return {
    id,
    name: spec.name || generateBodyName(spec.kind, id),
    kind: spec.kind,
    x: spec.x,
    y: spec.y,
    vx: spec.vx,
    vy: spec.vy,
    ax: 0,
    ay: 0,
    mass,
    radius,
    color,
    secondaryColor,
    atmosphereColor,
    hasRing: shouldHaveRing,
    ringTilt: spec.ringTilt ?? -0.28 + ((id * 17) % 10) * 0.056,
    ringInnerScale: 1.45,
    ringOuterScale: 2.35,
    ringColor: spec.ringColor ?? (color === '#74b3c9' ? 'rgba(165, 223, 238, 0.45)' : 'rgba(232, 204, 162, 0.48)'),
    rotation: ((id * 71) % 360) * (Math.PI / 180),
    spin: spec.kind === 'blackhole' ? 1.8 : spec.kind === 'star' ? 0.16 : 0.35 + (id % 5) * 0.08,
    pinned: Boolean(spec.pinned),
    trail: createEmptyTrail(spec.x, spec.y),
    flash: 0,
  };
}

/**
 * Computes pairwise softened Newtonian gravitational accelerations in-place.
 */
export function computeAccelerations(
  bodies: Body[],
  G = GRAVITY_G,
  eps = SOFTENING_EPS,
): void {
  const n = bodies.length;
  const epsSq = eps * eps;
  for (let i = 0; i < n; i++) {
    bodies[i].ax = 0;
    bodies[i].ay = 0;
  }

  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const distSq = dx * dx + dy * dy + epsSq;
      const invDist = 1 / Math.sqrt(distSq);
      const invDist3 = invDist * invDist * invDist;
      const gInv = G * invDist3;

      if (!bi.pinned) {
        const fi = gInv * bj.mass;
        bi.ax += dx * fi;
        bi.ay += dy * fi;
      }
      if (!bj.pinned) {
        const fj = gInv * bi.mass;
        bj.ax -= dx * fj;
        bj.ay -= dy * fj;
      }
    }
  }
}

function advancePositions(bodies: Body[], cdt: number): void {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (!b.pinned) {
      b.x += b.vx * cdt;
      b.y += b.vy * cdt;
    }
  }
}

function advanceVelocities(bodies: Body[], ddt: number): void {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (!b.pinned) {
      b.vx += b.ax * ddt;
      b.vy += b.ay * ddt;
    }
  }
}

/**
 * Single Yoshida 4th-order symplectic step.
 * Dramatically outperforms Euler/RK2 for long multi-body orbital choreography.
 */
export function yoshidaStep(
  bodies: Body[],
  dt: number,
  G = GRAVITY_G,
  eps = SOFTENING_EPS,
): void {
  advancePositions(bodies, YOSHIDA_C1 * dt);
  computeAccelerations(bodies, G, eps);
  advanceVelocities(bodies, YOSHIDA_D1 * dt);

  advancePositions(bodies, YOSHIDA_C2 * dt);
  computeAccelerations(bodies, G, eps);
  advanceVelocities(bodies, YOSHIDA_D2 * dt);

  advancePositions(bodies, YOSHIDA_C3 * dt);
  computeAccelerations(bodies, G, eps);
  advanceVelocities(bodies, YOSHIDA_D3 * dt);

  advancePositions(bodies, YOSHIDA_C4 * dt);
  computeAccelerations(bodies, G, eps);
}

/**
 * Estimates whether a close encounter requires additional temporal substeps
 * so high-speed slingshots never tunnel through planets or lose accuracy.
 */
function recommendedSubsteps(bodies: Body[], dt: number): number {
  const n = bodies.length;
  let maxUrgency = 0;
  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const safeDist = Math.max(dist, bi.radius + bj.radius + 4);
      const rvx = bj.vx - bi.vx;
      const rvy = bj.vy - bi.vy;
      const relSpeed = Math.sqrt(rvx * rvx + rvy * rvy);
      const urgency = (relSpeed * dt) / safeDist;
      if (urgency > maxUrgency) {
        maxUrgency = urgency;
      }
    }
  }
  if (maxUrgency <= 0.14) return 1;
  return Math.min(8, Math.ceil(maxUrgency / 0.12));
}

/**
 * Detects overlapping bodies and resolves inelastic momentum-conserving mergers.
 */
export function resolveCollisions(bodies: Body[]): CollisionEvent[] {
  const events: CollisionEvent[] = [];
  let merged = true;

  while (merged) {
    merged = false;
    const n = bodies.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = bodies[i];
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distSq = dx * dx + dy * dy;
        const touchDist = (a.radius + b.radius) * 0.92;
        if (distSq > touchDist * touchDist) continue;

        // Winner is heavier body (or higher class rank / pinned body)
        const aWins =
          a.pinned !== b.pinned
            ? a.pinned
            : a.mass !== b.mass
              ? a.mass > b.mass
              : KIND_RANK[a.kind] >= KIND_RANK[b.kind];

        const winner = aWins ? a : b;
        const loser = aWins ? b : a;
        const totalMass = winner.mass + loser.mass;

        const rvx = loser.vx - winner.vx;
        const rvy = loser.vy - winner.vy;
        const reducedMass = (winner.mass * loser.mass) / totalMass;
        const energy = 0.5 * reducedMass * (rvx * rvx + rvy * rvy);

        const impactX = (winner.x * loser.radius + loser.x * winner.radius) / (winner.radius + loser.radius);
        const impactY = (winner.y * loser.radius + loser.y * winner.radius) / (winner.radius + loser.radius);

        if (!winner.pinned) {
          winner.x = (winner.x * winner.mass + loser.x * loser.mass) / totalMass;
          winner.y = (winner.y * winner.mass + loser.y * loser.mass) / totalMass;
          winner.vx = (winner.vx * winner.mass + loser.vx * loser.mass) / totalMass;
          winner.vy = (winner.vy * winner.mass + loser.vy * loser.mass) / totalMass;
        }

        const prevMass = winner.mass;
        winner.mass = totalMass;
        // Promote rocky -> giant -> star if it accretes massive amounts
        if (winner.kind === 'moonlet' && winner.mass >= 12) {
          winner.kind = 'rocky';
        } else if (winner.kind === 'rocky' && winner.mass >= 80) {
          winner.kind = 'giant';
        } else if (winner.kind === 'giant' && winner.mass >= 750) {
          winner.kind = 'star';
          winner.color = '#ffd27d';
          winner.secondaryColor = '#e87a24';
          winner.atmosphereColor = 'rgba(255, 186, 73, 0.55)';
          winner.hasRing = false;
        }

        // Smooth radius growth that respects class density
        const newR =
          winner.kind === 'blackhole'
            ? radiusForMass('blackhole', totalMass)
            : Math.min(
                winner.kind === 'star' ? 48 : 34,
                Math.pow(Math.pow(winner.radius, 2.6) + Math.pow(loser.radius, 2.6), 1 / 2.6),
              );
        winner.radius = Math.max(winner.radius, newR);
        winner.flash = Math.min(1, winner.flash + 0.65 + (loser.mass / prevMass) * 0.4);

        events.push({
          x: impactX,
          y: impactY,
          vx: winner.vx,
          vy: winner.vy,
          energy,
          colorA: winner.kind === 'blackhole' ? '#f59e0b' : winner.color,
          colorB: loser.kind === 'blackhole' ? '#f59e0b' : loser.color,
          mergedRadius: winner.radius,
          absorbedIntoId: winner.id,
          involvedBlackHole: winner.kind === 'blackhole' || loser.kind === 'blackhole',
          massDestroyed: loser.mass,
        });

        bodies.splice(aWins ? j : i, 1);
        merged = true;
        break;
      }
      if (merged) break;
    }
  }

  return events;
}

/**
 * Advances the simulation by one fixed step (with adaptive close-encounter substeps)
 * and records orbital trails and collisions.
 */
export function stepSimulation(
  bodies: Body[],
  dt: number,
  options?: { recordTrails?: boolean; trailMinDist?: number; G?: number; eps?: number },
): StepResult {
  const G = options?.G ?? GRAVITY_G;
  const eps = options?.eps ?? SOFTENING_EPS;
  const recordTrails = options?.recordTrails ?? true;
  const trailMinDist = options?.trailMinDist ?? 2.2;

  const substeps = recommendedSubsteps(bodies, dt);
  const subDt = dt / substeps;
  const allCollisions: CollisionEvent[] = [];

  for (let s = 0; s < substeps; s++) {
    yoshidaStep(bodies, subDt, G, eps);
    const hits = resolveCollisions(bodies);
    if (hits.length > 0) {
      allCollisions.push(...hits);
      computeAccelerations(bodies, G, eps);
    }
  }

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    b.rotation += b.spin * dt;
    if (b.flash > 0) {
      b.flash = Math.max(0, b.flash - dt * 2.8);
    }
    if (recordTrails) {
      recordTrailPoint(b, trailMinDist);
    }
  }

  return { collisions: allCollisions, substepsUsed: substeps };
}

/**
 * Computes total mechanical energy (KE + softened PE) for stability verification.
 */
export function computeSystemEnergy(
  bodies: Body[],
  G = GRAVITY_G,
  eps = SOFTENING_EPS,
): number {
  let ke = 0;
  let pe = 0;
  const epsSq = eps * eps;
  const n = bodies.length;

  for (let i = 0; i < n; i++) {
    const bi = bodies[i];
    ke += 0.5 * bi.mass * (bi.vx * bi.vx + bi.vy * bi.vy);
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j];
      const dx = bj.x - bi.x;
      const dy = bj.y - bi.y;
      const dist = Math.sqrt(dx * dx + dy * dy + epsSq);
      pe -= (G * bi.mass * bj.mass) / dist;
    }
  }
  return ke + pe;
}

/**
 * Computes total linear momentum vector for conservation tests.
 */
export function computeTotalMomentum(bodies: Body[]): Vec2 {
  let px = 0;
  let py = 0;
  for (let i = 0; i < bodies.length; i++) {
    px += bodies[i].mass * bodies[i].vx;
    py += bodies[i].mass * bodies[i].vy;
  }
  return { x: px, y: py };
}

/**
 * Finds the dominant gravitational attractor acting on a point (x, y).
 */
export function findDominantAttractor(
  bodies: Body[],
  x: number,
  y: number,
  excludeId = -1,
): Body | null {
  let best: Body | null = null;
  let bestPull = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.id === excludeId) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const distSq = dx * dx + dy * dy + SOFTENING_EPS * SOFTENING_EPS;
    const pull = b.mass / distSq;
    if (pull > bestPull) {
      bestPull = pull;
      best = b;
    }
  }
  return best;
}

/**
 * Computes circular orbital speed around an attractor at position (x, y).
 */
export function computeCircularSpeed(
  attractor: Body,
  x: number,
  y: number,
  G = GRAVITY_G,
): number {
  const dx = x - attractor.x;
  const dy = y - attractor.y;
  const r = Math.sqrt(dx * dx + dy * dy);
  if (r < 1) return 0;
  return Math.sqrt((G * attractor.mass) / r);
}

/**
 * Computes drag-to-launch velocity vector using tactile slingshot pullback:
 * dragging back from origin -> fling forward along (origin - pointer).
 */
export function computeLaunchVelocity(origin: Vec2, pointer: Vec2): Vec2 {
  const rawX = (origin.x - pointer.x) * LAUNCH_VELOCITY_SCALE;
  const rawY = (origin.y - pointer.y) * LAUNCH_VELOCITY_SCALE;
  const speed = Math.sqrt(rawX * rawX + rawY * rawY);
  if (speed <= MAX_LAUNCH_SPEED) {
    return { x: rawX, y: rawY };
  }
  const scale = MAX_LAUNCH_SPEED / speed;
  return { x: rawX * scale, y: rawY * scale };
}

/**
 * Predicts the forward curved N-body trajectory of a candidate launched body
 * using lightweight fixed-step Velocity Verlet over a cloned body snapshot.
 */
export function predictLaunchTrajectory(
  bodies: Body[],
  origin: Vec2,
  velocity: Vec2,
  kind: BodyKind,
  options?: { steps?: number; dt?: number; G?: number; eps?: number },
): TrajectoryPreview {
  const steps = options?.steps ?? 150;
  const dt = options?.dt ?? 0.032;
  const G = options?.G ?? GRAVITY_G;
  const eps = options?.eps ?? SOFTENING_EPS;
  const epsSq = eps * eps;

  const preset = PRESET_BY_KIND[kind];
  const launchMass = preset.mass;
  const launchRadius = preset.radius;
  const launchSpeed = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y);

  const dominant = findDominantAttractor(bodies, origin.x, origin.y);
  let circularSpeed: number | null = null;
  let isNearCircular = false;
  let orbitState: TrajectoryPreview['orbitState'] = 'free';

  if (dominant) {
    const dx = origin.x - dominant.x;
    const dy = origin.y - dominant.y;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r > dominant.radius + launchRadius) {
      circularSpeed = computeCircularSpeed(dominant, origin.x, origin.y, G);
      const relVx = velocity.x - dominant.vx;
      const relVy = velocity.y - dominant.vy;
      const relSpeed = Math.sqrt(relVx * relVx + relVy * relVy);
      const escapeSpeed = circularSpeed * Math.SQRT2;
      if (Math.abs(relSpeed - circularSpeed) / circularSpeed < 0.1) {
        isNearCircular = true;
        orbitState = 'circular';
      } else if (relSpeed < escapeSpeed) {
        orbitState = 'bound';
      } else {
        orbitState = 'escape';
      }
    }
  }

  // Clone lightweight state arrays for zero-mutation prediction
  const simCount = bodies.length + 1;
  const px = new Float64Array(simCount);
  const py = new Float64Array(simCount);
  const vx = new Float64Array(simCount);
  const vy = new Float64Array(simCount);
  const ax = new Float64Array(simCount);
  const ay = new Float64Array(simCount);
  const mass = new Float64Array(simCount);
  const rad = new Float64Array(simCount);
  const pinned = new Uint8Array(simCount);

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    px[i] = b.x;
    py[i] = b.y;
    vx[i] = b.vx;
    vy[i] = b.vy;
    mass[i] = b.mass;
    rad[i] = b.radius;
    pinned[i] = b.pinned ? 1 : 0;
  }

  const probeIdx = bodies.length;
  px[probeIdx] = origin.x;
  py[probeIdx] = origin.y;
  vx[probeIdx] = velocity.x;
  vy[probeIdx] = velocity.y;
  mass[probeIdx] = launchMass;
  rad[probeIdx] = launchRadius;
  pinned[probeIdx] = 0;

  const calcAcc = () => {
    for (let i = 0; i < simCount; i++) {
      ax[i] = 0;
      ay[i] = 0;
    }
    for (let i = 0; i < simCount; i++) {
      for (let j = i + 1; j < simCount; j++) {
        const dx = px[j] - px[i];
        const dy = py[j] - py[i];
        const d2 = dx * dx + dy * dy + epsSq;
        const invD = 1 / Math.sqrt(d2);
        const gInv = G * invD * invD * invD;
        if (!pinned[i]) {
          const fi = gInv * mass[j];
          ax[i] += dx * fi;
          ay[i] += dy * fi;
        }
        if (!pinned[j]) {
          const fj = gInv * mass[i];
          ax[j] -= dx * fj;
          ay[j] -= dy * fj;
        }
      }
    }
  };

  calcAcc();

  const points: Vec2[] = [{ x: origin.x, y: origin.y }];
  let impactPoint: Vec2 | null = null;
  let impactBodyId: number | null = null;

  for (let s = 0; s < steps; s++) {
    // Velocity Verlet step
    for (let i = 0; i < simCount; i++) {
      if (!pinned[i]) {
        vx[i] += ax[i] * dt * 0.5;
        vy[i] += ay[i] * dt * 0.5;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
      }
    }
    calcAcc();
    for (let i = 0; i < simCount; i++) {
      if (!pinned[i]) {
        vx[i] += ax[i] * dt * 0.5;
        vy[i] += ay[i] * dt * 0.5;
      }
    }

    // Check impact of candidate probe body against existing bodies
    for (let i = 0; i < bodies.length; i++) {
      const dx = px[probeIdx] - px[i];
      const dy = py[probeIdx] - py[i];
      const touch = (rad[probeIdx] + rad[i]) * 0.92;
      if (dx * dx + dy * dy <= touch * touch) {
        impactPoint = { x: px[probeIdx], y: py[probeIdx] };
        impactBodyId = bodies[i].id;
        orbitState = 'impact';
        points.push(impactPoint);
        break;
      }
    }
    if (impactPoint) break;

    if (s % 2 === 0 || s === steps - 1) {
      points.push({ x: px[probeIdx], y: py[probeIdx] });
    }
  }

  return {
    points,
    impactPoint,
    impactBodyId,
    launchSpeed,
    circularSpeed,
    isNearCircular,
    orbitState,
    dominantBodyId: dominant?.id ?? null,
    dominantBodyName: dominant?.name ?? null,
  };
}

/**
 * Removes extreme runaway bodies far beyond any interesting view (> 12,000 px)
 * while keeping distant slingshots intact.
 */
export function countOutOfBounds(bodies: Body[], limit = 15000): number {
  let c = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || Math.hypot(b.x, b.y) > limit) {
      c++;
    }
  }
  return c;
}
