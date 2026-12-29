import assert from 'node:assert/strict';
import test from 'node:test';
import {
  REAL_SOLAR_SYSTEM,
  SI_AU,
  SI_C,
  SOLAR_MASS_KG,
  escapeSpeedMs,
  keplerPosition3D,
  lorentzGamma,
  visVivaSpeedMs,
} from './realSolarSystem';

test('Earth mean orbital speed matches NASA value (~29.78 km/s)', () => {
  const v = visVivaSpeedMs(SOLAR_MASS_KG, SI_AU, SI_AU) / 1000;
  assert.ok(Math.abs(v - 29.78) < 0.05, `Expected ~29.78 km/s, got ${v}`);
});

test('Earth surface escape velocity matches physics (~11.186 km/s)', () => {
  const earth = REAL_SOLAR_SYSTEM.find((p) => p.id === 'earth')!;
  const vEsc = escapeSpeedMs(earth.massKg, earth.radiusKm * 1000) / 1000;
  assert.ok(Math.abs(vEsc - 11.186) < 0.05, `Expected ~11.186 km/s, got ${vEsc}`);
});

test('Mercury vis-viva speeds match Kepler mechanics (r=a, perihelion, aphelion)', () => {
  const mercury = REAL_SOLAR_SYSTEM.find((p) => p.id === 'mercury')!;
  const aM = mercury.semiMajorAxisAU * SI_AU;
  const vAtA = visVivaSpeedMs(SOLAR_MASS_KG, aM, aM) / 1000;
  const vPeri = visVivaSpeedMs(SOLAR_MASS_KG, aM * (1 - mercury.eccentricity), aM) / 1000;
  const vAph = visVivaSpeedMs(SOLAR_MASS_KG, aM * (1 + mercury.eccentricity), aM) / 1000;
  assert.ok(Math.abs(vAtA - 47.87) < 0.05, `Expected ~47.87 km/s at r=a, got ${vAtA}`);
  assert.ok(Math.abs(vPeri - 58.98) < 0.1, `Expected ~58.98 km/s at perihelion, got ${vPeri}`);
  assert.ok(Math.abs(vAph - 38.86) < 0.1, `Expected ~38.86 km/s at aphelion, got ${vAph}`);
});

test('Saturn orbital speed matches NASA value (~9.68 km/s)', () => {
  const saturn = REAL_SOLAR_SYSTEM.find((p) => p.id === 'saturn')!;
  const meanV = visVivaSpeedMs(SOLAR_MASS_KG, saturn.semiMajorAxisAU * SI_AU, saturn.semiMajorAxisAU * SI_AU) / 1000;
  assert.ok(Math.abs(meanV - 9.68) < 0.1, `Expected ~9.68 km/s, got ${meanV}`);
});

test('Special relativity Lorentz gamma matches known analytical checkpoints', () => {
  assert.ok(Math.abs(lorentzGamma(0) - 1) < 1e-6);
  assert.ok(Math.abs(lorentzGamma(0.8660254 * SI_C) - 2.0) < 0.01);
  assert.ok(Math.abs(lorentzGamma(0.99 * SI_C) - 7.0888) < 0.02);
});

test('3D inclined orbit produces non-zero Y height for inclined planets', () => {
  const mercury = REAL_SOLAR_SYSTEM.find((p) => p.id === 'mercury')!;
  const p = keplerPosition3D(mercury, Math.PI * 0.5);
  assert.ok(Math.abs(p.yM) > 1e9, `Expected real inclined Z/Y displacement, got ${p.yM}`);
});
