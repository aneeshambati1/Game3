import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_FIXED_DT,
  GRAVITY_G,
  computeCircularSpeed,
  computeLaunchVelocity,
  computeSystemEnergy,
  computeTotalMomentum,
  createBody,
  predictLaunchTrajectory,
  resetBodySequence,
  resolveCollisions,
  stepSimulation,
} from './physics';
import { SCENARIO_BY_ID } from './scenarios';

test('circular two-body orbit conserves energy over 2000 fixed steps', () => {
  resetBodySequence();
  const star = createBody({ name: 'Star', kind: 'star', x: 0, y: 0, vx: 0, vy: 0, mass: 1200, radius: 22 });
  const r = 180;
  const v = computeCircularSpeed(star, r, 0);
  const planet = createBody({ name: 'Planet', kind: 'rocky', x: r, y: 0, vx: 0, vy: v, mass: 15, radius: 7 });

  // Remove center of mass drift
  const totalM = star.mass + planet.mass;
  const dvy = (planet.mass * v) / totalM;
  star.vy -= dvy;
  planet.vy -= dvy;

  const bodies = [star, planet];
  const e0 = computeSystemEnergy(bodies);

  for (let i = 0; i < 2000; i++) {
    const res = stepSimulation(bodies, BASE_FIXED_DT, { recordTrails: false });
    assert.equal(res.collisions.length, 0, 'Circular orbit should not collide');
  }

  const e1 = computeSystemEnergy(bodies);
  const relDrift = Math.abs((e1 - e0) / e0);
  assert.ok(relDrift < 0.002, `Expected energy drift < 0.2%, got ${(relDrift * 100).toFixed(4)}%`);
});

test('inelastic collision conserves linear momentum exactly', () => {
  resetBodySequence();
  const a = createBody({ name: 'A', kind: 'giant', x: 0, y: 0, vx: 12, vy: -5, mass: 100, radius: 14 });
  const b = createBody({ name: 'B', kind: 'rocky', x: 10, y: 0, vx: -40, vy: 28, mass: 25, radius: 8 });
  const bodies = [a, b];

  const p0 = computeTotalMomentum(bodies);
  const events = resolveCollisions(bodies);

  assert.equal(events.length, 1);
  assert.equal(bodies.length, 1);
  assert.equal(bodies[0].mass, 125);

  const p1 = computeTotalMomentum(bodies);
  assert.ok(Math.abs(p1.x - p0.x) < 1e-9, `Expected px conserved: ${p0.x} vs ${p1.x}`);
  assert.ok(Math.abs(p1.y - p0.y) < 1e-9, `Expected py conserved: ${p0.y} vs ${p1.y}`);
});

test('Figure-8 three-body choreography remains bounded and energy-stable', () => {
  resetBodySequence();
  const specs = SCENARIO_BY_ID['figure-eight'].build();
  const bodies = specs.map((s) => createBody(s));
  const e0 = computeSystemEnergy(bodies);

  // Run 25 simulated seconds (~3000 steps)
  for (let i = 0; i < 3000; i++) {
    const res = stepSimulation(bodies, BASE_FIXED_DT, { recordTrails: false });
    assert.equal(res.collisions.length, 0, `Figure-8 should not collide at step ${i}`);
  }

  const e1 = computeSystemEnergy(bodies);
  const relDrift = Math.abs((e1 - e0) / e0);
  assert.ok(relDrift < 0.01, `Expected Figure-8 energy drift < 1%, got ${(relDrift * 100).toFixed(4)}%`);

  for (const b of bodies) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y));
    assert.ok(Math.hypot(b.x, b.y) < 420, `Body ${b.name} escaped Figure-8 bounds`);
  }
});

test('Solar Waltz survives opening 15 seconds with zero collisions and finite positions', () => {
  resetBodySequence();
  const bodies = SCENARIO_BY_ID['solar-waltz'].build().map((s) => createBody(s));
  const initialCount = bodies.length;

  for (let i = 0; i < 1800; i++) {
    stepSimulation(bodies, BASE_FIXED_DT, { recordTrails: true });
  }

  assert.equal(bodies.length, initialCount, 'Solar Waltz planets should survive initial 15s');
  for (const b of bodies) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y));
    if (b.kind !== 'star') {
      assert.ok(b.trail.count > 20, `Orbiting body ${b.name} should accumulate trail points`);
    }
  }
});

test('launch velocity uses slingshot pullback and clamps maximum speed', () => {
  const v = computeLaunchVelocity({ x: 100, y: 100 }, { x: 60, y: 100 });
  assert.ok(v.x > 0, 'Dragging left should fling right');
  assert.equal(v.y, 0);

  const clamped = computeLaunchVelocity({ x: 0, y: 0 }, { x: -10000, y: 0 });
  const speed = Math.hypot(clamped.x, clamped.y);
  assert.ok(speed <= 420.001, `Launch speed should be clamped <= 420, got ${speed}`);
});

test('trajectory prediction flags direct collision with central star', () => {
  resetBodySequence();
  const star = createBody({ name: 'Star', kind: 'star', x: 0, y: 0, vx: 0, vy: 0, mass: 1200, radius: 24 });
  const preview = predictLaunchTrajectory([star], { x: -160, y: 0 }, { x: 120, y: 0 }, 'rocky');
  assert.equal(preview.orbitState, 'impact');
  assert.ok(preview.impactPoint !== null, 'Direct shot should predict impact point');
  assert.equal(preview.impactBodyId, star.id);
});

test('trajectory prediction classifies near-circular orbit accurately', () => {
  resetBodySequence();
  const star = createBody({ name: 'Star', kind: 'star', x: 0, y: 0, vx: 0, vy: 0, mass: 1000, radius: 22 });
  const vCirc = Math.sqrt((GRAVITY_G * star.mass) / 200);
  const preview = predictLaunchTrajectory([star], { x: 200, y: 0 }, { x: 0, y: vCirc }, 'rocky');
  assert.equal(preview.orbitState, 'circular');
  assert.equal(preview.isNearCircular, true);
  assert.equal(preview.impactPoint, null);
});
