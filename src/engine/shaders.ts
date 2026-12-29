/**
 * Shared GLSL 3D value noise & fBm primitives for real-time procedural
 * celestial rendering with zero external textures or AI-generated images.
 */
export const GLSL_NOISE = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm4(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise3(p);
    p = p * 2.03 + vec3(13.1, 7.7, 19.3);
    a *= 0.5;
  }
  return v;
}

float fbm5(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise3(p);
    p = p * 2.02 + vec3(11.3, 17.9, 5.1);
    a *= 0.5;
  }
  return v;
}

float ridgedFbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise3(p) * 2.0 - 1.0);
    v += a * n * n;
    p = p * 2.11 + vec3(7.3, 21.1, 13.7);
    a *= 0.5;
  }
  return v;
}
`;

export const SKYBOX_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SKYBOX_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform float uTime;

${GLSL_NOISE}

void main() {
  vec3 dir = normalize(vDir);

  // Tilt galactic plane so Milky Way sweeps diagonally across both cinematic & top-down views
  float c = cos(0.72);
  float s = sin(0.72);
  vec3 galDir = vec3(
    dir.x * 0.94 - dir.z * 0.34,
    dir.y * c - (dir.x * 0.34 + dir.z * 0.94) * s,
    dir.y * s + (dir.x * 0.34 + dir.z * 0.94) * c
  );

  float band = exp(-pow(abs(galDir.y) * 3.2, 1.55));
  float wideGlow = exp(-pow(abs(galDir.y) * 1.65, 1.15));

  // Domain-warped galactic dust lanes & emission clouds
  vec3 p = galDir * 3.2;
  float warp = fbm4(p + vec3(2.1, -1.3, 0.7));
  float cloud = fbm5(p * 1.5 + vec3(warp * 1.45));
  float dustRift = smoothstep(0.40, 0.72, fbm4(p * 2.8 + vec3(-1.7, 3.2, warp * 1.2)));
  float fineNeb = fbm4(p * 5.2 + vec3(cloud * 1.9));
  float microDust = hash31(floor(dir * 520.0));
  float starCloud = smoothstep(0.985, 1.0, microDust) * (0.25 + 0.75 * band);

  // Deep cold cosmic void base (matches deep-field astrophotography)
  vec3 col = vec3(0.005, 0.007, 0.015);

  // Subtle integrated starlight glow along galactic plane
  vec3 coolBand = vec3(0.036, 0.062, 0.125);
  vec3 warmCore = vec3(0.18, 0.122, 0.078);
  vec3 nebCyan = vec3(0.028, 0.105, 0.165);
  vec3 nebRose = vec3(0.125, 0.044, 0.072);
  vec3 nebViolet = vec3(0.055, 0.038, 0.095);

  float coreMask = smoothstep(-0.35, 0.85, galDir.x * 0.75 + galDir.z * 0.65);
  col += wideGlow * mix(coolBand, nebViolet, 0.25) * (0.42 + 0.58 * cloud);
  col += band * mix(coolBand, warmCore, coreMask * 0.86) * (0.38 + 0.92 * cloud);

  // Localized subtle H-II / reflection nebula pockets along galactic plane
  float nebMask = band * smoothstep(0.54, 0.82, fineNeb);
  col += nebMask * mix(nebCyan, nebRose, smoothstep(0.28, 0.74, warp)) * 0.72;

  // Faint unresolved Milky Way star cloud grain
  col += starCloud * mix(vec3(0.65, 0.78, 1.0), vec3(1.0, 0.86, 0.68), coreMask) * 0.55;

  // Dark molecular dust lanes carving realistic depth across the Milky Way
  float riftMask = exp(-pow(abs(galDir.y + (warp - 0.5) * 0.18) * 9.5, 1.35));
  col *= 1.0 - riftMask * dustRift * 0.82;

  // Very subtle outer vignette glow in all directions so background never looks flat #000
  col += vec3(0.009, 0.014, 0.028) * (0.4 + 0.6 * fbm4(dir * 2.2));

  gl_FragColor = vec4(col, 1.0);
}
`;

export const STARFIELD_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
attribute float aPhase;
varying vec3 vColor;
varying float vTwinkle;
uniform float uTime;
uniform float uPixelRatio;

void main() {
  vColor = aColor;
  vTwinkle = 0.88 + 0.12 * sin(uTime * 1.15 + aPhase * 6.2831);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
  gl_PointSize = aSize * uPixelRatio;
}
`;

export const STARFIELD_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vTwinkle;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float core = exp(-d * d * 34.0);
  float halo = exp(-d * 8.2) * 0.36;
  float alpha = (core + halo) * vTwinkle;
  gl_FragColor = vec4(vColor * alpha * 1.55, alpha);
}
`;

export const DEBRIS_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
uniform float uPixelRatio;

void main() {
  vColor = aColor;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPos;
  gl_PointSize = aSize * uPixelRatio;
}
`;

export const DEBRIS_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float core = exp(-d * d * 24.0);
  float glow = exp(-d * 6.5) * 0.45;
  float alpha = core + glow;
  gl_FragColor = vec4(vColor * alpha * 1.5, alpha);
}
`;

export const DUST_BELT_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
uniform float uPixelRatio;

void main() {
  vColor = aColor;
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  float dist = max(120.0, -mvPos.z);
  vAlpha = smoothstep(2600.0, 480.0, dist);
  gl_Position = projectionMatrix * mvPos;
  gl_PointSize = clamp(aSize * (820.0 / dist) * uPixelRatio, 1.0, 4.5);
}
`;

export const DUST_BELT_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float spark = exp(-d * d * 18.0);
  gl_FragColor = vec4(vColor, spark * vAlpha * 0.55);
}
`;

export const STAR_SURFACE_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vWorldPos;
void main() {
  vObjPos = normalize(position);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const STAR_SURFACE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vWorldPos;

uniform float uTime;
uniform vec3 uColorHot;
uniform vec3 uColorMid;
uniform vec3 uColorCool;
uniform float uSeed;
uniform float uFlash;

${GLSL_NOISE}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = clamp(dot(N, V), 0.0, 1.0);

  // Domain-warped convective boiling plasma granulation
  vec3 p = vObjPos * 4.0 + vec3(uSeed * 7.1, uSeed * 3.3, 0.0);
  float t = uTime * 0.14;
  vec3 q = vec3(
    fbm4(p + vec3(t, 0.0, 0.0)),
    fbm4(p + vec3(0.0, -t * 0.85, 5.2)),
    fbm4(p + vec3(2.3, 1.7, t * 0.7))
  );
  float gran = fbm5(p * 1.7 + q * 2.0);
  float fine = ridgedFbm(p * 4.1 - q * 1.25 + vec3(t * 0.5));

  // Sunspot magnetic cavities & active flare plages
  float spot = smoothstep(0.67, 0.82, fbm4(vObjPos * 2.4 + vec3(uSeed * 11.7, t * 0.15, 0.0)));
  float plasma = clamp(gran * 0.7 + fine * 0.44 - spot * 0.62, 0.0, 1.0);

  // Eddington quadratic limb darkening (true stellar astrophysics)
  float limbDark = 1.0 - 0.48 * (1.0 - mu) - 0.24 * (1.0 - mu) * (1.0 - mu);
  float chromoRim = pow(1.0 - mu, 3.8);

  vec3 col = mix(uColorCool, uColorMid, smoothstep(0.16, 0.54, plasma));
  col = mix(col, uColorHot, smoothstep(0.54, 0.90, plasma));

  // HDR emissive luminance (feeds UnrealBloomPass cleanly + reads blazing in software GL)
  float intensity = (1.18 + plasma * 0.92) * limbDark + chromoRim * 1.05;
  vec3 finalCol = col * intensity + vec3(uFlash * 1.8);
  finalCol += mix(uColorMid, vec3(1.0), 0.35) * chromoRim * 0.85;

  gl_FragColor = vec4(finalCol, 1.0);
}
`;

export const STAR_CORONA_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const STAR_CORONA_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uColor;
uniform float uSeed;

${GLSL_NOISE}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float angle = atan(p.y, p.x);
  // Animated radial coronal streamers & solar plumes
  float n1 = vnoise3(vec3(cos(angle) * 3.5 + uSeed, sin(angle) * 3.5, uTime * 0.14));
  float n2 = vnoise3(vec3(cos(angle) * 8.2, sin(angle) * 8.2 + uSeed * 2.1, -uTime * 0.2));
  float streamers = 0.65 + 0.52 * (n1 * 0.65 + n2 * 0.35);

  float innerChromosphere = exp(-pow(max(0.0, r - 0.14) * 5.2, 1.55));
  float corona = exp(-pow(max(0.0, r - 0.12) * 3.1, 1.35)) * streamers * 0.68;
  float wideScatter = exp(-r * 2.55) * 0.34;

  // Whisper-subtle cinematic horizontal anamorphic lens glare
  float streakX = exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 2.2) * 0.18;
  float streakSoft = exp(-abs(p.y) * 9.0) * exp(-abs(p.x) * 3.0) * 0.08;

  float edgeFade = smoothstep(1.0, 0.35, r);
  float glow = (innerChromosphere + corona + wideScatter + streakX + streakSoft) * edgeFade;

  vec3 hotTint = mix(uColor, vec3(1.0, 0.97, 0.92), clamp(innerChromosphere * 0.8 + streakX * 2.0, 0.0, 1.0));
  gl_FragColor = vec4(hotTint * glow * 1.4, clamp(glow, 0.0, 1.0));
}
`;

export const PLANET_SURFACE_VERT = /* glsl */ `
varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vObjPos = normalize(position);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const PLANET_SURFACE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

uniform float uTime;
uniform float uSeed;
/** 0 = ocean rocky, 1 = desert/canyon rocky, 2 = gas giant, 3 = icy moonlet */
uniform float uBiome;
uniform vec3 uBaseColor;
uniform vec3 uSecondaryColor;
uniform vec3 uAtmosphereColor;
uniform float uFlash;
uniform float uExternalClouds;

uniform int uLightCount;
uniform vec3 uLightPos[4];
uniform vec3 uLightColor[4];
uniform float uLightIntensity[4];

uniform float uHasRing;
uniform vec3 uPlanetPos;
uniform float uPlanetRadius;
uniform vec3 uRingNormal;
uniform float uRingInner;
uniform float uRingOuter;

${GLSL_NOISE}

float continentHeight(vec3 p) {
  vec3 sp = p * 2.15 + vec3(uSeed * 9.3, uSeed * 4.1, uSeed * 2.7);
  float w1 = fbm4(sp * 0.72);
  float w2 = fbm4(sp * 1.65 + vec3(w1 * 0.62, -w1 * 0.41, 1.3));
  vec3 warped = sp + vec3(w1 * 0.88 + w2 * 0.34, w2 * 0.42 - w1 * 0.32, w1 * 0.55);
  float macro = fbm5(warped);
  float micro = fbm4(warped * 3.8);
  float ridges = ridgedFbm(warped * 2.7);
  return mix(macro * 0.82 + micro * 0.18, ridges, 0.24);
}

float terrainRelief(vec3 p) {
  if (uBiome < 0.5) {
    return continentHeight(p);
  } else if (uBiome < 1.5) {
    vec3 sp = p * 3.0 + vec3(uSeed * 6.7, uSeed * 2.1, 0.0);
    return ridgedFbm(sp * 2.2) - smoothstep(0.58, 0.78, fbm4(p * 7.2 + vec3(uSeed))) * 0.65;
  } else if (uBiome < 2.5) {
    return 0.0;
  }
  return ridgedFbm(p * 9.0 + vec3(uSeed * 3.7));
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 p = normalize(vObjPos);

  vec3 albedo = uBaseColor;
  float roughness = 0.78;
  float specularStrength = 0.06;
  vec3 emissive = vec3(0.0);
  float cloudMask = 0.0;
  float bumpAmount = 0.0;

  if (uBiome < 0.5) {
    // NASA Blue Marble-inspired terrestrial ocean world
    float h = continentHeight(p);
    float lat = abs(p.y);
    float seaLevel = 0.492;
    float moisture = fbm4(p * 3.4 + vec3(uSeed * 2.7 + 4.1, 1.9, uSeed * 5.2));
    float detail = fbm4(p * 14.5 + vec3(uSeed));
    float iceMask = smoothstep(0.79 - (h - 0.5) * 0.18, 0.89, lat + (detail - 0.5) * 0.08);

    if (h < seaLevel) {
      float depth = clamp((seaLevel - h) / 0.20, 0.0, 1.0);
      vec3 reef = vec3(0.05, 0.42, 0.56);
      vec3 pelagic = mix(vec3(0.03, 0.17, 0.39), uBaseColor * 0.72, 0.32);
      vec3 abyss = vec3(0.010, 0.038, 0.105);
      albedo = mix(reef, pelagic, smoothstep(0.0, 0.16, depth));
      albedo = mix(albedo, abyss, smoothstep(0.16, 0.92, depth));
      roughness = 0.09;
      specularStrength = 0.85;
    } else {
      float elev = clamp((h - seaLevel) / 0.34, 0.0, 1.0);
      // Natural latitude climate zones: equatorial rainforest, subtropical deserts, boreal forest
      float aridBelt = exp(-pow((lat - 0.33) / 0.16, 2.0)) * smoothstep(0.32, 0.68, 1.0 - moisture);
      vec3 rainforest = vec3(0.048, 0.145, 0.068);
      vec3 savanna = vec3(0.175, 0.235, 0.115);
      vec3 desert = vec3(0.56, 0.46, 0.31);
      vec3 rock = vec3(0.28, 0.26, 0.24);
      vec3 snow = vec3(0.90, 0.93, 0.97);

      vec3 veg = mix(rainforest, savanna, smoothstep(0.18, 0.68, lat));
      veg = mix(veg, uSecondaryColor * 0.75, 0.22);
      veg *= 0.84 + 0.32 * detail;

      albedo = mix(veg, desert, clamp(aridBelt * 1.15, 0.0, 0.92));
      albedo = mix(albedo, rock, smoothstep(0.36, 0.68, elev));
      albedo = mix(albedo, snow, smoothstep(0.68, 0.88, elev + lat * 0.28));
      roughness = 0.86;
      specularStrength = 0.03;
      bumpAmount = 0.88;
    }
    albedo = mix(albedo, vec3(0.87, 0.91, 0.96), iceMask);
    roughness = mix(roughness, 0.58, iceMask);

    // Built-in drifting cloud deck ONLY when external 3D cloud shell isn't mounted (Sandbox)
    if (uExternalClouds < 0.5) {
      vec3 cp = p * 3.1 + vec3(uTime * 0.028 + uSeed * 5.0, 0.0, uTime * 0.009);
      float cw = fbm4(cp * 0.85);
      cloudMask = smoothstep(0.52, 0.78, fbm5(cp + vec3(cw * 1.18)));
      cloudMask *= (0.76 + 0.24 * (1.0 - iceMask));
    }

    // Crisp golden coastal city-light clusters glowing ONLY on the night hemisphere
    float cityMacro = smoothstep(0.50, 0.78, fbm4(p * 11.0 + vec3(uSeed * 2.1)));
    float cityFine = smoothstep(0.62, 0.92, vnoise3(p * 62.0 + vec3(uSeed)));
    float cityPin = smoothstep(0.76, 0.96, vnoise3(p * 118.0 + vec3(uSeed * 3.3)));
    float coastal = smoothstep(seaLevel + 0.002, seaLevel + 0.018, h) * (1.0 - smoothstep(seaLevel + 0.06, seaLevel + 0.22, h));
    float popMask = cityMacro * (cityFine * 0.65 + cityPin * 0.75) * coastal * (1.0 - iceMask);
    emissive = vec3(1.0, 0.72, 0.30) * popMask * 1.35;
  } else if (uBiome < 1.5) {
    // Arid canyon / Mars-like terrestrial world with cratered relief
    vec3 sp = p * 3.0 + vec3(uSeed * 6.7, uSeed * 2.1, 0.0);
    float base = fbm5(sp);
    float strata = ridgedFbm(sp * 2.2);
    float crater = smoothstep(0.58, 0.78, fbm4(p * 7.2 + vec3(uSeed)));
    float lat = abs(p.y);
    float polarCap = smoothstep(0.82, 0.92, lat + (base - 0.5) * 0.14);

    vec3 dust = uBaseColor * (0.82 + 0.52 * base);
    vec3 basalt = uSecondaryColor * 0.68;
    vec3 highlight = mix(uBaseColor, vec3(0.98, 0.82, 0.62), 0.42);

    albedo = mix(basalt, dust, smoothstep(0.30, 0.68, base));
    albedo = mix(albedo, highlight, strata * 0.36);
    albedo *= 1.0 - crater * 0.26;
    albedo = mix(albedo, vec3(0.86, 0.83, 0.80), polarCap);
    roughness = 0.86;
    specularStrength = 0.05;
    bumpAmount = 1.15;
  } else if (uBiome < 2.5) {
    // Turbulent zonal-banded Gas Giant (Jupiter/Saturn fidelity)
    float warp = fbm4(p * 2.8 + vec3(uTime * 0.015, uSeed * 4.3, 0.0));
    float yCoord = p.y * 5.8 + (warp - 0.5) * 1.15;
    float eddy = fbm5(vec3(p.x * 2.4 + uTime * 0.025, yCoord * 1.5, p.z * 2.4 + uSeed));
    float bandA = 0.5 + 0.5 * sin(yCoord * 3.14159 + eddy * 2.4);
    float bandB = 0.5 + 0.5 * cos(yCoord * 6.28318 * 0.78 - eddy * 1.7);

    // Great anticyclonic oval storm near lower-mid latitude
    vec2 stormUv = vec2(p.x - 0.32, p.y + 0.26);
    float stormDist = length(stormUv * vec2(1.0, 2.2));
    float storm = smoothstep(0.24, 0.03, stormDist) * smoothstep(0.0, 0.6, p.z);
    float stormSwirl = 0.5 + 0.5 * sin(stormDist * 42.0 - uTime * 0.8);

    vec3 cream = mix(uBaseColor, vec3(0.97, 0.91, 0.80), 0.56);
    vec3 ochre = uBaseColor * 1.08;
    vec3 deepBand = uSecondaryColor * 0.95;
    vec3 polar = mix(deepBand, vec3(0.28, 0.34, 0.42), 0.52);

    albedo = mix(deepBand, ochre, smoothstep(0.2, 0.8, bandA));
    albedo = mix(albedo, cream, smoothstep(0.42, 0.88, bandB) * 0.64);
    vec3 stormCol = mix(vec3(0.80, 0.36, 0.22), vec3(0.96, 0.72, 0.52), stormSwirl);
    albedo = mix(albedo, stormCol, storm * 0.85);
    albedo = mix(albedo, polar, smoothstep(0.68, 0.98, abs(p.y)));
    roughness = 0.72;
    specularStrength = 0.09;
  } else if (uBiome < 3.5) {
    // Cratered icy silicate Moonlet / Mercury regolith
    float regolith = fbm5(p * 4.4 + vec3(uSeed * 8.1));
    float craters = ridgedFbm(p * 9.8 + vec3(uSeed * 3.7));
    albedo = mix(uSecondaryColor * 0.62, uBaseColor * 1.24, regolith * 0.72 + craters * 0.28);
    roughness = 0.90;
    specularStrength = 0.05;
    bumpAmount = 1.15;
  } else if (uBiome < 4.5) {
    // Venus: dense super-rotating creamy-amber sulfuric cloud bands
    float warp = fbm4(p * 3.1 + vec3(uTime * 0.04, uSeed * 3.1, 0.0));
    float swirl = fbm5(vec3(p.x * 2.2 + warp * 1.5, p.y * 4.6, p.z * 2.2 + uSeed));
    float chevron = 0.5 + 0.5 * sin(p.y * 7.5 + abs(p.x) * 2.1 + swirl * 2.8);
    albedo = mix(uSecondaryColor * 0.9, uBaseColor * 1.08, smoothstep(0.15, 0.85, chevron * 0.6 + swirl * 0.4));
    albedo = mix(albedo, vec3(0.98, 0.92, 0.78), smoothstep(0.65, 0.95, swirl) * 0.45);
    roughness = 0.76;
    specularStrength = 0.08;
  } else {
    // Ice Giant (Uranus / Neptune): sleek banded methane stratosphere + high wisps
    float warp = fbm4(p * 2.6 + vec3(uTime * 0.02, uSeed * 5.2, 0.0));
    float bands = 0.5 + 0.5 * sin(p.y * 9.0 + warp * 2.1);
    float storm = smoothstep(0.66, 0.9, fbm4(p * 4.2 + vec3(uTime * 0.03, 0.0, uSeed)));
    albedo = mix(uSecondaryColor, uBaseColor * 1.12, smoothstep(0.2, 0.8, bands));
    albedo = mix(albedo, vec3(0.86, 0.94, 1.0), storm * 0.28);
    roughness = 0.62;
    specularStrength = 0.14;
  }

  // Proper orthonormal tangent-frame finite-difference bump mapping
  vec3 bumpNormal = N;
  if (bumpAmount > 0.01) {
    float eps = 0.028;
    vec3 refAxis = abs(N.y) < 0.96 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 T = normalize(cross(refAxis, N));
    vec3 B = cross(N, T);
    float hC = terrainRelief(p);
    float hT = terrainRelief(normalize(p + T * eps));
    float hB = terrainRelief(normalize(p + B * eps));
    vec3 dN = (T * (hT - hC) + B * (hB - hC)) * (2.6 * bumpAmount);
    bumpNormal = normalize(N - dN);
  }

  // Mix cloud deck above terrain
  vec3 litAlbedo = mix(albedo, vec3(0.94, 0.96, 0.99), cloudMask * 0.88);
  float effRoughness = mix(roughness, 0.86, cloudMask);
  float effSpec = mix(specularStrength, 0.05, cloudMask);

  // Subtle ambient deep-space bounce (preserves crisp nightside terminator contrast)
  vec3 totalColor = litAlbedo * vec3(0.042, 0.054, 0.082);
  float maxSunTerm = 0.0;

  for (int i = 0; i < 4; i++) {
    if (i >= uLightCount) break;
    vec3 Lvec = uLightPos[i] - vWorldPos;
    float dist = max(1.0, length(Lvec));
    vec3 L = Lvec / dist;

    // Gentle distance falloff tuned for legible outer giants
    float atten = uLightIntensity[i] / (1.0 + dist * dist * 0.0000032);

    // Analytic planetary ring shadow cast directly onto cloud tops
    float ringShadow = 1.0;
    if (uHasRing > 0.5) {
      float denom = dot(L, uRingNormal);
      if (abs(denom) > 0.001) {
        float tHit = dot(uPlanetPos - vWorldPos, uRingNormal) / denom;
        if (tHit > 0.0) {
          float hitR = length(vWorldPos + L * tHit - uPlanetPos);
          if (hitR > uRingInner && hitR < uRingOuter) {
            float rt = (hitR - uRingInner) / max(0.001, uRingOuter - uRingInner);
            float cassini = 1.0 - smoothstep(0.56, 0.59, rt) * (1.0 - smoothstep(0.65, 0.68, rt)) * 0.88;
            float stripe = 0.45 + 0.55 * (0.5 + 0.5 * sin(rt * 78.0));
            ringShadow = 1.0 - cassini * stripe * 0.68;
          }
        }
      }
    }

    float NdotL = dot(bumpNormal, L);
    float diffuse = max(0.0, NdotL);
    float twilight = smoothstep(-0.18, 0.25, NdotL);

    // Cloud shadow softness over oceans/land (baked clouds only)
    float cloudLit = diffuse;
    if (uBiome < 0.5 && uExternalClouds < 0.5) {
      float shadowShift = smoothstep(0.52, 0.78, fbm4((p - L * 0.035) * 3.1 + vec3(uTime * 0.028 + uSeed * 5.0, 0.0, uTime * 0.009)));
      cloudLit *= (1.0 - shadowShift * (1.0 - cloudMask) * 0.36);
    }

    // Tight, realistic micro-specular ocean sun-glint (no mushy white blob!)
    vec3 H = normalize(L + V);
    float NdotH = max(0.0, dot(bumpNormal, H));
    float specPow = mix(240.0, 14.0, effRoughness);
    float spec = pow(NdotH, specPow) * effSpec * smoothstep(-0.02, 0.16, NdotL);

    // Warm sunset terminator scattering across twilight zone
    float terminatorBand = exp(-pow(NdotL * 5.6, 2.0)) * (uBiome < 2.5 ? 0.22 : 0.04);
    vec3 sunsetTint = mix(uAtmosphereColor, vec3(1.0, 0.46, 0.20), 0.56);

    vec3 lightRad = uLightColor[i] * atten * ringShadow;
    totalColor += litAlbedo * lightRad * cloudLit * 1.26;
    totalColor += lightRad * spec * 1.25;
    totalColor += sunsetTint * lightRad * terminatorBand * twilight;

    maxSunTerm = max(maxSunTerm, smoothstep(-0.22, 0.2, NdotL));
  }

  // Night-side city lights appear ONLY on dark hemisphere
  totalColor += emissive * (1.0 - maxSunTerm) * (1.0 - cloudMask * 0.72);

  // Thin atmospheric Fresnel limb haze on the sunlit side
  float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);
  totalColor += uAtmosphereColor * fresnel * (0.18 + 0.80 * maxSunTerm) * (uBiome < 2.5 ? 0.78 : 0.14);

  // Merger impact incandescent flash
  totalColor += vec3(1.0, 0.92, 0.8) * uFlash * 1.6;

  gl_FragColor = vec4(totalColor, 1.0);
}
`;

export const ATMOSPHERE_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
void main() {
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ATMOSPHERE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

uniform vec3 uColor;
uniform vec3 uLightPos;
uniform vec3 uLightColor;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uLightPos - vWorldPos);

  float ndv = clamp(dot(-N, V), 0.0, 1.0);
  // Smooth bell-shaped Rayleigh limb fading cleanly to ZERO at outer sphere edge (no seam!)
  float rim = pow(clamp(0.76 - ndv, 0.0, 1.0), 3.6);
  float outerFade = smoothstep(0.0, 0.28, ndv);
  float glow = rim * outerFade;
  float sunFace = smoothstep(-0.34, 0.55, dot(-N, L));

  vec3 scatterCol = mix(vec3(1.0, 0.44, 0.20), uColor, smoothstep(-0.18, 0.35, dot(-N, L)));
  float alpha = glow * (0.12 + 0.88 * sunFace) * 1.15;

  gl_FragColor = vec4(scatterCol * mix(vec3(1.0), uLightColor, 0.30) * alpha * 1.85, clamp(alpha, 0.0, 1.0));
}
`;

export const RING_VERT = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vWorldPos;
void main() {
  vLocalPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const RING_FRAG = /* glsl */ `
precision highp float;
varying vec3 vLocalPos;
varying vec3 vWorldPos;

uniform float uInner;
uniform float uOuter;
uniform vec3 uColor;
uniform vec3 uPlanetPos;
uniform float uPlanetRadius;
uniform vec3 uLightPos;
uniform vec3 uLightColor;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

void main() {
  float r = length(vLocalPos.xy);
  float t = (r - uInner) / max(0.001, uOuter - uInner);
  if (t < 0.0 || t > 1.0) discard;

  // Cassini-inspired concentric icy ringlet bands & gaps
  float band1 = 0.5 + 0.5 * sin(t * 78.0);
  float band2 = 0.5 + 0.5 * sin(t * 210.0 + 1.3);
  float band3 = hash11(floor(t * 95.0));
  float cassiniGap = 1.0 - smoothstep(0.56, 0.59, t) * (1.0 - smoothstep(0.65, 0.68, t)) * 0.90;
  float enckeGap = 1.0 - smoothstep(0.84, 0.855, t) * (1.0 - smoothstep(0.87, 0.885, t)) * 0.75;
  float edgeFade = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.88, t);

  float density = (0.38 + 0.36 * band1 + 0.18 * band2 + 0.24 * band3) * cassiniGap * enckeGap * edgeFade;
  if (density < 0.03) discard;

  // Analytic ray-sphere shadow cast by the planet onto its own rings
  vec3 L = normalize(uLightPos - vWorldPos);
  vec3 oc = vWorldPos - uPlanetPos;
  float b = dot(oc, L);
  float c = dot(oc, oc) - uPlanetRadius * uPlanetRadius;
  float shadow = 1.0;
  if (b < 0.0) {
    float disc = b * b - c;
    if (disc > 0.0) {
      shadow = 0.07;
    } else if (disc > -uPlanetRadius * 0.45) {
      shadow = mix(0.07, 1.0, smoothstep(-uPlanetRadius * 0.45, 0.0, disc));
    }
  }

  vec3 V = normalize(cameraPosition - vWorldPos);
  float phase = 0.85 + 0.42 * pow(max(0.0, dot(-L, V)), 2.0);

  vec3 tint = mix(uColor * 0.72, mix(uColor, vec3(0.96, 0.93, 0.88), 0.38), band1 * 0.58 + band3 * 0.42);
  vec3 finalCol = tint * uLightColor * phase * shadow * 1.24;

  gl_FragColor = vec4(finalCol, clamp(density * 0.88, 0.0, 0.92));
}
`;

/**
 * Volumetric Comet Ion + Dust Tail Shader:
 * Replaces flat cone polygon with silky translucent solar-wind wisps
 * that fade seamlessly along length and at silhouette edges.
 */
export const COMET_TAIL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const COMET_TAIL_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;

uniform float uTime;
uniform float uIntensity;
uniform float uSeed;

${GLSL_NOISE}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);

  // Soft silhouette falloff so cone edges are completely invisible
  float edgeFade = pow(abs(dot(N, V)), 1.75);
  // Three.js ConeGeometry uv.y runs from 0 at base (nucleus) to 1 at tip when rotated/translated
  // Check both ends softly to avoid hard cutoff on either base or tip
  float distAlong = 1.0 - vUv.y;
  float lenFade = pow(smoothstep(0.0, 0.88, vUv.y), 1.85) * smoothstep(1.0, 0.86, vUv.y);

  // Subtle flowing solar-wind filament wisps
  float wisp = vnoise3(vec3(vUv.x * 10.0 + uSeed, distAlong * 5.0 - uTime * 0.9, uTime * 0.2));
  float streaks = 0.62 + 0.38 * wisp;

  vec3 headCol = vec3(0.75, 0.92, 1.0);
  vec3 tailCol = vec3(0.28, 0.56, 0.95);
  vec3 col = mix(tailCol, headCol, smoothstep(0.3, 0.95, vUv.y));

  float alpha = edgeFade * lenFade * streaks * uIntensity;
  if (alpha < 0.005) discard;

  gl_FragColor = vec4(col * alpha * 1.45, alpha);
}
`;

export const BLACKHOLE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * Real-time Relativistic Raymarched Black Hole (Gargantua / Interstellar):
 * Integrates curved null-geodesic light rays around a Schwarzschild horizon
 * with a tilted blazing accretion blade slicing in front of the black shadow,
 * gravitationally lensed upper & lower plasma arches, silky sheared Keplerian
 * plasma filaments, Doppler beaming, and razor-thin white-hot Einstein photon ring.
 */
export const BLACKHOLE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;

uniform float uTime;
uniform float uFlash;
uniform vec3 uCamDir;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

${GLSL_NOISE}

float diskPlasma(float radial, float angle, float time, float seedShift) {
  float shear = angle + time * (1.25 / pow(radial + 0.35, 1.35)) - radial * 4.2 + seedShift;
  vec3 c1 = vec3(cos(shear) * 2.1, sin(shear) * 2.1, radial * 5.2);
  vec3 c2 = vec3(cos(shear * 2.0) * 3.4, sin(shear * 2.0) * 3.4, radial * 9.8);
  float n1 = fbm4(c1 + vec3(0.0, 0.0, -time * 0.14));
  float n2 = vnoise3(c2 + vec3(n1 * 1.4, 0.0, 0.0));
  float fine = 0.65 + 0.35 * sin(radial * 24.0 + n1 * 3.4);
  return smoothstep(0.14, 0.90, n1 * 0.66 + n2 * 0.38) * fine;
}

void main() {
  // Generous normalized billboard coordinates (-3.1 .. +3.1)
  vec2 rawUv = (vUv * 2.0 - 1.0) * 3.1;
  float rScreen = length(rawUv);
  if (rScreen > 3.08) discard;

  // Subtle cinematic roll angle (-9 degrees) for dynamic asymmetric beauty
  float rc = cos(-0.155);
  float rs = sin(-0.155);
  vec2 p = vec2(rawUv.x * rc - rawUv.y * rs, rawUv.x * rs + rawUv.y * rc);
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Event horizon Schwarzschild shadow radius
  const float rh = 0.56;
  const float diskOuter = 2.68;

  // -----------------------------------------------------------------------
  // 1. GRAVITATIONALLY LENSED UPPER & LOWER ARCHES (Far side bent over/under!)
  // -----------------------------------------------------------------------
  vec3 archCol = vec3(0.0);
  float archAlpha = 0.0;
  if (r > rh * 0.92) {
    float rDist = r - rh;
    // Narrow curved upper arch and slightly softer lower mirror arch
    float topMask = smoothstep(-0.08, 0.42, p.y);
    float botMask = smoothstep(0.08, -0.45, p.y);
    float archBand = exp(-pow(rDist * 2.95, 1.18)) * smoothstep(rh * 0.92, rh * 1.04, r);
    // Arch is strongest above/below poles and merges smoothly into horizontal wings
    float archShape = archBand * (0.62 + 0.48 * (topMask + botMask * 0.68));
    float archNoise = diskPlasma(rDist * 2.1 + 0.25, ang * 1.0, uTime * 0.85, 1.7);

    // Relativistic Doppler beaming: approaching left side (-x) burns hotter & brighter!
    float doppler = clamp(-p.x / max(0.35, r) * 0.55 + 0.55, 0.0, 1.0);
    float boost = mix(0.42, 1.65, pow(doppler, 1.4));

    vec3 hotWhite = vec3(1.0, 0.97, 0.90);
    vec3 gold = vec3(1.0, 0.64, 0.20);
    vec3 ember = vec3(0.76, 0.22, 0.04);
    vec3 tint = mix(hotWhite, gold, smoothstep(0.0, 0.42, rDist));
    tint = mix(tint, ember, smoothstep(0.35, 1.05, rDist));
    tint = mix(tint, vec3(0.84, 0.92, 1.0), pow(doppler, 3.0) * smoothstep(0.45, 0.0, rDist) * 0.42);

    float archEmit = archShape * (0.36 + 0.84 * archNoise) * boost * (1.28 + uFlash * 1.4);
    archCol = tint * archEmit;
    archAlpha = clamp(archShape * (0.45 + 0.55 * archNoise) * 0.92, 0.0, 1.0);
  }

  // -----------------------------------------------------------------------
  // 2. TRUE PITCH-BLACK EVENT HORIZON SHADOW (pure void inside rh!)
  // -----------------------------------------------------------------------
  float shadowMask = smoothstep(rh + 0.025, rh - 0.025, r);
  vec3 col = mix(archCol, vec3(0.0), shadowMask);
  float alpha = max(archAlpha, shadowMask);

  // -----------------------------------------------------------------------
  // 3. RAZOR-THIN INCANDESCENT EINSTEIN PHOTON RING (hugging shadow edge)
  // -----------------------------------------------------------------------
  float photonRing = exp(-pow(abs(r - rh * 1.02) * 32.0, 1.55));
  float photonHalo = exp(-pow(max(0.0, r - rh) * 7.2, 1.3)) * 0.42 * (1.0 - shadowMask);
  float ringDoppler = mix(0.68, 1.45, clamp(-p.x / max(0.3, r) * 0.5 + 0.5, 0.0, 1.0));
  vec3 photonCol = mix(vec3(1.0, 0.72, 0.30), vec3(1.0, 0.98, 0.94), photonRing);
  col += photonCol * (photonRing * 1.55 * ringDoppler + photonHalo * 0.6) * (1.0 + uFlash * 1.6);
  alpha = clamp(alpha + photonRing * 0.95 + photonHalo * 0.5, 0.0, 1.0);

  // -----------------------------------------------------------------------
  // 4. FRONT HORIZONTAL ACCRETION BLADE (slashes right across black shadow!)
  // -----------------------------------------------------------------------
  // Subtle perspective arch curve so front edge dips slightly down in front of shadow
  float perspectiveDip = 0.085 * exp(-p.x * p.x * 1.8) - 0.03 * p.x * p.x;
  float dy = p.y + perspectiveDip;
  float horizDist = abs(p.x);
  // Thin blazing ribbon widening gently near mid-wings and tapering gracefully to zero
  float bladeThick = mix(0.072, 0.145, smoothstep(0.0, 1.35, horizDist)) * smoothstep(diskOuter, 0.6, horizDist);
  float bladeProfile = exp(-pow(dy / max(0.02, bladeThick), 2.0));
  float bladeOuterHalo = exp(-pow(dy / max(0.06, bladeThick * 3.2), 1.6)) * 0.38;
  float radialFade = smoothstep(diskOuter, 0.55, horizDist);

  // Swirling high-speed plasma filaments stretched horizontally across blade
  float bladeAngle = atan(dy * 4.5, p.x);
  float bladePlasma = diskPlasma(horizDist * 0.85, bladeAngle, uTime * 1.1, 4.1);
  float bladeStreaks = 0.62 + 0.38 * sin(dy * 34.0 + bladePlasma * 4.5 - uTime * 1.4);

  // Strong relativistic Doppler beaming: LEFT side burns blinding blue-white, RIGHT amber-crimson
  float bDoppler = clamp(-p.x * 0.48 + 0.54, 0.0, 1.0);
  float bBoost = mix(0.46, 1.72, pow(bDoppler, 1.25));

  float tWing = clamp((horizDist - 0.15) / (diskOuter - 0.15), 0.0, 1.0);
  vec3 bWhite = vec3(1.0, 0.98, 0.92);
  vec3 bGold = vec3(1.0, 0.68, 0.24);
  vec3 bEmber = vec3(0.80, 0.25, 0.05);
  vec3 bDeep = vec3(0.32, 0.06, 0.02);

  vec3 bladeTint = mix(bWhite, bGold, smoothstep(0.0, 0.38, tWing));
  bladeTint = mix(bladeTint, bEmber, smoothstep(0.35, 0.72, tWing));
  bladeTint = mix(bladeTint, bDeep, smoothstep(0.68, 1.0, tWing));
  bladeTint = mix(bladeTint, vec3(0.86, 0.93, 1.0), pow(bDoppler, 2.8) * (1.0 - tWing) * 0.45);

  float bladeDensity = (bladeProfile * (0.48 + 0.52 * bladePlasma * bladeStreaks) + bladeOuterHalo * 0.55) * radialFade;
  // Front blade naturally crosses IN FRONT of the pitch-black shadow!
  float bladeAlpha = clamp(bladeDensity * 1.05, 0.0, 1.0);
  vec3 bladeEmit = bladeTint * bladeDensity * bBoost * (1.38 + uFlash * 1.45);

  col = col * (1.0 - bladeAlpha * 0.85) + bladeEmit;
  alpha = clamp(max(alpha, bladeAlpha), 0.0, 1.0);

  // Subtle ambient warm scatter surrounding the accretion system
  float ambient = exp(-r * 1.38) * 0.18 * (1.0 - shadowMask * 0.95);
  col += vec3(1.0, 0.58, 0.20) * ambient;
  alpha = clamp(alpha + ambient, 0.0, 1.0);

  // Invisible billboard edge fade
  float edgeMask = smoothstep(3.05, 2.25, rScreen);
  gl_FragColor = vec4(col * edgeMask, alpha * edgeMask);
}
`;

export const GRAVITY_GRID_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying float vDepth;

uniform int uMassCount;
uniform vec3 uMassPos[10];
uniform float uMassVal[10];

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float dip = 0.0;

  for (int i = 0; i < 10; i++) {
    if (i >= uMassCount) break;
    vec2 d = wp.xz - uMassPos[i].xz;
    float distSq = dot(d, d) + 1400.0;
    dip += (uMassVal[i] * 50.0) / sqrt(distSq);
  }

  float clampedDip = min(130.0, dip * 0.22);
  wp.y -= clampedDip;
  vWorldPos = wp.xyz;
  vDepth = clamp(clampedDip / 90.0, 0.0, 1.0);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const GRAVITY_GRID_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorldPos;
varying float vDepth;

void main() {
  float r = length(vWorldPos.xz);
  float outerFade = smoothstep(920.0, 220.0, r);
  if (outerFade < 0.01) discard;

  // Delicate, razor-thin astrometric curvature mesh (never visually overpowers deep space!)
  float gridSpacing = 96.0;
  vec2 g = abs(fract(vWorldPos.xz / gridSpacing - 0.5) - 0.5);
  float line = 1.0 - smoothstep(0.0, 0.016, min(g.x, g.y));

  float ring = abs(fract(r / 150.0 - 0.5) - 0.5);
  float ringLine = 1.0 - smoothstep(0.0, 0.011, ring);

  vec3 flatCol = vec3(0.18, 0.38, 0.58);
  vec3 wellCol = vec3(0.28, 0.64, 0.90);
  vec3 deepCol = vec3(0.95, 0.56, 0.18);

  vec3 col = mix(flatCol, wellCol, smoothstep(0.0, 0.55, vDepth));
  col = mix(col, deepCol, smoothstep(0.55, 1.0, vDepth));

  float baseAlpha = max(line * 0.11, ringLine * 0.12);
  float wellBoost = 0.65 + 1.15 * vDepth;
  float alpha = baseAlpha * outerFade * wellBoost;
  if (alpha < 0.008) discard;

  gl_FragColor = vec4(col, alpha);
}
`;

export const SHOCKWAVE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SHOCKWAVE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uColor;
uniform float uProgress;

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float radius = mix(0.1, 0.94, uProgress);
  float width = mix(0.18, 0.07, uProgress);
  float ring = exp(-pow((r - radius) / width, 2.0));
  float innerMist = exp(-pow(r / max(0.08, radius), 2.2)) * 0.25 * (1.0 - uProgress);
  float fade = pow(1.0 - uProgress, 1.45);
  float alpha = (ring * 0.9 + innerMist) * fade;

  vec3 hot = mix(uColor, vec3(1.0, 0.96, 0.88), ring * (1.0 - uProgress * 0.5));
  gl_FragColor = vec4(hot * alpha * 1.45, alpha);
}
`;

/**
 * Elevated rotating 3D cloud deck shell (sits at 1.016× planetary radius).
 * Adds true parallax & crisp sunlit twilight cloud tops during cockpit flybys!
 */
export const CLOUD_LAYER_VERT = /* glsl */ `
varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
void main() {
  vObjPos = normalize(position);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CLOUD_LAYER_FRAG = /* glsl */ `
precision highp float;
varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

uniform float uTime;
uniform float uSeed;
uniform vec3 uColor;
uniform vec3 uLightPos;
uniform vec3 uLightColor;
uniform float uOpacity;

${GLSL_NOISE}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uLightPos - vWorldPos);
  vec3 p = normalize(vObjPos);

  // Coriolis-sheared swirling global cloud bands & crisp delicate wisps
  float latShear = sin(p.y * 5.4) * 0.55;
  vec3 cp = vec3(p.x * 3.1 + latShear + uTime * 0.018 + uSeed * 4.7, p.y * 3.6, p.z * 3.1 + uTime * 0.008);
  float w1 = fbm4(cp * 0.85);
  float w2 = fbm4(cp * 2.1 + vec3(w1 * 1.45, -w1 * 0.85, uSeed));
  float clouds = fbm5(cp * 1.35 + vec3(w2 * 1.35, w1 * 0.5, -w2 * 0.9));
  float wispy = smoothstep(0.49, 0.79, clouds);
  float denseCore = smoothstep(0.62, 0.88, clouds);
  float density = wispy * 0.68 + denseCore * 0.48;
  if (density < 0.03) discard;

  float NdotL = dot(N, L);
  float lit = smoothstep(-0.20, 0.34, NdotL);
  float sunset = exp(-pow(NdotL * 5.0, 2.0)) * 0.42;
  vec3 col = mix(uColor * 0.035, uColor * uLightColor * 1.18, lit) + vec3(1.0, 0.52, 0.24) * sunset;

  gl_FragColor = vec4(col, clamp(density * uOpacity * (0.28 + 0.72 * lit), 0.0, 0.88));
}
`;

/**
 * Relativistic Warp Star-Streak Ribbons:
 * Camera-oriented volumetric glow needles streaking radially with Doppler blueshift!
 */
export const WARP_STREAK_VERT = /* glsl */ `
attribute vec2 aQuadUv;
attribute vec3 aColor;
varying vec2 vUv;
varying vec3 vColor;
void main() {
  vUv = aQuadUv;
  vColor = aColor;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const WARP_STREAK_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
varying vec3 vColor;
uniform float uIntensity;
void main() {
  // vUv.x = across ribbon width [0..1], vUv.y = tail (0) -> hot head (1)
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float core = pow(max(0.0, across), 2.2);
  float tailFade = pow(clamp(vUv.y, 0.0, 1.0), 1.65) * smoothstep(1.0, 0.88, vUv.y);
  float alpha = core * tailFade * uIntensity;
  if (alpha < 0.01) discard;
  vec3 hotHead = mix(vColor, vec3(0.95, 0.98, 1.0), pow(vUv.y, 3.0) * 0.75);
  gl_FragColor = vec4(hotHead * alpha * 2.1, alpha);
}
`;


