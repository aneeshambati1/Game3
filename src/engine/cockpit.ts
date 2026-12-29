import * as THREE from 'three';

/**
 * Procedural 3D Wide-Window Panoramic Spacecraft Cockpit Bridge.
 * Frustum-engineered for fov=56° (16:9 half-height=0.851, half-width=1.512 at z=-1.6)
 * with aspect-adaptive width scaling so both desktop and mobile sit cleanly inside
 * a sleek brushed-titanium panoramic canopy (~78% unobstructed viewport!).
 */
export function buildCockpitCanopy(): {
  group: THREE.Group;
  dopplerMat: THREE.ShaderMaterial;
  accentMats: THREE.MeshBasicMaterial[];
  setAspect: (aspect: number) => void;
  setPlanetTint: (color: THREE.Color) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const frameScaleGroup = new THREE.Group();
  group.add(frameScaleGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Brushed gunmetal-titanium canopy frame materials
  const frameMat = new THREE.MeshStandardMaterial({
    color: '#222b3c',
    metalness: 0.74,
    roughness: 0.32,
  });
  const darkHousingMat = new THREE.MeshStandardMaterial({
    color: '#111824',
    metalness: 0.56,
    roughness: 0.48,
  });
  const bevelMat = new THREE.MeshStandardMaterial({
    color: '#475975',
    metalness: 0.86,
    roughness: 0.22,
  });
  const glowCyan = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.48,
  });
  const glowAmber = new THREE.MeshBasicMaterial({
    color: '#f59e0b',
    transparent: true,
    opacity: 0.38,
  });
  const glowSoftWhite = new THREE.MeshBasicMaterial({
    color: '#d8ecff',
    transparent: true,
    opacity: 0.28,
  });
  disposables.push(
    frameMat,
    darkHousingMat,
    bevelMat,
    glowCyan,
    glowAmber,
    glowSoftWhite,
  );

  // Interior canopy bounce lights so brushed metal struts catch realistic highlights
  const keyLight = new THREE.DirectionalLight('#c4dcff', 1.45);
  keyLight.position.set(-0.8, 1.0, -0.6);
  const planetBounce = new THREE.PointLight('#60a5fa', 1.15, 7);
  planetBounce.position.set(0.0, 0.25, -2.0);
  const dashGlowL = new THREE.PointLight('#38bdf8', 0.8, 4);
  dashGlowL.position.set(-0.95, -0.58, -1.2);
  const dashGlowR = new THREE.PointLight('#f59e0b', 0.55, 4);
  dashGlowR.position.set(0.95, -0.58, -1.2);
  group.add(keyLight, planetBounce, dashGlowL, dashGlowR);

  // ── 1. Sculpted Angled Panoramic A-Pillars (left & right window edges) ──
  const mainPillarGeo = new THREE.BoxGeometry(0.068, 2.05, 0.14);
  const innerBevelGeo = new THREE.BoxGeometry(0.022, 1.98, 0.045);
  const rivetGeo = new THREE.BoxGeometry(0.026, 0.012, 0.016);
  disposables.push(mainPillarGeo, innerBevelGeo, rivetGeo);

  for (const side of [-1, 1] as const) {
    const pillarGroup = new THREE.Group();
    pillarGroup.position.set(side * 1.32, 0.02, -1.56);
    pillarGroup.rotation.z = side * 0.22;
    pillarGroup.rotation.y = side * -0.28;

    const main = new THREE.Mesh(mainPillarGeo, frameMat);
    const bevel = new THREE.Mesh(innerBevelGeo, bevelMat);
    bevel.position.set(-side * 0.036, 0, 0.048);

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 2.05, 0.09),
      darkHousingMat,
    );
    backing.position.set(side * 0.048, 0, -0.02);
    disposables.push(backing.geometry);

    // Whisper-subtle interior trim LED running up lower pillar
    const stripGeo = new THREE.BoxGeometry(0.005, 0.54, 0.01);
    disposables.push(stripGeo);
    const strip = new THREE.Mesh(stripGeo, side < 0 ? glowCyan : glowAmber);
    strip.position.set(-side * 0.036, -0.44, 0.072);

    // Micro machined seam ribs along pillar
    for (const ry of [-0.62, -0.22, 0.18, 0.56]) {
      const rib = new THREE.Mesh(rivetGeo, bevelMat);
      rib.position.set(-side * 0.01, ry, 0.072);
      pillarGroup.add(rib);
    }

    pillarGroup.add(main, bevel, backing, strip);
    frameScaleGroup.add(pillarGroup);
  }

  // ── 2. Swept Overhead Panoramic Canopy Bow (seamless mitered corners!) ──
  const topCenterGeo = new THREE.BoxGeometry(2.14, 0.056, 0.14);
  const topLipGeo = new THREE.BoxGeometry(2.08, 0.018, 0.05);
  const topSideGeo = new THREE.BoxGeometry(0.28, 0.056, 0.13);
  disposables.push(topCenterGeo, topLipGeo, topSideGeo);

  const topCenter = new THREE.Mesh(topCenterGeo, frameMat);
  topCenter.position.set(0, 0.848, -1.58);
  topCenter.rotation.x = 0.22;

  const topLip = new THREE.Mesh(topLipGeo, bevelMat);
  topLip.position.set(0, 0.816, -1.53);

  const topStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.005, 0.01),
    glowSoftWhite,
  );
  topStrip.position.set(0, 0.818, -1.515);
  disposables.push(topStrip.geometry);

  const topLeft = new THREE.Mesh(topSideGeo, frameMat);
  topLeft.position.set(-1.10, 0.798, -1.56);
  topLeft.rotation.z = 0.34;
  const topRight = new THREE.Mesh(topSideGeo, frameMat);
  topRight.position.set(1.10, 0.798, -1.56);
  topRight.rotation.z = -0.34;

  frameScaleGroup.add(topCenter, topLip, topStrip, topLeft, topRight);

  // ── 3. Sleek Sculpted Lower Glareshield Dashboard Deck ──
  // Low enough that planets fill the glass, high enough to ground the cockpit unmistakably!
  const deckGeo = new THREE.BoxGeometry(3.2, 0.16, 0.36);
  const centerHoodGeo = new THREE.BoxGeometry(1.42, 0.055, 0.22);
  const browLipGeo = new THREE.BoxGeometry(1.46, 0.018, 0.045);
  disposables.push(deckGeo, centerHoodGeo, browLipGeo);

  const mainDeck = new THREE.Mesh(deckGeo, darkHousingMat);
  mainDeck.position.set(0, -0.875, -1.50);
  mainDeck.rotation.x = 0.22;

  const centerHood = new THREE.Mesh(centerHoodGeo, frameMat);
  centerHood.position.set(0, -0.795, -1.50);
  centerHood.rotation.x = 0.18;

  const browLip = new THREE.Mesh(browLipGeo, bevelMat);
  browLip.position.set(0, -0.762, -1.42);

  // Subtle horizon line accent strips embedded into the glareshield brow
  const hBarL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.005, 0.01), glowCyan);
  hBarL.position.set(-0.46, -0.762, -1.395);
  const hBarC = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.004, 0.01), glowSoftWhite);
  hBarC.position.set(0, -0.762, -1.395);
  const hBarR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.005, 0.01), glowAmber);
  hBarR.position.set(0.46, -0.762, -1.395);
  disposables.push(hBarL.geometry, hBarC.geometry, hBarR.geometry);

  // Angled side coaming wings anchoring lower-left joystick & lower-right warp throttle
  const wingGeo = new THREE.BoxGeometry(0.76, 0.12, 0.26);
  const wingBevelGeo = new THREE.BoxGeometry(0.76, 0.018, 0.045);
  disposables.push(wingGeo, wingBevelGeo);
  for (const side of [-1, 1] as const) {
    const wing = new THREE.Mesh(wingGeo, frameMat);
    wing.position.set(side * 1.06, -0.74, -1.48);
    wing.rotation.z = side * -0.18;
    wing.rotation.y = side * -0.14;

    const wLip = new THREE.Mesh(wingBevelGeo, bevelMat);
    wLip.position.set(side * 1.05, -0.68, -1.39);
    wLip.rotation.z = side * -0.18;
    wLip.rotation.y = side * -0.14;

    frameScaleGroup.add(wing, wLip);
  }

  frameScaleGroup.add(mainDeck, centerHood, browLip, hBarL, hBarC, hBarR);

  // ── 4. Subtle Canopy Glass Edge Sheen + Relativistic Doppler Blueshift ──
  const dopplerGeo = new THREE.PlaneGeometry(4.4, 2.5);
  const dopplerMat = new THREE.ShaderMaterial({
    uniforms: {
      uBeta: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec2 vUv;
      uniform float uBeta;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p * vec2(0.88, 1.04));
        // Subtle cool glass edge reflection along outer window curve
        float glass = smoothstep(0.66, 1.15, r) * 0.11;
        // Dramatic relativistic Doppler blueshift ring as speed approaches c!
        float b = clamp(uBeta, 0.0, 1.0);
        float shift = smoothstep(0.28, 1.06, r) * pow(b, 1.15) * 0.52;
        vec3 col = mix(vec3(0.42, 0.68, 0.94), vec3(0.32, 0.78, 1.0), smoothstep(0.0, 0.55, b));
        col += vec3(0.45, 0.36, 0.98) * smoothstep(0.75, 1.0, b) * smoothstep(0.55, 1.1, r) * 0.38;
        float alpha = glass + shift;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(dopplerGeo, dopplerMat);

  const canopyGlass = new THREE.Mesh(dopplerGeo, dopplerMat);
  canopyGlass.position.set(0, 0, -1.9);
  canopyGlass.renderOrder = 20;
  group.add(canopyGlass);

  group.visible = false;

  return {
    group,
    dopplerMat,
    accentMats: [glowCyan, glowAmber],
    setAspect: (aspect: number) => {
      // Scale frame width proportionally so A-pillars hug viewport edges on phones & ultrawides
      const sx = THREE.MathUtils.clamp(aspect / (16 / 9), 0.38, 1.25);
      frameScaleGroup.scale.set(sx, 1, 1);
    },
    setPlanetTint: (color: THREE.Color) => {
      planetBounce.color.copy(color);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
