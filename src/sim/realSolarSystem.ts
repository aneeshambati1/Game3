/**
 * Real-world SI-unit astronomical constants & NASA JPL-sourced Solar System
 * physical ephemeris data. All orbital speeds are derived honestly from the
 * vis-viva equation v = sqrt(G * M_sun * (2 / r - 1 / a)) in real 3D space.
 */

export const SI_G = 6.67430e-11; // m^3 kg^-1 s^-2
export const SI_AU = 1.495978707e11; // m
export const SI_C = 299792458; // m/s (exact definition of speed of light)
export const SI_KM = 1000;
export const SOLAR_MASS_KG = 1.98847e30; // kg
export const SOLAR_RADIUS_KM = 695700; // km

export interface RealPlanetData {
  id: string;
  name: string;
  kind: 'star' | 'rocky' | 'giant' | 'moonlet';
  /** Mass in kilograms (SI) */
  massKg: number;
  /** Mean equatorial radius in km (SI) */
  radiusKm: number;
  /** Semi-major axis around parent in AU (0 for Sun; Moon uses parentId='earth') */
  semiMajorAxisAU: number;
  /** Orbital eccentricity (0 = circle, >0 = ellipse) */
  eccentricity: number;
  /** Orbital inclination relative to ecliptic plane in degrees */
  inclinationDeg: number;
  /** Longitude of ascending node in degrees */
  ascendingNodeDeg: number;
  /** Initial orbital anomaly phase in radians for dramatic hero framing */
  initialAnomalyRad: number;
  /** Axial obliquity / tilt in degrees */
  axialTiltDeg: number;
  /** Visual surface biome: 0 earth, 1 mars, 2 gas, 3 rocky/crater, 4 venus, 5 ice giant */
  biome: number;
  color: string;
  secondaryColor: string;
  atmosphereColor: string;
  hasClouds: boolean;
  hasRing?: boolean;
  ringInnerFactor?: number;
  ringOuterFactor?: number;
  parentId?: string;
  description: string;
}

export const REAL_SOLAR_SYSTEM: readonly RealPlanetData[] = [
  {
    id: 'sun',
    name: 'Sun',
    kind: 'star',
    massKg: SOLAR_MASS_KG,
    radiusKm: SOLAR_RADIUS_KM,
    semiMajorAxisAU: 0,
    eccentricity: 0,
    inclinationDeg: 0,
    ascendingNodeDeg: 0,
    initialAnomalyRad: 0,
    axialTiltDeg: 7.25,
    biome: -1,
    color: '#ffd782',
    secondaryColor: '#e87a24',
    atmosphereColor: '#ffba52',
    hasClouds: false,
    description: 'G2V main-sequence star containing 99.86% of Solar System mass.',
  },
  {
    id: 'mercury',
    name: 'Mercury',
    kind: 'rocky',
    massKg: 3.3011e23,
    radiusKm: 2439.7,
    semiMajorAxisAU: 0.387098,
    eccentricity: 0.20563,
    inclinationDeg: 7.005,
    ascendingNodeDeg: 48.3,
    initialAnomalyRad: 0.9,
    axialTiltDeg: 0.03,
    biome: 3,
    color: '#9c958d',
    secondaryColor: '#524e4a',
    atmosphereColor: '#8d96a6',
    hasClouds: false,
    description: 'Heavily cratered iron-rich world with the highest planetary eccentricity.',
  },
  {
    id: 'venus',
    name: 'Venus',
    kind: 'rocky',
    massKg: 4.8675e24,
    radiusKm: 6051.8,
    semiMajorAxisAU: 0.723332,
    eccentricity: 0.00677,
    inclinationDeg: 3.3947,
    ascendingNodeDeg: 76.7,
    initialAnomalyRad: 2.35,
    axialTiltDeg: 177.36,
    biome: 4,
    color: '#e6c896',
    secondaryColor: '#a67b46',
    atmosphereColor: '#f5d293',
    hasClouds: true,
    description: 'Runaway greenhouse wrapped in super-rotating sulfuric acid clouds.',
  },
  {
    id: 'earth',
    name: 'Earth',
    kind: 'rocky',
    massKg: 5.97237e24,
    radiusKm: 6371.0,
    semiMajorAxisAU: 1.0,
    eccentricity: 0.0167086,
    inclinationDeg: 0.0,
    ascendingNodeDeg: 0,
    initialAnomalyRad: -0.52,
    axialTiltDeg: 23.439,
    biome: 0,
    color: '#2b6cb0',
    secondaryColor: '#1f4e3d',
    atmosphereColor: '#4fa8ff',
    hasClouds: true,
    description: 'Liquid water ocean world with nitrogen-oxygen Rayleigh scattering sky.',
  },
  {
    id: 'moon',
    name: 'Moon',
    kind: 'moonlet',
    massKg: 7.342e22,
    radiusKm: 1737.4,
    semiMajorAxisAU: 0.00257, // ~384,400 km
    eccentricity: 0.0549,
    inclinationDeg: 5.145,
    ascendingNodeDeg: 125,
    initialAnomalyRad: -2.25,
    axialTiltDeg: 6.68,
    biome: 3,
    color: '#c7c5c0',
    secondaryColor: '#696864',
    atmosphereColor: '#a0aab8',
    hasClouds: false,
    parentId: 'earth',
    description: 'Tidally locked silicate natural satellite orbiting Earth at 384,400 km.',
  },
  {
    id: 'mars',
    name: 'Mars',
    kind: 'rocky',
    massKg: 6.4171e23,
    radiusKm: 3389.5,
    semiMajorAxisAU: 1.523679,
    eccentricity: 0.0934,
    inclinationDeg: 1.85,
    ascendingNodeDeg: 49.6,
    initialAnomalyRad: 0.42,
    axialTiltDeg: 25.19,
    biome: 1,
    color: '#c76842',
    secondaryColor: '#6b3220',
    atmosphereColor: '#e8986c',
    hasClouds: false,
    description: 'Iron-oxide desert planet with polar water/CO2 ice caps and giant canyons.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'giant',
    massKg: 1.8982e27,
    radiusKm: 69911,
    semiMajorAxisAU: 5.2044,
    eccentricity: 0.0489,
    inclinationDeg: 1.303,
    ascendingNodeDeg: 100.5,
    initialAnomalyRad: 1.35,
    axialTiltDeg: 3.13,
    biome: 2,
    color: '#d8b48c',
    secondaryColor: '#8d5333',
    atmosphereColor: '#e0c098',
    hasClouds: true,
    description: 'Gas giant 318× Earth mass with banded zonal jets and anticyclonic storms.',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    kind: 'giant',
    massKg: 5.6834e26,
    radiusKm: 58232,
    semiMajorAxisAU: 9.5826,
    eccentricity: 0.0565,
    inclinationDeg: 2.485,
    ascendingNodeDeg: 113.7,
    initialAnomalyRad: 2.65,
    axialTiltDeg: 26.73,
    biome: 2,
    color: '#e6cf9f',
    secondaryColor: '#9e7e4f',
    atmosphereColor: '#ebd7ad',
    hasClouds: true,
    hasRing: true,
    ringInnerFactor: 1.24,
    ringOuterFactor: 2.38,
    description: 'Ringed gas giant encircled by vast water-ice ringlet divisions.',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    kind: 'giant',
    massKg: 8.681e25,
    radiusKm: 25362,
    semiMajorAxisAU: 19.201,
    eccentricity: 0.0457,
    inclinationDeg: 0.773,
    ascendingNodeDeg: 74.0,
    initialAnomalyRad: 2.6,
    axialTiltDeg: 97.77,
    biome: 5,
    color: '#7fd1dc',
    secondaryColor: '#3f8a99',
    atmosphereColor: '#99e6ef',
    hasClouds: false,
    hasRing: true,
    ringInnerFactor: 1.5,
    ringOuterFactor: 1.85,
    description: 'Ice giant rotating sideways with a pale methane-rich atmosphere.',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    kind: 'giant',
    massKg: 1.02413e26,
    radiusKm: 24622,
    semiMajorAxisAU: 30.047,
    eccentricity: 0.0113,
    inclinationDeg: 1.77,
    ascendingNodeDeg: 131.8,
    initialAnomalyRad: -2.25,
    axialTiltDeg: 28.32,
    biome: 5,
    color: '#3f6fe0',
    secondaryColor: '#1d3680',
    atmosphereColor: '#6696ff',
    hasClouds: true,
    description: 'Supersonic-wind ice giant at 30 AU, the farthest major planet.',
  },
];

/**
 * Exact vis-viva equation for real orbital speed in meters per second.
 */
export function visVivaSpeedMs(
  centralMassKg: number,
  radiusMeters: number,
  semiMajorAxisMeters: number,
): number {
  const mu = SI_G * centralMassKg;
  const term = 2 / radiusMeters - 1 / semiMajorAxisMeters;
  return term > 0 ? Math.sqrt(mu * term) : 0;
}

/**
 * Exact Newtonian escape speed in meters per second at radius `r`.
 */
export function escapeSpeedMs(massKg: number, radiusMeters: number): number {
  return Math.sqrt((2 * SI_G * massKg) / radiusMeters);
}

/**
 * Special relativity Lorentz factor γ = 1 / sqrt(1 - (v/c)^2).
 */
export function lorentzGamma(speedMs: number): number {
  const beta = Math.min(0.999999, Math.max(0, speedMs / SI_C));
  return 1 / Math.sqrt(1 - beta * beta);
}

/**
 * Converts a Solar System planet's orbital radius (AU) into a navigable 3D
 * scene radius using monotonic power compression so inner rocky worlds and
 * outer gas/ice giants are all dramatically visitable in one cockpit vista
 * while preserving exact SI telemetry readouts (AU, km, km/s, γ).
 */
export function displayOrbitRadiusFromAU(au: number): number {
  if (au <= 0) return 0;
  return Math.pow(au, 0.56) * 240;
}

/**
 * Computes true 3D Cartesian heliocentric position (meters) and speed (m/s)
 * from a planet's orbital elements at true anomaly `theta`.
 */
export function keplerPosition3D(
  planet: RealPlanetData,
  thetaRad = planet.initialAnomalyRad,
): { xM: number; yM: number; zM: number; distM: number; speedMs: number } {
  if (planet.semiMajorAxisAU <= 0) {
    return { xM: 0, yM: 0, zM: 0, distM: 0, speedMs: 0 };
  }
  const aM = planet.semiMajorAxisAU * SI_AU;
  const e = planet.eccentricity;
  const rM = (aM * (1 - e * e)) / (1 + e * Math.cos(thetaRad));

  const xOrb = rM * Math.cos(thetaRad);
  const zOrb = rM * Math.sin(thetaRad);

  const inc = (planet.inclinationDeg * Math.PI) / 180;
  const omega = (planet.ascendingNodeDeg * Math.PI) / 180;

  // Rotate orbital plane by inclination around X, then ascending node around Y
  const yInc = zOrb * Math.sin(inc);
  const zInc = zOrb * Math.cos(inc);

  const cosO = Math.cos(omega);
  const sinO = Math.sin(omega);
  const xM = xOrb * cosO - zInc * sinO;
  const zM = xOrb * sinO + zInc * cosO;

  const centralMass = planet.parentId === 'earth' ? 5.97237e24 : SOLAR_MASS_KG;
  const speedMs = visVivaSpeedMs(centralMass, rM, aM);

  return { xM, yM: yInc, zM, distM: rM, speedMs };
}

/**
 * Formats an astronomical distance honestly in km, million km, or AU.
 */
export function formatRealDistance(meters: number): string {
  const km = Math.abs(meters) / 1000;
  const au = Math.abs(meters) / SI_AU;
  if (au >= 0.15) return `${au.toFixed(2)} AU`;
  if (km >= 1_000_000) return `${(km / 1_000_000).toFixed(2)}M km`;
  if (km >= 1000) return `${Math.round(km).toLocaleString()} km`;
  return `${Math.round(km)} km`;
}

/**
 * Formats speed in m/s, km/s, or fraction of speed of light `c`.
 */
export function formatRealSpeed(speedMs: number): string {
  const beta = speedMs / SI_C;
  if (beta >= 0.01) return `${beta.toFixed(beta >= 0.9 ? 3 : 2)} c`;
  const kms = speedMs / 1000;
  if (kms >= 1) return `${kms.toFixed(kms >= 100 ? 0 : 1)} km/s`;
  return `${Math.round(speedMs)} m/s`;
}

/**
 * Formats travel time honestly from seconds into s / min / hr / yr.
 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds < 90) return `${seconds.toFixed(1)}s`;
  const min = seconds / 60;
  if (min < 90) return `${min.toFixed(1)}m`;
  const hr = min / 60;
  if (hr < 48) return `${hr.toFixed(1)}h`;
  return `${(hr / 24).toFixed(1)}d`;
}
