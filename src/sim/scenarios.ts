import { GRAVITY_G } from './physics';
import type { ScenarioBodySpec, ScenarioSpec } from './types';

function circularSpeed(centralMass: number, r: number): number {
  return Math.sqrt((GRAVITY_G * centralMass) / r);
}

/** Removes net center-of-mass momentum so multi-body systems stay centered. */
function zeroMomentum(bodies: ScenarioBodySpec[]): ScenarioBodySpec[] {
  let totalMass = 0;
  let px = 0;
  let py = 0;
  for (const b of bodies) {
    const m = b.mass ?? 1;
    totalMass += m;
    px += m * b.vx;
    py += m * b.vy;
  }
  const dvx = px / totalMass;
  const dvy = py / totalMass;
  for (const b of bodies) {
    b.vx -= dvx;
    b.vy -= dvy;
  }
  return bodies;
}

export const SCENARIOS: readonly ScenarioSpec[] = [
  {
    id: 'solar-waltz',
    label: 'Solar Waltz',
    shortDesc: 'Balanced planetary system with ringed giant and grazing comet',
    recommendedZoom: 0.88,
    recommendedTrail: 'medium',
    build: (): ScenarioBodySpec[] => {
      const starMass = 1250;
      return zeroMomentum([
        {
          name: 'Helios',
          kind: 'star',
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          mass: starMass,
          radius: 26,
          color: '#ffd27d',
          secondaryColor: '#e87a24',
          atmosphereColor: 'rgba(255, 190, 82, 0.6)',
        },
        {
          name: 'Cinder',
          kind: 'rocky',
          x: 98,
          y: 0,
          vx: 0,
          vy: circularSpeed(starMass, 98),
          mass: 6,
          radius: 5.8,
          color: '#d98a5f',
          secondaryColor: '#7c2d12',
          atmosphereColor: 'rgba(251, 146, 60, 0.32)',
        },
        {
          name: 'Pelagos',
          kind: 'rocky',
          x: -172,
          y: 0,
          vx: 0,
          vy: -circularSpeed(starMass, 172),
          mass: 10,
          radius: 8,
          color: '#5ea8d6',
          secondaryColor: '#1e3a5f',
          atmosphereColor: 'rgba(96, 165, 250, 0.45)',
        },
        {
          name: 'Kestrel',
          kind: 'giant',
          x: 0,
          y: 268,
          vx: -circularSpeed(starMass, 268),
          vy: 0,
          mass: 42,
          radius: 14,
          color: '#e0a96d',
          secondaryColor: '#8c5332',
          hasRing: true,
          ringTilt: -0.32,
          ringColor: 'rgba(235, 206, 164, 0.5)',
        },
        {
          name: 'Thalassa',
          kind: 'giant',
          x: 0,
          y: -378,
          vx: circularSpeed(starMass, 378),
          vy: 0,
          mass: 28,
          radius: 11.2,
          color: '#74b3c9',
          secondaryColor: '#2c5364',
          hasRing: false,
        },
        {
          name: 'Halley-7',
          kind: 'moonlet',
          x: -330,
          y: -210,
          vx: 27,
          vy: -42,
          mass: 1.2,
          radius: 4.2,
          color: '#e2e8f0',
          secondaryColor: '#64748b',
          atmosphereColor: 'rgba(186, 230, 253, 0.5)',
        },
      ]);
    },
  },
  {
    id: 'figure-eight',
    label: 'Figure-8',
    shortDesc: 'Chenciner-Montgomery three-body periodic braid',
    recommendedZoom: 1.15,
    recommendedTrail: 'long',
    build: (): ScenarioBodySpec[] => {
      const L = 195;
      const M = 640;
      const vScale = Math.sqrt((GRAVITY_G * M) / L);

      const p1x = -0.97000436 * L;
      const p1y = 0.24308753 * L;
      const p2x = 0.97000436 * L;
      const p2y = -0.24308753 * L;

      const v3x = -0.93240737 * vScale;
      const v3y = -0.86473146 * vScale;
      const v1x = -v3x / 2;
      const v1y = -v3y / 2;

      return [
        {
          name: 'Alpha',
          kind: 'star',
          x: p1x,
          y: p1y,
          vx: v1x,
          vy: v1y,
          mass: M,
          radius: 17,
          color: '#ffd27d',
          secondaryColor: '#d97706',
          atmosphereColor: 'rgba(255, 200, 100, 0.55)',
        },
        {
          name: 'Beta',
          kind: 'star',
          x: p2x,
          y: p2y,
          vx: v1x,
          vy: v1y,
          mass: M,
          radius: 17,
          color: '#93c5fd',
          secondaryColor: '#2563eb',
          atmosphereColor: 'rgba(147, 197, 253, 0.58)',
        },
        {
          name: 'Gamma',
          kind: 'star',
          x: 0,
          y: 0,
          vx: v3x,
          vy: v3y,
          mass: M,
          radius: 17,
          color: '#ff9b7b',
          secondaryColor: '#c2410c',
          atmosphereColor: 'rgba(255, 140, 105, 0.55)',
        },
      ];
    },
  },
  {
    id: 'binary-pair',
    label: 'Binary Pair',
    shortDesc: 'Twin orbiting stars with circumbinary worlds',
    recommendedZoom: 0.78,
    recommendedTrail: 'medium',
    build: (): ScenarioBodySpec[] => {
      const m = 750;
      const d = 78;
      // Exact circular binary speed: v = sqrt(G * m / (4 * d))
      const vStar = Math.sqrt((GRAVITY_G * m) / (4 * d));
      const totalM = m * 2;
      const outerR1 = 296;
      const outerR2 = 408;
      return zeroMomentum([
        {
          name: 'Solis A',
          kind: 'star',
          x: -d,
          y: 0,
          vx: 0,
          vy: -vStar,
          mass: m,
          radius: 21,
          color: '#ffd27d',
          secondaryColor: '#ea580c',
          atmosphereColor: 'rgba(255, 192, 92, 0.58)',
        },
        {
          name: 'Solis B',
          kind: 'star',
          x: d,
          y: 0,
          vx: 0,
          vy: vStar,
          mass: m,
          radius: 19,
          color: '#93c5fd',
          secondaryColor: '#2563eb',
          atmosphereColor: 'rgba(147, 197, 253, 0.55)',
        },
        {
          name: 'Vesper',
          kind: 'rocky',
          x: 0,
          y: -outerR1,
          vx: circularSpeed(totalM, outerR1),
          vy: 0,
          mass: 8,
          radius: 7.5,
          color: '#72b8a3',
          secondaryColor: '#115e59',
          atmosphereColor: 'rgba(94, 234, 212, 0.35)',
        },
        {
          name: 'Aurelia',
          kind: 'giant',
          x: 0,
          y: outerR2,
          vx: -circularSpeed(totalM, outerR2),
          vy: 0,
          mass: 36,
          radius: 13.5,
          color: '#e0a96d',
          secondaryColor: '#92400e',
          hasRing: true,
          ringTilt: 0.25,
          ringColor: 'rgba(232, 204, 162, 0.45)',
        },
      ]);
    },
  },
  {
    id: 'slingshot-gate',
    label: 'Slingshot Gate',
    shortDesc: 'Singularity core with incoming probes executing gravity assists',
    recommendedZoom: 0.82,
    recommendedTrail: 'long',
    build: (): ScenarioBodySpec[] => {
      const bhMass = 2200;
      return zeroMomentum([
        {
          name: 'Aether Core',
          kind: 'blackhole',
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          mass: bhMass,
          radius: 17,
        },
        {
          name: 'Sentinel',
          kind: 'giant',
          x: 215,
          y: 0,
          vx: 0,
          vy: circularSpeed(bhMass, 215),
          mass: 56,
          radius: 13,
          color: '#74b3c9',
          secondaryColor: '#1e3a5f',
          hasRing: true,
          ringTilt: -0.22,
          ringColor: 'rgba(165, 223, 238, 0.45)',
        },
        {
          name: 'Beacon',
          kind: 'rocky',
          x: -310,
          y: 0,
          vx: 0,
          vy: -circularSpeed(bhMass, 310),
          mass: 14,
          radius: 7.5,
          color: '#d98a5f',
        },
        {
          name: 'Probe-1',
          kind: 'moonlet',
          x: -390,
          y: 155,
          vx: 108,
          vy: 0,
          mass: 1.4,
          radius: 4.5,
          color: '#e2e8f0',
        },
        {
          name: 'Probe-2',
          kind: 'moonlet',
          x: -410,
          y: -175,
          vx: 98,
          vy: 0,
          mass: 1.4,
          radius: 4.5,
          color: '#bae6fd',
        },
        {
          name: 'Probe-3',
          kind: 'moonlet',
          x: 375,
          y: -190,
          vx: -98,
          vy: 0,
          mass: 1.4,
          radius: 4.5,
          color: '#fde68a',
        },
      ]);
    },
  },
  {
    id: 'ring-system',
    label: 'Ring Nursery',
    shortDesc: 'Central star surrounded by a resonant ring of orbiting worlds',
    recommendedZoom: 1.0,
    recommendedTrail: 'short',
    build: (): ScenarioBodySpec[] => {
      const m = 1050;
      const bodies: ScenarioBodySpec[] = [
        {
          name: 'Chronos',
          kind: 'star',
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          mass: m,
          radius: 23,
          color: '#ffd27d',
          secondaryColor: '#c2410c',
        },
      ];

      const innerCount = 8;
      for (let i = 0; i < innerCount; i++) {
        const angle = (i / innerCount) * Math.PI * 2;
        const r = 132;
        const v = circularSpeed(m, r);
        bodies.push({
          name: `M-${i + 1}`,
          kind: 'moonlet',
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * r,
          vx: -Math.sin(angle) * v,
          vy: Math.cos(angle) * v,
          mass: 1.4,
          radius: 4.1,
          color: i % 2 === 0 ? '#cbd5e1' : '#93c5fd',
        });
      }

      const outerCount = 5;
      for (let i = 0; i < outerCount; i++) {
        const angle = (i / outerCount) * Math.PI * 2 + 0.3;
        const r = 240;
        const v = circularSpeed(m, r);
        bodies.push({
          name: `Ring-${i + 1}`,
          kind: 'rocky',
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * r,
          vx: -Math.sin(angle) * v,
          vy: Math.cos(angle) * v,
          mass: 12,
          radius: 7,
          color: ['#5ea8d6', '#d98a5f', '#72b8a3', '#c8b489', '#8aa2d3'][i],
        });
      }

      return zeroMomentum(bodies);
    },
  },
];

export const SCENARIO_BY_ID: Record<string, ScenarioSpec> = SCENARIOS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<string, ScenarioSpec>,
);
