import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { TRAIL_LENGTH_BY_MODE } from '../sim/presets';
import type { Body, BodyKind, OverlayOptions, TrajectoryPreview, Vec2 } from '../sim/types';
import { getAtmosphereColor, getStarPalette, selectBiomeIndex } from './blackbody';
import {
  ATMOSPHERE_FRAG,
  ATMOSPHERE_VERT,
  BLACKHOLE_FRAG,
  BLACKHOLE_VERT,
  COMET_TAIL_FRAG,
  COMET_TAIL_VERT,
  DEBRIS_FRAG,
  DEBRIS_VERT,
  DUST_BELT_FRAG,
  DUST_BELT_VERT,
  GRAVITY_GRID_FRAG,
  GRAVITY_GRID_VERT,
  PLANET_SURFACE_FRAG,
  PLANET_SURFACE_VERT,
  RING_FRAG,
  RING_VERT,
  SHOCKWAVE_FRAG,
  SHOCKWAVE_VERT,
  SKYBOX_FRAG,
  SKYBOX_VERT,
  STAR_CORONA_FRAG,
  STAR_CORONA_VERT,
  STAR_SURFACE_FRAG,
  STAR_SURFACE_VERT,
  STARFIELD_FRAG,
  STARFIELD_VERT,
} from './shaders';
import { RealSolarSystemController } from './realSolarScene';
import type { CockpitTelemetry } from '../components/CockpitHud';

export type CameraViewMode = 'cinematic' | 'topdown' | 'orbit';
export type AppExperienceMode = 'cockpit' | 'solar' | 'sandbox';

export interface DragVisual3D {
  origin: Vec2;
  pointer: Vec2;
  velocity: Vec2;
  kind: BodyKind;
  preview: TrajectoryPreview | null;
}

export interface ScreenLabel {
  x: number;
  y: number;
  text: string;
  state: TrajectoryPreview['orbitState'];
}

interface BodyVisual {
  id: number;
  kind: BodyKind;
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  coreMat: THREE.ShaderMaterial;
  coronaMesh?: THREE.Mesh;
  coronaMat?: THREE.ShaderMaterial;
  atmoMesh?: THREE.Mesh;
  atmoMat?: THREE.ShaderMaterial;
  ringMesh?: THREE.Mesh;
  ringMat?: THREE.ShaderMaterial;
  tailMesh?: THREE.Mesh;
  tailMat?: THREE.ShaderMaterial;
  trailLine: THREE.Line;
  trailPositions: Float32Array;
  trailColors: Float32Array;
}

interface DebrisParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
  size: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  maxRadius: number;
}

const DEBRIS_COUNT = 260;
const SHOCKWAVE_COUNT = 16;
const MAX_TRAIL_PTS = 540;
const PREVIEW_PTS = 160;
const MAX_STARS_LIGHT = 4;
const MAX_GRAV_MASSES = 10;

// Reusable scratch vectors (zero per-frame GC allocations)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3C = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _color = new THREE.Color();
const MAX_VECTOR_LINES = 64;

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const name = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(name);
  } catch {
    return true;
  }
}

export class AphelionSpaceEngine {
  readonly isSoftwareGl: boolean;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly solar: RealSolarSystemController;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  private width = 1280;
  private height = 720;
  private time = 0;
  private shakeTrauma = 0;

  // Spherical orbit camera rig
  private target = new THREE.Vector3(0, 0, 0);
  private desiredTarget = new THREE.Vector3(0, 0, 0);
  private azimuth = 0.28;
  private desiredAzimuth = 0.28;
  private elevation = 0.58; // ~33° cinematic elevation
  private desiredElevation = 0.58;
  private distance = 860;
  private desiredDistance = 860;

  // Shared procedural geometries
  private sphereHighGeo = new THREE.SphereGeometry(1, 44, 32);
  private sphereAtmoGeo = new THREE.SphereGeometry(1.06, 36, 24);
  private asteroidGeo: THREE.BufferGeometry;
  private quadGeo = new THREE.PlaneGeometry(1, 1);
  private ringBaseGeo = new THREE.RingGeometry(1.42, 2.38, 72, 1);
  private tailGeo = new THREE.ConeGeometry(1, 1, 16, 1, true);
  private shockwaveGeo = new THREE.PlaneGeometry(2, 2);

  // Environment & FX
  private skyMat: THREE.ShaderMaterial;
  private starfieldMat: THREE.ShaderMaterial;
  private dustBelt: THREE.Points;
  private gravityGridMesh: THREE.Mesh;
  private gravityGridMat: THREE.ShaderMaterial;
  private selectionRing: THREE.Mesh;
  private velLines: THREE.LineSegments;
  private velPos: Float32Array;
  private gravLines: THREE.LineSegments;
  private gravPos: Float32Array;
  private debrisPool: DebrisParticle[] = [];
  private debrisGeo: THREE.BufferGeometry;
  private debrisPos: Float32Array;
  private debrisCol: Float32Array;
  private debrisSize: Float32Array;
  private debrisCursor = 0;
  private shockwaves: ShockwaveRing[] = [];
  private shockwaveCursor = 0;

  // Drag-to-launch 3D preview primitives
  private previewLine: THREE.Line;
  private previewPos: Float32Array;
  private previewMat: THREE.LineDashedMaterial;
  private dragLine: THREE.Line;
  private dragPos: Float32Array;
  private arrowLine: THREE.Line;
  private arrowPos: Float32Array;
  private arrowMat: THREE.LineBasicMaterial;
  private arrowCone: THREE.Mesh;
  private arrowConeMat: THREE.MeshBasicMaterial;
  private ghostSphere: THREE.Mesh;
  private ghostMat: THREE.MeshBasicMaterial;
  private impactMarker: THREE.Group;

  // Per-body visual registry
  private visuals = new Map<number, BodyVisual>();
  private lightPosArr: THREE.Vector3[] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  private lightColArr: THREE.Vector3[] = [
    new THREE.Vector3(1, 0.92, 0.78),
    new THREE.Vector3(1, 0.92, 0.78),
    new THREE.Vector3(1, 0.92, 0.78),
    new THREE.Vector3(1, 0.92, 0.78),
  ];
  private lightIntArr: number[] = [1, 1, 1, 1];
  private massPosArr: THREE.Vector3[] = Array.from(
    { length: MAX_GRAV_MASSES },
    () => new THREE.Vector3(),
  );
  private massValArr: number[] = new Array(MAX_GRAV_MASSES).fill(0);

  constructor(container: HTMLElement) {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.width = Math.max(1, container.clientWidth || window.innerWidth);
    this.height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    const pixelRatio = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.width, this.height);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020408');

    // Near plane 0.25 ensures panoramic 3D cockpit canopy struts never clip!
    this.camera = new THREE.PerspectiveCamera(44, this.width / this.height, 0.25, 18000);
    this.syncCameraTransform(0);

    // Attach true NASA JPL 3D Solar System + wide-window cockpit bridge
    this.solar = new RealSolarSystemController();
    this.solar.attachToScene(this.scene);

    // Sculpt irregular cratered asteroid base geometry (pure math, zero external files)
    const rawAst = new THREE.IcosahedronGeometry(1, 2);
    const astPos = rawAst.attributes.position;
    for (let i = 0; i < astPos.count; i++) {
      const x = astPos.getX(i);
      const y = astPos.getY(i);
      const z = astPos.getZ(i);
      const lump =
        0.84 +
        0.16 * Math.sin(x * 3.1 + y * 2.7) * Math.cos(z * 2.9) +
        0.09 * Math.sin(y * 6.4 - z * 5.2);
      astPos.setXYZ(i, x * lump, y * lump * 0.88, z * lump * 1.05);
    }
    rawAst.computeVertexNormals();
    this.asteroidGeo = rawAst;

    // Orient comet tail cone pointing along +Z from origin
    this.tailGeo.rotateX(Math.PI * 0.5);
    this.tailGeo.translate(0, 0, 0.5);

    // Orient shockwave flat on orbital plane
    this.shockwaveGeo.rotateX(-Math.PI * 0.5);

    // 1. Deep-Space Milky Way Galactic Skybox Dome
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKYBOX_VERT,
      fragmentShader: SKYBOX_FRAG,
      uniforms: { uTime: { value: 0 } },
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(6800, 32, 24), this.skyMat);
    skyDome.renderOrder = -10;
    this.scene.add(skyDome);

    // 2. 3,600 Blackbody-Colored Galactic Starfield
    this.starfieldMat = this.buildStarfield(pixelRatio);

    // 2b. Subtle Ecliptic Zodiacal Dust / Asteroid Micro-Belt for Depth & Parallax
    this.dustBelt = this.buildDustBelt(pixelRatio);

    // 3. Real-Time Spacetime Curvature Gravity Well Grid
    const gridGeo = new THREE.PlaneGeometry(1950, 1950, 96, 96);
    gridGeo.rotateX(-Math.PI * 0.5);
    this.gravityGridMat = new THREE.ShaderMaterial({
      vertexShader: GRAVITY_GRID_VERT,
      fragmentShader: GRAVITY_GRID_FRAG,
      uniforms: {
        uMassCount: { value: 0 },
        uMassPos: { value: this.massPosArr },
        uMassVal: { value: this.massValArr },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.gravityGridMesh = new THREE.Mesh(gridGeo, this.gravityGridMat);
    this.gravityGridMesh.position.y = -28;
    this.gravityGridMesh.renderOrder = 1;
    this.scene.add(this.gravityGridMesh);

    // 4. Sleek thin selection reticle ring
    const selGeo = new THREE.RingGeometry(1.26, 1.32, 64);
    selGeo.rotateX(-Math.PI * 0.5);
    this.selectionRing = new THREE.Mesh(
      selGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    // 4b. Velocity (cyan) & Gravity (amber) vector overlays
    this.velPos = new Float32Array(MAX_VECTOR_LINES * 6);
    const velGeo = new THREE.BufferGeometry();
    velGeo.setAttribute('position', new THREE.BufferAttribute(this.velPos, 3));
    velGeo.setDrawRange(0, 0);
    this.velLines = new THREE.LineSegments(
      velGeo,
      new THREE.LineBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
    );
    this.velLines.frustumCulled = false;
    this.velLines.renderOrder = 10;
    this.scene.add(this.velLines);

    this.gravPos = new Float32Array(MAX_VECTOR_LINES * 6);
    const gravGeo = new THREE.BufferGeometry();
    gravGeo.setAttribute('position', new THREE.BufferAttribute(this.gravPos, 3));
    gravGeo.setDrawRange(0, 0);
    this.gravLines = new THREE.LineSegments(
      gravGeo,
      new THREE.LineBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    this.gravLines.frustumCulled = false;
    this.gravLines.renderOrder = 10;
    this.scene.add(this.gravLines);

    // 5. Pooled incandescent debris cloud (dedicated shader with no unused attributes)
    this.debrisPos = new Float32Array(DEBRIS_COUNT * 3);
    this.debrisCol = new Float32Array(DEBRIS_COUNT * 3);
    this.debrisSize = new Float32Array(DEBRIS_COUNT);
    this.debrisGeo = new THREE.BufferGeometry();
    this.debrisGeo.setAttribute('position', new THREE.BufferAttribute(this.debrisPos, 3));
    this.debrisGeo.setAttribute('aColor', new THREE.BufferAttribute(this.debrisCol, 3));
    this.debrisGeo.setAttribute('aSize', new THREE.BufferAttribute(this.debrisSize, 1));
    const debrisMat = new THREE.ShaderMaterial({
      vertexShader: DEBRIS_VERT,
      fragmentShader: DEBRIS_FRAG,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const debrisPoints = new THREE.Points(this.debrisGeo, debrisMat);
    debrisPoints.frustumCulled = false;
    debrisPoints.renderOrder = 9;
    this.scene.add(debrisPoints);
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      this.debrisPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        r: 1,
        g: 0.8,
        b: 0.4,
        size: 0,
      });
    }

    // 6. Pooled soft volumetric Gaussian shockwave ripples
    for (let i = 0; i < SHOCKWAVE_COUNT; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: SHOCKWAVE_VERT,
        fragmentShader: SHOCKWAVE_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color('#f59e0b') },
          uProgress: { value: 0 },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 8;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.78,
        maxRadius: 48,
      });
    }

    // 7. Drag-to-launch 3D trajectory preview elements
    this.previewPos = new Float32Array(PREVIEW_PTS * 3);
    const prevGeo = new THREE.BufferGeometry();
    prevGeo.setAttribute('position', new THREE.BufferAttribute(this.previewPos, 3));
    this.previewMat = new THREE.LineDashedMaterial({
      color: '#38bdf8',
      dashSize: 14,
      gapSize: 9,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.previewLine = new THREE.Line(prevGeo, this.previewMat);
    this.previewLine.visible = false;
    this.previewLine.frustumCulled = false;
    this.previewLine.renderOrder = 10;
    this.scene.add(this.previewLine);

    this.dragPos = new Float32Array(6);
    const dragGeo = new THREE.BufferGeometry();
    dragGeo.setAttribute('position', new THREE.BufferAttribute(this.dragPos, 3));
    this.dragLine = new THREE.Line(
      dragGeo,
      new THREE.LineBasicMaterial({
        color: '#cbd5e1',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    );
    this.dragLine.visible = false;
    this.dragLine.frustumCulled = false;
    this.scene.add(this.dragLine);

    this.arrowPos = new Float32Array(6);
    const arrowGeo = new THREE.BufferGeometry();
    arrowGeo.setAttribute('position', new THREE.BufferAttribute(this.arrowPos, 3));
    this.arrowMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.95,
    });
    this.arrowLine = new THREE.Line(arrowGeo, this.arrowMat);
    this.arrowLine.visible = false;
    this.arrowLine.frustumCulled = false;
    this.scene.add(this.arrowLine);

    const coneGeo = new THREE.ConeGeometry(5.5, 16, 12);
    coneGeo.rotateX(Math.PI * 0.5);
    this.arrowConeMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    this.arrowCone = new THREE.Mesh(coneGeo, this.arrowConeMat);
    this.arrowCone.visible = false;
    this.scene.add(this.arrowCone);

    this.ghostMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.35,
      wireframe: true,
    });
    this.ghostSphere = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), this.ghostMat);
    this.ghostSphere.visible = false;
    this.scene.add(this.ghostSphere);

    this.impactMarker = new THREE.Group();
    const xMat = new THREE.MeshBasicMaterial({ color: '#f87171', side: THREE.DoubleSide });
    const barGeo = new THREE.PlaneGeometry(24, 3.2);
    barGeo.rotateX(-Math.PI * 0.5);
    const b1 = new THREE.Mesh(barGeo, xMat);
    b1.rotation.y = Math.PI * 0.25;
    const b2 = new THREE.Mesh(barGeo, xMat);
    b2.rotation.y = -Math.PI * 0.25;
    this.impactMarker.add(b1, b2);
    this.impactMarker.visible = false;
    this.scene.add(this.impactMarker);

    // 8. HDR Post-Processing with UnrealBloomPass on real GPUs
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setSize(this.width, this.height);
      this.composer.setPixelRatio(pixelRatio);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(this.width * 0.5), Math.floor(this.height * 0.5)),
        0.58,
        0.48,
        0.72,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildStarfield(pixelRatio: number): THREE.ShaderMaterial {
    const count = 3600;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    // Deterministic seeded PRNG for consistent majestic skybox
    let seed = 918273;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const tempPalette = [
      [0.62, 0.78, 1.0], // O/B blue-white
      [0.86, 0.92, 1.0], // A white-blue
      [1.0, 0.98, 0.95], // F pure white
      [1.0, 0.91, 0.74], // G warm cream
      [1.0, 0.76, 0.50], // K amber
      [1.0, 0.58, 0.36], // M red-orange
    ];

    const tilt = 0.49;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);

    for (let i = 0; i < count; i++) {
      const inBand = i < 2000;
      const theta = rand() * Math.PI * 2;
      const yRaw = inBand ? (rand() + rand() + rand() - 1.5) * 0.24 : (rand() * 2 - 1);
      const rPlane = Math.sqrt(Math.max(0.01, 1 - yRaw * yRaw));
      const radius = 3600 + rand() * 2400;

      const x0 = Math.cos(theta) * rPlane;
      const y0 = yRaw;
      const z0 = Math.sin(theta) * rPlane;

      positions[i * 3] = x0 * radius;
      positions[i * 3 + 1] = (y0 * ct + z0 * st) * radius;
      positions[i * 3 + 2] = (-y0 * st + z0 * ct) * radius;

      const tIdx = Math.min(
        tempPalette.length - 1,
        Math.floor(Math.pow(rand(), 1.15) * tempPalette.length),
      );
      const base = tempPalette[tIdx];
      const mag = inBand ? 0.55 + Math.pow(rand(), 2.2) * 0.95 : 0.42 + Math.pow(rand(), 2.8) * 1.1;

      colors[i * 3] = base[0] * mag;
      colors[i * 3 + 1] = base[1] * mag;
      colors[i * 3 + 2] = base[2] * mag;

      sizes[i] = Math.pow(rand(), 3.2) * 7.2 + (inBand ? 1.7 : 1.9);
      phases[i] = rand();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERT,
      fragmentShader: STARFIELD_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = -8;
    this.scene.add(pts);
    return mat;
  }

  private buildDustBelt(pixelRatio: number): THREE.Points {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    let seed = 420713;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      // Soft radial asteroid/zodiacal dust distribution between 190 and 580 units
      const r = 195 + Math.pow(rand(), 0.72) * 395;
      const spreadY = (rand() + rand() - 1) * (10 + (r - 195) * 0.045);

      positions[i * 3] = Math.cos(angle) * r;
      positions[i * 3 + 1] = spreadY;
      positions[i * 3 + 2] = Math.sin(angle) * r;

      const warm = rand();
      colors[i * 3] = 0.56 + warm * 0.25;
      colors[i * 3 + 1] = 0.60 + warm * 0.16;
      colors[i * 3 + 2] = 0.72 - warm * 0.12;
      sizes[i] = 1.0 + Math.pow(rand(), 2.8) * 3.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: DUST_BELT_VERT,
      fragmentShader: DUST_BELT_FRAG,
      uniforms: { uPixelRatio: { value: pixelRatio } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 0;
    this.scene.add(pts);
    return pts;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    if (this.composer && this.bloomPass) {
      this.composer.setSize(this.width, this.height);
      this.bloomPass.resolution.set(
        Math.max(1, Math.floor(this.width * 0.5)),
        Math.max(1, Math.floor(this.height * 0.5)),
      );
    }
  }

  setCameraPreset(mode: CameraViewMode, baseDistance = 880): void {
    if (mode === 'topdown') {
      this.desiredElevation = 1.49; // ~85.4° precision top-down astrodynamics view
      this.desiredAzimuth = 0;
      this.desiredDistance = baseDistance * 1.12;
    } else if (mode === 'cinematic') {
      this.desiredElevation = 0.56; // ~32° epic 3/4 space cinema angle
      this.desiredAzimuth = 0.28;
      this.desiredDistance = baseDistance * 0.96;
    } else {
      // 'orbit' keeps user angles and relaxes gently
      this.desiredElevation = Math.max(0.18, Math.min(1.42, this.desiredElevation));
    }
  }

  resetCamera(distance: number, mode: CameraViewMode): void {
    this.desiredTarget.set(0, 0, 0);
    this.setCameraPreset(mode, distance);
  }

  snapCamera(): void {
    this.target.copy(this.desiredTarget);
    this.azimuth = this.desiredAzimuth;
    this.elevation = this.desiredElevation;
    this.distance = this.desiredDistance;
    this.syncCameraTransform(0);
  }

  orbitBy(deltaAz: number, deltaEl: number): void {
    this.desiredAzimuth -= deltaAz;
    this.desiredElevation = Math.max(0.14, Math.min(1.52, this.desiredElevation + deltaEl));
  }

  panBy(dxScreen: number, dyScreen: number): void {
    this.camera.getWorldDirection(_camDir);
    _camRight.crossVectors(_camDir, this.camera.up).normalize();
    _camUp.set(-_camDir.x, 0, -_camDir.z).normalize();
    const scale = this.distance * 0.0011;
    this.desiredTarget.addScaledVector(_camRight, -dxScreen * scale);
    this.desiredTarget.addScaledVector(_camUp, dyScreen * scale);
  }

  zoomBy(factor: number): void {
    this.desiredDistance = Math.max(140, Math.min(2800, this.desiredDistance * factor));
  }

  setFollowTarget(x: number, y: number): void {
    this.desiredTarget.set(x, 0, y);
  }

  addShake(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  screenToWorld(clientX: number, clientY: number): Vec2 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    _raycaster.setFromCamera(_ndc, this.camera);
    const hit = _raycaster.ray.intersectPlane(_plane, _v3A);
    if (!hit) return { x: 0, y: 0 };
    return { x: hit.x, y: hit.z };
  }

  worldToScreen(wx: number, wy: number, wz = 0): { x: number; y: number; visible: boolean } {
    _v3B.set(wx, wy, wz);
    _v3B.project(this.camera);
    const visible = _v3B.z >= -1 && _v3B.z <= 1;
    return {
      x: (_v3B.x * 0.5 + 0.5) * this.width,
      y: (-_v3B.y * 0.5 + 0.5) * this.height,
      visible,
    };
  }

  spawnBurst(
    x: number,
    y: number,
    baseVx: number,
    baseVy: number,
    colorA: string,
    colorB: string,
    count: number,
    speedScale: number,
    involvedBlackHole = false,
  ): void {
    const cA = _color.set(colorA).clone();
    const cB = new THREE.Color(colorB);
    const capped = Math.min(48, Math.max(10, Math.round(count)));

    for (let i = 0; i < capped; i++) {
      const p = this.debrisPool[this.debrisCursor];
      this.debrisCursor = (this.debrisCursor + 1) % DEBRIS_COUNT;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * (involvedBlackHole ? 0.85 : 1.15);
      const speed = (0.35 + Math.random() * 0.95) * speedScale;
      p.active = true;
      p.x = x;
      p.y = (Math.random() - 0.5) * 4;
      p.z = y;
      p.vx = baseVx * 0.35 + Math.cos(theta) * Math.cos(phi) * speed;
      p.vy = Math.sin(phi) * speed * 0.65;
      p.vz = baseVy * 0.35 + Math.sin(theta) * Math.cos(phi) * speed;
      p.maxLife = 0.55 + Math.random() * 0.85;
      p.life = p.maxLife;
      const mixC = i % 3 === 0 ? new THREE.Color(1, 0.97, 0.9) : i % 2 === 0 ? cA : cB;
      p.r = mixC.r * 1.4;
      p.g = mixC.g * 1.4;
      p.b = mixC.b * 1.4;
      p.size = (involvedBlackHole ? 7.5 : 5.5) + Math.random() * 6.0;
    }
  }

  spawnShockwave(x: number, y: number, maxRadius: number, color: string): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % SHOCKWAVE_COUNT;
    sw.active = true;
    sw.life = sw.maxLife;
    sw.maxRadius = maxRadius;
    sw.mat.uniforms.uColor.value.set(color);
    sw.mat.uniforms.uProgress.value = 0;
    sw.mesh.position.set(x, 0.8, y);
    sw.mesh.scale.setScalar(4);
    sw.mesh.visible = true;
  }

  clearEffects(): void {
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      this.debrisPool[i].active = false;
      this.debrisSize[i] = 0;
    }
    this.debrisGeo.attributes.aSize.needsUpdate = true;
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    this.shakeTrauma = 0;
  }

  clearAllBodies(): void {
    for (const vis of this.visuals.values()) {
      this.disposeBodyVisual(vis);
    }
    this.visuals.clear();
    this.selectionRing.visible = false;
  }

  private createBodyVisual(body: Body): BodyVisual {
    const group = new THREE.Group();
    let coreMesh: THREE.Mesh;
    let coreMat: THREE.ShaderMaterial;
    let coronaMesh: THREE.Mesh | undefined;
    let coronaMat: THREE.ShaderMaterial | undefined;
    let atmoMesh: THREE.Mesh | undefined;
    let atmoMat: THREE.ShaderMaterial | undefined;
    let ringMesh: THREE.Mesh | undefined;
    let ringMat: THREE.ShaderMaterial | undefined;
    let tailMesh: THREE.Mesh | undefined;
    let tailMat: THREE.ShaderMaterial | undefined;

    if (body.kind === 'blackhole') {
      coreMat = new THREE.ShaderMaterial({
        vertexShader: BLACKHOLE_VERT,
        fragmentShader: BLACKHOLE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uFlash: { value: 0 },
          uCamDir: { value: new THREE.Vector3(0, 0, -1) },
          uCamRight: { value: new THREE.Vector3(1, 0, 0) },
          uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        },
        transparent: true,
        depthWrite: false,
      });
      coreMesh = new THREE.Mesh(this.quadGeo, coreMat);
      coreMesh.renderOrder = 6;
      group.add(coreMesh);
    } else if (body.kind === 'star') {
      const pal = getStarPalette(body.color);
      coreMat = new THREE.ShaderMaterial({
        vertexShader: STAR_SURFACE_VERT,
        fragmentShader: STAR_SURFACE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uColorHot: { value: pal.hot },
          uColorMid: { value: pal.mid },
          uColorCool: { value: pal.cool },
          uSeed: { value: (body.id * 1.37) % 100 },
          uFlash: { value: 0 },
        },
      });
      coreMesh = new THREE.Mesh(this.sphereHighGeo, coreMat);
      group.add(coreMesh);

      coronaMat = new THREE.ShaderMaterial({
        vertexShader: STAR_CORONA_VERT,
        fragmentShader: STAR_CORONA_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: pal.corona },
          uSeed: { value: body.id * 0.71 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      coronaMesh = new THREE.Mesh(this.quadGeo, coronaMat);
      coronaMesh.renderOrder = 4;
      group.add(coronaMesh);
    } else {
      const biome = selectBiomeIndex(body.kind, body.color);
      const baseCol = new THREE.Color(body.color);
      const secCol = new THREE.Color(body.secondaryColor);
      const atmoCol = getAtmosphereColor(body.kind, body.color);

      coreMat = new THREE.ShaderMaterial({
        vertexShader: PLANET_SURFACE_VERT,
        fragmentShader: PLANET_SURFACE_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uSeed: { value: (body.id * 1.73) % 100 },
          uBiome: { value: biome },
          uBaseColor: { value: baseCol },
          uSecondaryColor: { value: secCol },
          uAtmosphereColor: { value: atmoCol },
          uFlash: { value: 0 },
          uLightCount: { value: 1 },
          uLightPos: { value: this.lightPosArr },
          uLightColor: { value: this.lightColArr },
          uLightIntensity: { value: this.lightIntArr },
          uHasRing: { value: body.hasRing ? 1 : 0 },
          uPlanetPos: { value: new THREE.Vector3(body.x, 0, body.y) },
          uPlanetRadius: { value: body.radius },
          uRingNormal: { value: new THREE.Vector3(0, 1, 0) },
          uRingInner: { value: body.radius * 1.42 },
          uRingOuter: { value: body.radius * 2.38 },
        },
      });
      coreMesh = new THREE.Mesh(
        body.kind === 'moonlet' ? this.asteroidGeo : this.sphereHighGeo,
        coreMat,
      );
      group.add(coreMesh);

      if (body.kind === 'rocky' || body.kind === 'giant') {
        atmoMat = new THREE.ShaderMaterial({
          vertexShader: ATMOSPHERE_VERT,
          fragmentShader: ATMOSPHERE_FRAG,
          uniforms: {
            uColor: { value: atmoCol },
            uLightPos: { value: new THREE.Vector3(0, 0, 0) },
            uLightColor: { value: new THREE.Color('#ffe9c2') },
          },
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        atmoMesh = new THREE.Mesh(this.sphereAtmoGeo, atmoMat);
        atmoMesh.renderOrder = 3;
        group.add(atmoMesh);
      }

      if (body.hasRing) {
        ringMat = new THREE.ShaderMaterial({
          vertexShader: RING_VERT,
          fragmentShader: RING_FRAG,
          uniforms: {
            uInner: { value: 1.42 },
            uOuter: { value: 2.38 },
            uColor: { value: new THREE.Color(body.color).lerp(new THREE.Color('#e8dcc4'), 0.45) },
            uPlanetPos: { value: new THREE.Vector3() },
            uPlanetRadius: { value: body.radius },
            uLightPos: { value: new THREE.Vector3() },
            uLightColor: { value: new THREE.Color('#ffe9c2') },
          },
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
        });
        ringMesh = new THREE.Mesh(this.ringBaseGeo, ringMat);
        ringMesh.rotation.x = Math.PI * 0.5 + body.ringTilt * 0.65;
        ringMesh.rotation.z = body.ringTilt * 0.8;
        ringMesh.renderOrder = 5;
        group.add(ringMesh);
      }

      if (body.kind === 'moonlet') {
        tailMat = new THREE.ShaderMaterial({
          vertexShader: COMET_TAIL_VERT,
          fragmentShader: COMET_TAIL_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uIntensity: { value: 0.4 },
            uSeed: { value: body.id * 1.71 },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        });
        tailMesh = new THREE.Mesh(this.tailGeo, tailMat);
        tailMesh.renderOrder = 2;
        group.add(tailMesh);
      }
    }

    // 3D tapered vertex-colored orbital trail ribbon line
    const trailPositions = new Float32Array(MAX_TRAIL_PTS * 3);
    const trailColors = new Float32Array(MAX_TRAIL_PTS * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: body.kind === 'moonlet' ? 0.68 : 0.84,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    trailLine.renderOrder = 2;

    this.scene.add(group);
    this.scene.add(trailLine);

    return {
      id: body.id,
      kind: body.kind,
      group,
      coreMesh,
      coreMat,
      coronaMesh,
      coronaMat,
      atmoMesh,
      atmoMat,
      ringMesh,
      ringMat,
      tailMesh,
      tailMat,
      trailLine,
      trailPositions,
      trailColors,
    };
  }

  private disposeBodyVisual(vis: BodyVisual): void {
    this.scene.remove(vis.group);
    this.scene.remove(vis.trailLine);
    vis.coreMat.dispose();
    vis.coronaMat?.dispose();
    vis.atmoMat?.dispose();
    vis.ringMat?.dispose();
    vis.tailMat?.dispose();
    vis.trailLine.geometry.dispose();
    (vis.trailLine.material as THREE.Material).dispose();
  }

  private syncCameraTransform(realDt: number): void {
    if (realDt > 0) {
      const k = 1 - Math.exp(-realDt * 8.5);
      this.target.lerp(this.desiredTarget, k);
      this.azimuth += (this.desiredAzimuth - this.azimuth) * k;
      this.elevation += (this.desiredElevation - this.elevation) * k;
      this.distance += (this.desiredDistance - this.distance) * k;
    }

    const shakeSq = this.shakeTrauma * this.shakeTrauma;
    const sx = shakeSq * (Math.random() * 2 - 1) * 16;
    const sy = shakeSq * (Math.random() * 2 - 1) * 12;

    const cosEl = Math.cos(this.elevation);
    const cx = this.target.x + Math.sin(this.azimuth) * cosEl * this.distance + sx;
    const cy = this.target.y + Math.sin(this.elevation) * this.distance + sy;
    const cz = this.target.z + Math.cos(this.azimuth) * cosEl * this.distance;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  setSandboxVisible(visible: boolean): void {
    for (const vis of this.visuals.values()) {
      vis.group.visible = visible;
      vis.trailLine.visible = visible;
    }
    this.dustBelt.visible = visible;
    if (!visible) {
      this.gravityGridMesh.visible = false;
      this.selectionRing.visible = false;
      this.velLines.visible = false;
      this.gravLines.visible = false;
      this.previewLine.visible = false;
      this.dragLine.visible = false;
      this.arrowLine.visible = false;
      this.arrowCone.visible = false;
      this.ghostSphere.visible = false;
      this.impactMarker.visible = false;
    }
  }

  renderSolarFrame(
    realDt: number,
    inCockpit: boolean,
    joystick: { yaw: number; pitch: number },
    rollInput: number,
    boostHeld: boolean,
    orbitTimeScale: number,
  ): CockpitTelemetry {
    this.time += realDt;
    this.skyMat.uniforms.uTime.value = this.time;
    this.starfieldMat.uniforms.uTime.value = this.time;
    this.setSandboxVisible(false);
    this.solar.group.visible = true;

    if (!inCockpit) {
      this.syncCameraTransform(realDt);
    }

    const telemetry = this.solar.stepAndRender(
      realDt,
      this.camera,
      inCockpit,
      joystick,
      rollInput,
      boostHeld,
      orbitTimeScale,
      this.width,
      this.height,
    );

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return telemetry;
  }

  renderFrame(
    realDt: number,
    bodies: Body[],
    overlays: OverlayOptions,
    selectedBodyId: number | null,
    drag: DragVisual3D | null,
  ): ScreenLabel | null {
    this.time += realDt;
    this.solar.group.visible = false;
    this.solar.cockpit.group.visible = false;
    this.setSandboxVisible(true);
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - realDt * 2.2);
    }

    this.syncCameraTransform(realDt);
    this.skyMat.uniforms.uTime.value = this.time;
    this.starfieldMat.uniforms.uTime.value = this.time;
    this.dustBelt.rotation.y = this.time * 0.008;

    // Collect up to 4 luminous light sources (stars + golden accretion glow from singularities!)
    let starCount = 0;
    for (let i = 0; i < bodies.length && starCount < MAX_STARS_LIGHT; i++) {
      const b = bodies[i];
      if (b.kind === 'star') {
        const pal = getStarPalette(b.color);
        this.lightPosArr[starCount].set(b.x, 0, b.y);
        this.lightColArr[starCount].set(pal.light.r, pal.light.g, pal.light.b);
        this.lightIntArr[starCount] = 1.35;
        starCount++;
      } else if (b.kind === 'blackhole') {
        this.lightPosArr[starCount].set(b.x, 14, b.y);
        this.lightColArr[starCount].set(1.0, 0.76, 0.44);
        this.lightIntArr[starCount] = 1.95;
        starCount++;
      }
    }
    if (starCount === 0) {
      this.lightPosArr[0].set(0, 400, 300);
      this.lightColArr[0].set(0.68, 0.78, 0.96);
      this.lightIntArr[0] = 0.85;
      starCount = 1;
    }

    // Update spacetime curvature grid uniforms
    this.gravityGridMesh.visible = overlays.showGrid;
    if (overlays.showGrid) {
      const sorted = [...bodies].sort((a, b) => b.mass - a.mass);
      const mCount = Math.min(MAX_GRAV_MASSES, sorted.length);
      this.gravityGridMat.uniforms.uMassCount.value = mCount;
      for (let i = 0; i < mCount; i++) {
        this.massPosArr[i].set(sorted[i].x, 0, sorted[i].y);
        this.massValArr[i] = sorted[i].mass;
      }
    }

    // Reconcile scene visuals with live physics bodies
    const liveIds = new Set<number>();
    this.camera.getWorldDirection(_camDir);
    _camRight.crossVectors(_camDir, this.camera.up).normalize();
    _camUp.crossVectors(_camRight, _camDir).normalize();

    const maxTrailPts = Math.min(MAX_TRAIL_PTS, TRAIL_LENGTH_BY_MODE[overlays.trailMode]);

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      liveIds.add(b.id);
      let vis = this.visuals.get(b.id);
      if (!vis || vis.kind !== b.kind) {
        if (vis) this.disposeBodyVisual(vis);
        vis = this.createBodyVisual(b);
        this.visuals.set(b.id, vis);
      }

      vis.group.position.set(b.x, 0, b.y);

      if (b.kind === 'blackhole') {
        const billScale = b.radius * 9.8;
        vis.coreMesh.scale.set(billScale, billScale, 1);
        vis.coreMesh.quaternion.copy(this.camera.quaternion);
        vis.coreMat.uniforms.uTime.value = this.time;
        vis.coreMat.uniforms.uFlash.value = b.flash;
        vis.coreMat.uniforms.uCamDir.value.copy(_camDir);
        vis.coreMat.uniforms.uCamRight.value.copy(_camRight);
        vis.coreMat.uniforms.uCamUp.value.copy(_camUp);
      } else if (b.kind === 'star') {
        vis.coreMesh.scale.setScalar(b.radius);
        vis.coreMesh.rotation.y = b.rotation;
        vis.coreMat.uniforms.uTime.value = this.time;
        vis.coreMat.uniforms.uFlash.value = b.flash;
        if (vis.coronaMesh && vis.coronaMat) {
          vis.coronaMesh.scale.setScalar(b.radius * 7.2);
          vis.coronaMesh.quaternion.copy(this.camera.quaternion);
          vis.coronaMat.uniforms.uTime.value = this.time;
        }
      } else {
        vis.coreMesh.scale.setScalar(b.radius);
        vis.coreMesh.rotation.y = b.rotation;
        vis.coreMat.uniforms.uTime.value = this.time;
        vis.coreMat.uniforms.uFlash.value = b.flash;
        vis.coreMat.uniforms.uLightCount.value = starCount;
        vis.coreMat.uniforms.uPlanetPos.value.set(b.x, 0, b.y);
        vis.coreMat.uniforms.uPlanetRadius.value = b.radius;

        if (vis.atmoMesh && vis.atmoMat) {
          vis.atmoMesh.scale.setScalar(b.radius);
          vis.atmoMat.uniforms.uLightPos.value.copy(this.lightPosArr[0]);
          vis.atmoMat.uniforms.uLightColor.value.setRGB(
            this.lightColArr[0].x,
            this.lightColArr[0].y,
            this.lightColArr[0].z,
          );
        }
        if (vis.ringMesh && vis.ringMat) {
          vis.ringMesh.scale.setScalar(b.radius);
          vis.ringMesh.updateMatrixWorld();
          _v3C.set(0, 0, 1).applyQuaternion(vis.ringMesh.quaternion).normalize();
          vis.coreMat.uniforms.uRingNormal.value.copy(_v3C);
          vis.ringMat.uniforms.uPlanetPos.value.set(b.x, 0, b.y);
          vis.ringMat.uniforms.uPlanetRadius.value = b.radius;
          vis.ringMat.uniforms.uLightPos.value.copy(this.lightPosArr[0]);
          vis.ringMat.uniforms.uLightColor.value.setRGB(
            this.lightColArr[0].x,
            this.lightColArr[0].y,
            this.lightColArr[0].z,
          );
        }
        if (vis.tailMesh && vis.tailMat) {
          // Soft volumetric solar-wind comet tail pointing away from primary light source
          const dx = b.x - this.lightPosArr[0].x;
          const dz = b.y - this.lightPosArr[0].z;
          const d = Math.hypot(dx, dz);
          if (d > 10) {
            const len = Math.max(18, Math.min(82, 17500 / d));
            vis.tailMesh.scale.set(b.radius * 2.2, b.radius * 2.2, len);
            vis.tailMesh.lookAt(b.x + dx, 0, b.y + dz);
            vis.tailMat.uniforms.uTime.value = this.time;
            vis.tailMat.uniforms.uIntensity.value = Math.min(0.62, 85 / d);
          }
        }
      }

      // Update 3D tapered orbital trail ribbon
      const tCount = maxTrailPts > 0 ? Math.min(b.trail.count, maxTrailPts) : 0;
      if (tCount < 2) {
        vis.trailLine.visible = false;
      } else {
        vis.trailLine.visible = true;
        _color.set(b.kind === 'blackhole' ? '#f59e0b' : b.color);
        const startOff = (b.trail.head - tCount + b.trail.capacity) % b.trail.capacity;
        for (let k = 0; k < tCount; k++) {
          const rIdx = ((startOff + k) % b.trail.capacity) * 2;
          const tx = k === tCount - 1 ? b.x : b.trail.coords[rIdx];
          const tz = k === tCount - 1 ? b.y : b.trail.coords[rIdx + 1];
          vis.trailPositions[k * 3] = tx;
          vis.trailPositions[k * 3 + 1] = 0;
          vis.trailPositions[k * 3 + 2] = tz;

          const frac = k / Math.max(1, tCount - 1);
          const fade = Math.pow(frac, 1.9);
          vis.trailColors[k * 3] = _color.r * fade;
          vis.trailColors[k * 3 + 1] = _color.g * fade;
          vis.trailColors[k * 3 + 2] = _color.b * fade;
        }
        vis.trailLine.geometry.setDrawRange(0, tCount);
        vis.trailLine.geometry.attributes.position.needsUpdate = true;
        vis.trailLine.geometry.attributes.color.needsUpdate = true;
      }
    }

    for (const [id, vis] of this.visuals.entries()) {
      if (!liveIds.has(id)) {
        this.disposeBodyVisual(vis);
        this.visuals.delete(id);
      }
    }

    // Update selection reticle
    if (selectedBodyId !== null) {
      const sel = bodies.find((b) => b.id === selectedBodyId);
      if (sel) {
        this.selectionRing.visible = true;
        this.selectionRing.position.set(sel.x, 0.5, sel.y);
        this.selectionRing.scale.setScalar(sel.radius * 1.18 + Math.sin(this.time * 4) * 1.2);
      } else {
        this.selectionRing.visible = false;
      }
    } else {
      this.selectionRing.visible = false;
    }

    // Update pooled 3D debris particles
    let debrisDirty = false;
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const p = this.debrisPool[i];
      if (!p.active) continue;
      debrisDirty = true;
      p.life -= realDt;
      if (p.life <= 0) {
        p.active = false;
        this.debrisSize[i] = 0;
        continue;
      }
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      p.z += p.vz * realDt;
      p.vx *= 0.982;
      p.vy *= 0.982;
      p.vz *= 0.982;
      const a = p.life / p.maxLife;
      this.debrisPos[i * 3] = p.x;
      this.debrisPos[i * 3 + 1] = p.y;
      this.debrisPos[i * 3 + 2] = p.z;
      this.debrisCol[i * 3] = p.r * a;
      this.debrisCol[i * 3 + 1] = p.g * a;
      this.debrisCol[i * 3 + 2] = p.b * a;
      this.debrisSize[i] = p.size * a;
    }
    if (debrisDirty) {
      this.debrisGeo.attributes.position.needsUpdate = true;
      this.debrisGeo.attributes.aColor.needsUpdate = true;
      this.debrisGeo.attributes.aSize.needsUpdate = true;
    }

    // Update 3D velocity (cyan) and gravitational pull (amber) vector arrows
    if (overlays.showVectors) {
      const vCount = Math.min(MAX_VECTOR_LINES, bodies.length);
      for (let i = 0; i < vCount; i++) {
        const b = bodies[i];
        const base = i * 6;
        this.velPos[base] = b.x;
        this.velPos[base + 1] = 2;
        this.velPos[base + 2] = b.y;
        this.velPos[base + 3] = b.x + b.vx * 0.42;
        this.velPos[base + 4] = 2;
        this.velPos[base + 5] = b.y + b.vy * 0.42;

        const aMag = Math.hypot(b.ax, b.ay);
        const aLen = aMag > 0.1 ? Math.min(85, Math.sqrt(aMag) * 3.8) : 0;
        const invA = aMag > 0.1 ? aLen / aMag : 0;
        this.gravPos[base] = b.x;
        this.gravPos[base + 1] = 1.5;
        this.gravPos[base + 2] = b.y;
        this.gravPos[base + 3] = b.x + b.ax * invA;
        this.gravPos[base + 4] = 1.5;
        this.gravPos[base + 5] = b.y + b.ay * invA;
      }
      this.velLines.geometry.setDrawRange(0, vCount * 2);
      this.velLines.geometry.attributes.position.needsUpdate = true;
      this.gravLines.geometry.setDrawRange(0, vCount * 2);
      this.gravLines.geometry.attributes.position.needsUpdate = true;
      this.velLines.visible = true;
      this.gravLines.visible = true;
    } else {
      this.velLines.visible = false;
      this.gravLines.visible = false;
    }

    // Update expanding volumetric Gaussian shockwaves
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= realDt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const prog = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - prog, 2.4);
      sw.mesh.scale.setScalar(8 + eased * sw.maxRadius);
      sw.mat.uniforms.uProgress.value = prog;
    }

    // Update 3D drag preview arc & return screen label coordinates
    const label = this.updateDragPreview(drag, overlays.showPreview);

    // Final render (HDR bloom on GPUs, direct ACES Filmic render on software WebGL)
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    return label;
  }

  private updateDragPreview(drag: DragVisual3D | null, showPreview: boolean): ScreenLabel | null {
    if (!drag) {
      this.previewLine.visible = false;
      this.dragLine.visible = false;
      this.arrowLine.visible = false;
      this.arrowCone.visible = false;
      this.ghostSphere.visible = false;
      this.impactMarker.visible = false;
      return null;
    }

    const rMap: Record<BodyKind, number> = {
      moonlet: 4.5,
      rocky: 7.5,
      giant: 13.5,
      star: 23,
      blackhole: 15,
    };
    const r = rMap[drag.kind];

    const state = drag.preview?.orbitState ?? 'free';
    const stateHex =
      state === 'circular'
        ? '#34d399'
        : state === 'impact'
          ? '#f87171'
          : state === 'escape'
            ? '#fbbf24'
            : '#38bdf8';

    this.ghostSphere.visible = true;
    this.ghostSphere.position.set(drag.origin.x, 0, drag.origin.y);
    this.ghostSphere.scale.setScalar(r);
    this.ghostMat.color.set(stateHex);

    // Slingshot pullback cord
    this.dragLine.visible = true;
    this.dragPos[0] = drag.origin.x;
    this.dragPos[1] = 1;
    this.dragPos[2] = drag.origin.y;
    this.dragPos[3] = drag.pointer.x;
    this.dragPos[4] = 1;
    this.dragPos[5] = drag.pointer.y;
    this.dragLine.geometry.attributes.position.needsUpdate = true;

    const vLen = Math.hypot(drag.velocity.x, drag.velocity.y);
    if (vLen > 4) {
      const ax = drag.origin.x + drag.velocity.x * 0.5;
      const az = drag.origin.y + drag.velocity.y * 0.5;
      this.arrowLine.visible = true;
      this.arrowMat.color.set(stateHex);
      this.arrowPos[0] = drag.origin.x;
      this.arrowPos[1] = 1.5;
      this.arrowPos[2] = drag.origin.y;
      this.arrowPos[3] = ax;
      this.arrowPos[4] = 1.5;
      this.arrowPos[5] = az;
      this.arrowLine.geometry.attributes.position.needsUpdate = true;

      this.arrowCone.visible = true;
      this.arrowConeMat.color.set(stateHex);
      this.arrowCone.position.set(ax, 1.5, az);
      this.arrowCone.lookAt(ax + drag.velocity.x, 1.5, az + drag.velocity.y);
    } else {
      this.arrowLine.visible = false;
      this.arrowCone.visible = false;
    }

    if (showPreview && drag.preview && drag.preview.points.length > 1) {
      const pts = drag.preview.points;
      const count = Math.min(PREVIEW_PTS, pts.length);
      this.previewLine.visible = true;
      this.previewMat.color.set(stateHex);
      for (let i = 0; i < count; i++) {
        this.previewPos[i * 3] = pts[i].x;
        this.previewPos[i * 3 + 1] = 1;
        this.previewPos[i * 3 + 2] = pts[i].y;
      }
      this.previewLine.geometry.setDrawRange(0, count);
      this.previewLine.geometry.attributes.position.needsUpdate = true;
      this.previewLine.computeLineDistances();

      if (drag.preview.impactPoint) {
        this.impactMarker.visible = true;
        this.impactMarker.position.set(
          drag.preview.impactPoint.x,
          2,
          drag.preview.impactPoint.y,
        );
      } else {
        this.impactMarker.visible = false;
      }
    } else {
      this.previewLine.visible = false;
      this.impactMarker.visible = false;
    }

    if (vLen > 4) {
      const screen = this.worldToScreen(drag.origin.x, r + 6, drag.origin.y);
      if (screen.visible) {
        const stateLabel =
          state === 'circular'
            ? 'Circular'
            : state === 'impact'
              ? 'Impact'
              : state === 'escape'
                ? 'Escape'
                : state === 'bound'
                  ? 'Bound'
                  : 'Drift';
        return {
          x: screen.x + 18,
          y: screen.y - 16,
          text: `${Math.round(vLen)} u/s · ${stateLabel}`,
          state,
        };
      }
    }
    return null;
  }

  dispose(): void {
    this.clearAllBodies();
    this.sphereHighGeo.dispose();
    this.sphereAtmoGeo.dispose();
    this.asteroidGeo.dispose();
    this.quadGeo.dispose();
    this.ringBaseGeo.dispose();
    this.tailGeo.dispose();
    this.shockwaveGeo.dispose();
    this.skyMat.dispose();
    this.starfieldMat.dispose();
    this.gravityGridMat.dispose();
    this.gravityGridMesh.geometry.dispose();
    this.dustBelt.geometry.dispose();
    (this.dustBelt.material as THREE.Material).dispose();
    this.velLines.geometry.dispose();
    (this.velLines.material as THREE.Material).dispose();
    this.gravLines.geometry.dispose();
    (this.gravLines.material as THREE.Material).dispose();
    this.debrisGeo.dispose();
    this.solar.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
