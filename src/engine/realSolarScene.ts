import * as THREE from 'three';
import {
  REAL_SOLAR_SYSTEM,
  SI_AU,
  SI_C,
  displayOrbitRadiusFromAU,
  keplerPosition3D,
  type RealPlanetData,
} from '../sim/realSolarSystem';
import { buildCockpitCanopy } from './cockpit';
import {
  ATMOSPHERE_FRAG,
  ATMOSPHERE_VERT,
  CLOUD_LAYER_FRAG,
  CLOUD_LAYER_VERT,
  PLANET_SURFACE_FRAG,
  PLANET_SURFACE_VERT,
  RING_FRAG,
  RING_VERT,
  STAR_CORONA_FRAG,
  STAR_CORONA_VERT,
  STAR_SURFACE_FRAG,
  STAR_SURFACE_VERT,
  WARP_STREAK_FRAG,
  WARP_STREAK_VERT,
} from './shaders';
import type { CockpitTelemetry } from '../components/CockpitHud';

interface SolarBodyNode {
  data: RealPlanetData;
  root: THREE.Group;
  tiltGroup: THREE.Group;
  spinMesh: THREE.Mesh;
  coreMat: THREE.ShaderMaterial;
  cloudMesh?: THREE.Mesh;
  cloudMat?: THREE.ShaderMaterial;
  atmoMesh?: THREE.Mesh;
  atmoMat?: THREE.ShaderMaterial;
  ringMesh?: THREE.Mesh;
  ringMat?: THREE.ShaderMaterial;
  coronaMesh?: THREE.Mesh;
  coronaMat?: THREE.ShaderMaterial;
  orbitLine?: THREE.Line;
  theta: number;
  displayRadius: number;
  orbitDisplayR: number;
  realPosM: THREE.Vector3;
  worldPos: THREE.Vector3;
  realSpeedMs: number;
  parent?: SolarBodyNode;
}

const WARP_COUNT = 160;
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _tintCol = new THREE.Color();
const _lookMat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Display radius scaling keeping Earth dramatic & clearly inspectable up close
 * while maintaining convincing relative hierarchy (Sun > Jupiter > Saturn > Earth > Moon).
 */
function displayPlanetRadius(data: RealPlanetData): number {
  if (data.id === 'sun') return 36;
  if (data.id === 'jupiter') return 18;
  if (data.id === 'saturn') return 15;
  if (data.id === 'uranus') return 9.5;
  if (data.id === 'neptune') return 9.2;
  if (data.id === 'earth') return 6.4;
  if (data.id === 'venus') return 6.1;
  if (data.id === 'mars') return 4.2;
  if (data.id === 'mercury') return 3.3;
  if (data.id === 'moon') return 1.85;
  return 4;
}

/**
 * Nonlinear throttle 0..1 -> realistic spacecraft speed in m/s (0 -> 0.99 c).
 */
export function throttleToSpeedMs(throttle: number): number {
  const t = Math.max(0, Math.min(1, throttle));
  if (t < 0.005) return 0;
  // Smooth exponential ramp: 0.08 ≈ 10k km/h, 0.42 ≈ 0.05c, 0.78 ≈ 0.5c, 1.0 = 0.99c
  return Math.pow(t, 3.1) * (0.99 * SI_C);
}

export class RealSolarSystemController {
  readonly group = new THREE.Group();
  readonly cockpit: ReturnType<typeof buildCockpitCanopy>;
  readonly nodes: SolarBodyNode[] = [];
  readonly nodeById = new Map<string, SolarBodyNode>();

  private sphereGeo = new THREE.SphereGeometry(1, 56, 40);
  private cloudGeo = new THREE.SphereGeometry(1.016, 48, 32);
  private atmoGeo = new THREE.SphereGeometry(1.068, 42, 28);
  private quadGeo = new THREE.PlaneGeometry(1, 1);

  // Relativistic warp star-streak pool (rendered inside cockpit flight view)
  private warpGroup = new THREE.Group();
  private warpGeo: THREE.BufferGeometry;
  private warpMat: THREE.ShaderMaterial;
  private warpPos: Float32Array;
  private warpCol: Float32Array;
  private warpUv: Float32Array;
  private warpSeeds: Array<{ x: number; y: number; z: number; angle: number; radius: number; width: number }> = [];

  // Spacecraft flight state
  readonly shipPos = new THREE.Vector3();
  private shipQuat = new THREE.Quaternion();
  private yaw = 0;
  private pitch = 0;
  private throttle = 0.0;
  private speedMs = 0;
  private targetId = 'earth';
  private autopilot = false;
  private simTime = 0;
  private orbitTime = 0;
  private initialized = false;

  // Reusable shared light uniforms pointing to real Sun
  private sunPosArr = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
  ];
  private sunColArr = [
    new THREE.Vector3(1.0, 0.95, 0.86),
    new THREE.Vector3(1.0, 0.95, 0.86),
    new THREE.Vector3(1.0, 0.95, 0.86),
    new THREE.Vector3(1.0, 0.95, 0.86),
  ];
  private sunIntArr = [1.45, 0, 0, 0];

  constructor() {
    this.cockpit = buildCockpitCanopy();
    this.buildBodies();

    // Build relativistic warp volumetric star-streak ribbon quads (2 triangles per streak)
    this.warpPos = new Float32Array(WARP_COUNT * 6 * 3);
    this.warpCol = new Float32Array(WARP_COUNT * 6 * 3);
    this.warpUv = new Float32Array(WARP_COUNT * 6 * 2);
    for (let i = 0; i < WARP_COUNT; i++) {
      // Annulus around sightline so the center planet stays unobstructed!
      const angle = Math.random() * Math.PI * 2;
      const radius = 5.2 + Math.pow(Math.random(), 0.72) * 32;
      const x = Math.cos(angle) * radius * 1.45;
      const y = Math.sin(angle) * radius * 0.92;
      const z = -Math.random() * 96 - 3;
      const width = 0.08 + Math.random() * 0.14;
      this.warpSeeds.push({ x, y, z, angle, radius, width });

      const u = i * 12;
      // Quad vertex UVs: (0,0) (1,0) (1,1) / (0,0) (1,1) (0,1)
      this.warpUv[u] = 0;     this.warpUv[u + 1] = 0;
      this.warpUv[u + 2] = 1; this.warpUv[u + 3] = 0;
      this.warpUv[u + 4] = 1; this.warpUv[u + 5] = 1;
      this.warpUv[u + 6] = 0; this.warpUv[u + 7] = 0;
      this.warpUv[u + 8] = 1; this.warpUv[u + 9] = 1;
      this.warpUv[u + 10] = 0; this.warpUv[u + 11] = 1;
    }
    this.warpGeo = new THREE.BufferGeometry();
    this.warpGeo.setAttribute('position', new THREE.BufferAttribute(this.warpPos, 3));
    this.warpGeo.setAttribute('aColor', new THREE.BufferAttribute(this.warpCol, 3));
    this.warpGeo.setAttribute('aQuadUv', new THREE.BufferAttribute(this.warpUv, 2));
    this.warpMat = new THREE.ShaderMaterial({
      vertexShader: WARP_STREAK_VERT,
      fragmentShader: WARP_STREAK_FRAG,
      uniforms: { uIntensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const warpMesh = new THREE.Mesh(this.warpGeo, this.warpMat);
    warpMesh.frustumCulled = false;
    warpMesh.renderOrder = 15;
    this.warpGroup.add(warpMesh);
    this.warpGroup.visible = false;

    this.updateOrbits(0);
    this.placeShipNearTarget('earth', false);
    this.initialized = true;
  }

  private buildBodies(): void {
    for (const data of REAL_SOLAR_SYSTEM) {
      const root = new THREE.Group();
      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = (data.axialTiltDeg * Math.PI) / 180;
      root.add(tiltGroup);

      const displayR = displayPlanetRadius(data);
      const orbitDisplayR =
        data.parentId === 'earth' ? 22 : displayOrbitRadiusFromAU(data.semiMajorAxisAU);

      let coreMat: THREE.ShaderMaterial;
      let spinMesh: THREE.Mesh;
      let cloudMesh: THREE.Mesh | undefined;
      let cloudMat: THREE.ShaderMaterial | undefined;
      let atmoMesh: THREE.Mesh | undefined;
      let atmoMat: THREE.ShaderMaterial | undefined;
      let ringMesh: THREE.Mesh | undefined;
      let ringMat: THREE.ShaderMaterial | undefined;
      let coronaMesh: THREE.Mesh | undefined;
      let coronaMat: THREE.ShaderMaterial | undefined;

      if (data.kind === 'star') {
        coreMat = new THREE.ShaderMaterial({
          vertexShader: STAR_SURFACE_VERT,
          fragmentShader: STAR_SURFACE_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uColorHot: { value: new THREE.Color('#fff9e8') },
            uColorMid: { value: new THREE.Color('#ffbe55') },
            uColorCool: { value: new THREE.Color('#cc4b14') },
            uSeed: { value: 2.1 },
            uFlash: { value: 0 },
          },
        });
        spinMesh = new THREE.Mesh(this.sphereGeo, coreMat);
        spinMesh.scale.setScalar(displayR);
        tiltGroup.add(spinMesh);

        coronaMat = new THREE.ShaderMaterial({
          vertexShader: STAR_CORONA_VERT,
          fragmentShader: STAR_CORONA_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color('#ffae42') },
            uSeed: { value: 1.3 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        coronaMesh = new THREE.Mesh(this.quadGeo, coronaMat);
        coronaMesh.scale.setScalar(displayR * 6.8);
        coronaMesh.renderOrder = 4;
        root.add(coronaMesh);
      } else {
        const ringInner = data.hasRing ? (data.ringInnerFactor ?? 1.3) * displayR : 0;
        const ringOuter = data.hasRing ? (data.ringOuterFactor ?? 2.2) * displayR : 0;

        coreMat = new THREE.ShaderMaterial({
          vertexShader: PLANET_SURFACE_VERT,
          fragmentShader: PLANET_SURFACE_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uSeed: { value: REAL_SOLAR_SYSTEM.indexOf(data) * 3.17 + 1.1 },
            uBiome: { value: data.biome },
            uBaseColor: { value: new THREE.Color(data.color) },
            uSecondaryColor: { value: new THREE.Color(data.secondaryColor) },
            uAtmosphereColor: { value: new THREE.Color(data.atmosphereColor) },
            uFlash: { value: 0 },
            uExternalClouds: { value: data.hasClouds && data.id === 'earth' ? 1 : 0 },
            uLightCount: { value: 1 },
            uLightPos: { value: this.sunPosArr },
            uLightColor: { value: this.sunColArr },
            uLightIntensity: { value: this.sunIntArr },
            uHasRing: { value: data.hasRing ? 1 : 0 },
            uPlanetPos: { value: new THREE.Vector3() },
            uPlanetRadius: { value: displayR },
            uRingNormal: { value: new THREE.Vector3(0, 1, 0) },
            uRingInner: { value: ringInner },
            uRingOuter: { value: ringOuter },
          },
        });
        spinMesh = new THREE.Mesh(this.sphereGeo, coreMat);
        spinMesh.scale.setScalar(displayR);
        tiltGroup.add(spinMesh);

        // Elevated separate rotating 3D cloud shell for jaw-dropping close-ups!
        if (data.hasClouds && data.id === 'earth') {
          cloudMat = new THREE.ShaderMaterial({
            vertexShader: CLOUD_LAYER_VERT,
            fragmentShader: CLOUD_LAYER_FRAG,
            uniforms: {
              uTime: { value: 0 },
              uSeed: { value: 4.2 },
              uColor: { value: new THREE.Color('#f4f8ff') },
              uLightPos: { value: new THREE.Vector3(0, 0, 0) },
              uLightColor: { value: new THREE.Color('#fff5e0') },
              uOpacity: { value: 0.66 },
            },
            transparent: true,
            depthWrite: false,
          });
          cloudMesh = new THREE.Mesh(this.cloudGeo, cloudMat);
          cloudMesh.scale.setScalar(displayR);
          cloudMesh.renderOrder = 2;
          tiltGroup.add(cloudMesh);
        }

        // Rayleigh/Mie outer scattering atmosphere limb glow
        if (data.kind === 'rocky' && data.id !== 'mercury' || data.kind === 'giant') {
          atmoMat = new THREE.ShaderMaterial({
            vertexShader: ATMOSPHERE_VERT,
            fragmentShader: ATMOSPHERE_FRAG,
            uniforms: {
              uColor: { value: new THREE.Color(data.atmosphereColor) },
              uLightPos: { value: new THREE.Vector3(0, 0, 0) },
              uLightColor: { value: new THREE.Color('#fff1d6') },
            },
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          });
          atmoMesh = new THREE.Mesh(this.atmoGeo, atmoMat);
          atmoMesh.scale.setScalar(displayR);
          atmoMesh.renderOrder = 3;
          tiltGroup.add(atmoMesh);
        }

        if (data.hasRing) {
          const innerF = data.ringInnerFactor ?? 1.24;
          const outerF = data.ringOuterFactor ?? 2.38;
          const ringGeo = new THREE.RingGeometry(innerF, outerF, 96, 1);
          ringMat = new THREE.ShaderMaterial({
            vertexShader: RING_VERT,
            fragmentShader: RING_FRAG,
            uniforms: {
              uInner: { value: innerF },
              uOuter: { value: outerF },
              uColor: {
                value:
                  data.id === 'uranus'
                    ? new THREE.Color('#a4dfe8')
                    : new THREE.Color('#e8d5b0'),
              },
              uPlanetPos: { value: new THREE.Vector3() },
              uPlanetRadius: { value: displayR },
              uLightPos: { value: new THREE.Vector3(0, 0, 0) },
              uLightColor: { value: new THREE.Color('#fff2d9') },
            },
            side: THREE.DoubleSide,
            transparent: true,
            depthWrite: false,
          });
          ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.x = Math.PI * 0.5;
          ringMesh.scale.setScalar(displayR);
          ringMesh.renderOrder = 5;
          tiltGroup.add(ringMesh);
        }
      }

      // Ultra-subtle true-inclination Keplerian orbit line (hidden inside Cockpit mode!)
      let orbitLine: THREE.Line | undefined;
      if (data.semiMajorAxisAU > 0 && !data.parentId) {
        const segs = 128;
        const pts = new Float32Array((segs + 1) * 3);
        const dispR = displayOrbitRadiusFromAU(data.semiMajorAxisAU);
        for (let i = 0; i <= segs; i++) {
          const th = (i / segs) * Math.PI * 2;
          const kp = keplerPosition3D(data, th);
          const scale = dispR / (data.semiMajorAxisAU * SI_AU);
          pts[i * 3] = kp.xM * scale;
          pts[i * 3 + 1] = kp.yM * scale * 2.2; // subtly accentuate real inclination for 3D legibility
          pts[i * 3 + 2] = kp.zM * scale;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: data.color,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        });
        orbitLine = new THREE.Line(geo, mat);
        orbitLine.renderOrder = 1;
        this.group.add(orbitLine);
      }

      this.group.add(root);

      const node: SolarBodyNode = {
        data,
        root,
        tiltGroup,
        spinMesh,
        coreMat,
        cloudMesh,
        cloudMat,
        atmoMesh,
        atmoMat,
        ringMesh,
        ringMat,
        coronaMesh,
        coronaMat,
        orbitLine,
        theta: data.initialAnomalyRad,
        displayRadius: displayR,
        orbitDisplayR,
        realPosM: new THREE.Vector3(),
        worldPos: new THREE.Vector3(),
        realSpeedMs: 0,
      };
      this.nodes.push(node);
      this.nodeById.set(data.id, node);
    }

    for (const node of this.nodes) {
      if (node.data.parentId) {
        node.parent = this.nodeById.get(node.data.parentId);
      }
    }
  }

  getTargetId(): string {
    return this.targetId;
  }

  getTargets(): Array<{ id: string; name: string; color: string }> {
    return this.nodes
      .filter((n) => n.data.id !== 'moon')
      .map((n) => ({ id: n.data.id, name: n.data.name, color: n.data.color }));
  }

  setTarget(id: string, engageAutopilot = false): void {
    if (!this.nodeById.has(id)) return;
    this.targetId = id;
    if (engageAutopilot) {
      this.autopilot = true;
    }
  }

  setThrottle(val: number): void {
    this.throttle = Math.max(0, Math.min(1, val));
    if (this.throttle < 0.01) {
      this.autopilot = false;
    }
  }

  toggleAutopilot(): void {
    this.autopilot = !this.autopilot;
  }

  fullStop(): void {
    this.throttle = 0;
    this.speedMs = 0;
    this.autopilot = false;
  }

  /**
   * Positions the spacecraft in a breathtaking panoramic low-orbit framing right
   * outside the chosen planet's sunlit crescent limb with the Sun glowing past it!
   */
  placeShipNearTarget(id: string, engageZoom = false): void {
    const node = this.nodeById.get(id) ?? this.nodeById.get('earth')!;
    this.targetId = node.data.id;
    this.autopilot = false;
    this.throttle = 0;
    this.speedMs = 0;

    // Stand off on the sunlit 3/4 side so continents, clouds, atmosphere & rings fill the glass!
    const dist = node.data.hasRing
      ? node.displayRadius * 4.5
      : node.data.kind === 'star'
        ? node.displayRadius * 5.2
        : node.displayRadius * 3.35;

    _vA.copy(node.worldPos).negate();
    if (_vA.lengthSq() < 1) _vA.set(0, 0, 1);
    _vA.normalize(); // direction toward Sun

    // Rotate 115 degrees around Y for dramatic sunlit crescent + dark nightside terminator!
    _right.crossVectors(_vA, _up.set(0, 1, 0)).normalize();
    this.shipPos
      .copy(node.worldPos)
      .addScaledVector(_vA, dist * 0.42)
      .addScaledVector(_right, dist * 0.88)
      .add(new THREE.Vector3(0, node.displayRadius * 0.36, 0));

    _lookMat.lookAt(this.shipPos, node.worldPos, new THREE.Vector3(0, 1, 0));
    this.shipQuat.setFromRotationMatrix(_lookMat);
    _euler.setFromQuaternion(this.shipQuat, 'YXZ');
    this.yaw = _euler.y;
    this.pitch = _euler.x;

    if (engageZoom) {
      this.throttle = 0.0;
    }
  }

  updateOrbits(dt: number, orbitSpeedScale = 1): void {
    this.orbitTime += dt * orbitSpeedScale;

    for (const node of this.nodes) {
      const d = node.data;
      if (d.semiMajorAxisAU <= 0) {
        node.realPosM.set(0, 0, 0);
        node.worldPos.set(0, 0, 0);
        node.root.position.set(0, 0, 0);
        continue;
      }

      // True relative Keplerian angular rate: omega ∝ a^(-3/2)
      const baseOmega = d.parentId
        ? 0.08
        : 0.015 / Math.pow(d.semiMajorAxisAU, 1.5);
      node.theta += baseOmega * dt * orbitSpeedScale;

      const kp = keplerPosition3D(d, node.theta);
      node.realSpeedMs = kp.speedMs;

      if (node.parent) {
        node.realPosM.set(
          node.parent.realPosM.x + kp.xM,
          node.parent.realPosM.y + kp.yM,
          node.parent.realPosM.z + kp.zM,
        );
        const moonScale = node.orbitDisplayR / (d.semiMajorAxisAU * SI_AU);
        node.worldPos.set(
          node.parent.worldPos.x + kp.xM * moonScale,
          node.parent.worldPos.y + kp.yM * moonScale,
          node.parent.worldPos.z + kp.zM * moonScale,
        );
      } else {
        node.realPosM.set(kp.xM, kp.yM, kp.zM);
        const scale = node.orbitDisplayR / (d.semiMajorAxisAU * SI_AU);
        node.worldPos.set(kp.xM * scale, kp.yM * scale * 2.2, kp.zM * scale);
      }

      node.root.position.copy(node.worldPos);
    }
  }

  stepAndRender(
    dt: number,
    camera: THREE.PerspectiveCamera,
    inCockpit: boolean,
    joystick: { yaw: number; pitch: number },
    rollInput: number,
    boostHeld: boolean,
    orbitTimeScale: number,
    width: number,
    height: number,
  ): CockpitTelemetry {
    this.simTime += dt;
    this.updateOrbits(dt, orbitTimeScale);

    // Sync shaders, axial rotations, clouds, rings & corona billboards
    for (const node of this.nodes) {
      node.spinMesh.rotation.y += dt * (node.data.kind === 'giant' ? 0.14 : 0.07);
      node.coreMat.uniforms.uTime.value = this.simTime;

      if (node.coronaMesh && node.coronaMat) {
        node.coronaMesh.quaternion.copy(camera.quaternion);
        node.coronaMat.uniforms.uTime.value = this.simTime;
      }
      if (node.cloudMesh && node.cloudMat) {
        node.cloudMesh.rotation.y += dt * 0.095;
        node.cloudMat.uniforms.uTime.value = this.simTime;
      }
      if (node.coreMat.uniforms.uPlanetPos) {
        node.coreMat.uniforms.uPlanetPos.value.copy(node.worldPos);
      }
      if (node.ringMesh && node.ringMat) {
        node.ringMesh.updateMatrixWorld();
        _vB.set(0, 0, 1).applyQuaternion(node.ringMesh.quaternion).normalize();
        node.coreMat.uniforms.uRingNormal.value.copy(_vB);
        node.ringMat.uniforms.uPlanetPos.value.copy(node.worldPos);
      }
      if (node.orbitLine) {
        node.orbitLine.visible = !inCockpit;
      }
    }

    const targetNode = this.nodeById.get(this.targetId) ?? this.nodeById.get('earth')!;
    const distWorld = this.shipPos.distanceTo(targetNode.worldPos);
    const stopDist = targetNode.data.hasRing
      ? targetNode.displayRadius * 3.8
      : targetNode.data.kind === 'star'
        ? targetNode.displayRadius * 4.6
        : targetNode.displayRadius * 2.75;

    // Approximate real SI distance honestly based on planet's real radius & orbit
    const radiusScaleMeters = (targetNode.data.radiusKm * 1000) / targetNode.displayRadius;
    const distanceMeters = Math.max(0, (distWorld - targetNode.displayRadius) * radiusScaleMeters);

    if (inCockpit) {
      // Smooth virtual joystick + WASD steering
      if (Math.abs(joystick.yaw) > 0.01 || Math.abs(joystick.pitch) > 0.01) {
        this.autopilot = false;
        this.yaw -= joystick.yaw * dt * 1.45;
        this.pitch = Math.max(-1.42, Math.min(1.42, this.pitch - joystick.pitch * dt * 1.25));
      }

      if (this.autopilot) {
        // Bank cleanly toward target planet & brake smoothly into panoramic low orbit!
        _lookMat.lookAt(this.shipPos, targetNode.worldPos, new THREE.Vector3(0, 1, 0));
        _targetQuat.setFromRotationMatrix(_lookMat);
        this.shipQuat.slerp(_targetQuat, 1 - Math.exp(-dt * 4.5));
        _euler.setFromQuaternion(this.shipQuat, 'YXZ');
        this.yaw = _euler.y;
        this.pitch = _euler.x;

        if (distWorld <= stopDist * 1.06) {
          this.autopilot = false;
          this.throttle = 0;
          this.speedMs = 0;
        } else {
          const desiredThrottle = distWorld > 180 ? 0.94 : distWorld > 60 ? 0.72 : 0.45;
          this.throttle += (desiredThrottle - this.throttle) * (1 - Math.exp(-dt * 2.8));
        }
      } else {
        _euler.set(this.pitch, this.yaw, rollInput * 0.22, 'YXZ');
        this.shipQuat.setFromEuler(_euler);
      }

      // Compute real relativistic speed (0 -> 0.99 c) with crisp, punchy ramp!
      const effectiveThrottle = Math.min(1, this.throttle + (boostHeld ? 0.25 : 0));
      const targetSpeed = throttleToSpeedMs(effectiveThrottle);
      this.speedMs += (targetSpeed - this.speedMs) * (1 - Math.exp(-dt * 9.5));

      // Translate display movement smoothly so even planets across the Solar System
      // arrive in exciting seconds at 0.5c - 0.99c while displaying honest SI telemetry!
      const beta = this.speedMs / SI_C;
      const displaySpeed =
        beta < 0.005
          ? (this.speedMs / 1000) * 0.14
          : 18 + Math.pow(beta, 1.35) * 440;

      if (displaySpeed > 0.001) {
        _forward.set(0, 0, -1).applyQuaternion(this.shipQuat);
        this.shipPos.addScaledVector(_forward, displaySpeed * dt);
      }

      // Prevent flying inside planet core surface
      for (const n of this.nodes) {
        const d = this.shipPos.distanceTo(n.worldPos);
        const minClear = n.displayRadius * 1.32;
        if (d < minClear && d > 0.001) {
          _vA.copy(this.shipPos).sub(n.worldPos).normalize();
          this.shipPos.copy(n.worldPos).addScaledVector(_vA, minClear);
          if (this.autopilot) {
            this.autopilot = false;
            this.throttle = 0;
            this.speedMs = 0;
          }
        }
      }

      // Sync camera + subtle engine vibration + portrait standoff FOV adjustment
      const aspect = width / Math.max(1, height);
      const portraitExtra = aspect < 0.9 ? (0.9 - aspect) * 32 : 0;
      const rumble = Math.pow(beta, 2) * 0.055;
      camera.position.set(
        this.shipPos.x + (Math.random() - 0.5) * rumble,
        this.shipPos.y + (Math.random() - 0.5) * rumble,
        this.shipPos.z,
      );
      camera.quaternion.copy(this.shipQuat);
      camera.fov = 56 + portraitExtra + beta * 16; // relativistic field-of-view stretch!
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      // Update attached 3D cockpit canopy + aspect scaling + planet bounce tint + Doppler glow
      this.cockpit.group.visible = true;
      this.cockpit.group.position.copy(camera.position);
      this.cockpit.group.quaternion.copy(camera.quaternion);
      this.cockpit.setAspect(aspect);
      _tintCol.set(targetNode.data.atmosphereColor).lerp(new THREE.Color('#8bb8f8'), 0.35);
      this.cockpit.setPlanetTint(_tintCol);
      this.cockpit.dopplerMat.uniforms.uBeta.value = beta;

      // Update blazing volumetric relativistic warp star-streak ribbons!
      const streakActive = beta > 0.018;
      this.warpGroup.visible = streakActive;
      if (streakActive) {
        this.warpGroup.position.copy(camera.position);
        this.warpGroup.quaternion.copy(camera.quaternion);
        const streakLen = 3.0 + Math.pow(beta, 0.85) * 34.0;
        const speedZ = 42 + beta * 260;
        for (let i = 0; i < WARP_COUNT; i++) {
          const s = this.warpSeeds[i];
          s.z += speedZ * dt;
          if (s.z > 2) {
            s.z = -92 - Math.random() * 24;
            s.angle = Math.random() * Math.PI * 2;
            s.radius = 5.2 + Math.pow(Math.random(), 0.72) * 32;
            s.x = Math.cos(s.angle) * s.radius * 1.45;
            s.y = Math.sin(s.angle) * s.radius * 0.92;
          }

          // Perpendicular tangent vector facing radial direction so ribbon always reads wide!
          const nx = -Math.sin(s.angle);
          const ny = Math.cos(s.angle);
          const hw = s.width * (0.85 + beta * 1.35);
          const dx = nx * hw;
          const dy = ny * hw;
          const z0 = s.z - streakLen;
          const z1 = s.z;

          const p = i * 18;
          // Triangle 1: tail-L, tail-R, head-R
          this.warpPos[p] = s.x - dx;      this.warpPos[p + 1] = s.y - dy;  this.warpPos[p + 2] = z0;
          this.warpPos[p + 3] = s.x + dx;  this.warpPos[p + 4] = s.y + dy;  this.warpPos[p + 5] = z0;
          this.warpPos[p + 6] = s.x + dx;  this.warpPos[p + 7] = s.y + dy;  this.warpPos[p + 8] = z1;
          // Triangle 2: tail-L, head-R, head-L
          this.warpPos[p + 9] = s.x - dx;  this.warpPos[p + 10] = s.y - dy; this.warpPos[p + 11] = z0;
          this.warpPos[p + 12] = s.x + dx; this.warpPos[p + 13] = s.y + dy; this.warpPos[p + 14] = z1;
          this.warpPos[p + 15] = s.x - dx; this.warpPos[p + 16] = s.y - dy; this.warpPos[p + 17] = z1;

          // Strong Doppler blueshift color shift (warm white -> ice cyan -> electric violet)
          const r = Math.max(0.28, 0.85 * (1 - beta * 0.65));
          const g = 0.86 + beta * 0.08;
          const bl = 1.0;
          for (let v = 0; v < 6; v++) {
            const ci = i * 18 + v * 3;
            this.warpCol[ci] = r;
            this.warpCol[ci + 1] = g;
            this.warpCol[ci + 2] = bl;
          }
        }
        this.warpGeo.attributes.position.needsUpdate = true;
        this.warpGeo.attributes.aColor.needsUpdate = true;
        this.warpMat.uniforms.uIntensity.value = Math.min(1.0, 0.25 + Math.pow(beta, 0.65) * 0.85);
      }
    } else {
      this.cockpit.group.visible = false;
      this.warpGroup.visible = false;
      if (Math.abs(camera.fov - 44) > 0.1) {
        camera.fov = 44;
        camera.updateProjectionMatrix();
      }
    }

    // Project target reticle onto viewport coordinates
    _vA.copy(targetNode.worldPos);
    const inFront = _vA.clone().sub(camera.position).dot(_forward.set(0, 0, -1).applyQuaternion(camera.quaternion)) > 0;
    _vA.project(camera);
    const sx = (_vA.x * 0.5 + 0.5) * width;
    const sy = (-_vA.y * 0.5 + 0.5) * height;
    const onScreen = inFront && sx > 24 && sx < width - 24 && sy > 24 && sy < height - 24;
    const edgeAngle = Math.atan2(
      inFront ? sy - height * 0.5 : height * 0.5 - sy,
      inFront ? sx - width * 0.5 : width * 0.5 - sx,
    );

    return {
      speedMs: this.speedMs,
      beta: this.speedMs / SI_C,
      throttle: this.throttle,
      targetId: targetNode.data.id,
      targetName: targetNode.data.name,
      distanceMeters,
      autopilot: this.autopilot,
      reticle: this.initialized
        ? { x: sx, y: sy, inFront, onScreen, edgeAngle }
        : null,
    };
  }

  attachToScene(scene: THREE.Scene): void {
    scene.add(this.group);
    scene.add(this.cockpit.group);
    scene.add(this.warpGroup);
  }

  dispose(): void {
    this.sphereGeo.dispose();
    this.cloudGeo.dispose();
    this.atmoGeo.dispose();
    this.quadGeo.dispose();
    this.warpGeo.dispose();
    this.warpMat.dispose();
    this.cockpit.dispose();
    for (const n of this.nodes) {
      n.coreMat.dispose();
      n.cloudMat?.dispose();
      n.atmoMat?.dispose();
      n.ringMat?.dispose();
      n.coronaMat?.dispose();
      if (n.orbitLine) {
        n.orbitLine.geometry.dispose();
        (n.orbitLine.material as THREE.Material).dispose();
      }
    }
  }
}
