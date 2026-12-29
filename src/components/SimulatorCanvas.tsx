import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  AphelionSpaceEngine,
  type AppExperienceMode,
  type CameraViewMode,
  type DragVisual3D,
  type ScreenLabel,
} from '../engine/spaceEngine';
import { spaceAudio } from '../sim/audio';
import {
  BASE_FIXED_DT,
  MAX_FRAME_DT,
  MAX_LAUNCH_SPEED,
  clearAllTrails,
  computeAccelerations,
  computeCircularSpeed,
  computeLaunchVelocity,
  computeSystemEnergy,
  createBody,
  findDominantAttractor,
  predictLaunchTrajectory,
  resetBodySequence,
  stepSimulation,
} from '../sim/physics';
import { PRESET_BY_KIND } from '../sim/presets';
import { REAL_SOLAR_SYSTEM } from '../sim/realSolarSystem';
import { SCENARIO_BY_ID } from '../sim/scenarios';
import type {
  Body,
  BodyKind,
  HudSnapshot,
  OverlayOptions,
  SelectedBodyInfo,
  Vec2,
} from '../sim/types';
import type { CockpitTargetOption, CockpitTelemetry } from './CockpitHud';

export interface SimulatorHandle {
  loadScenario: (scenarioId: string) => void;
  resetScenario: () => void;
  clearBodies: () => void;
  undoClear: () => void;
  centerCamera: () => void;
  setCameraMode: (mode: CameraViewMode) => void;
  clearSelection: () => void;
  toggleFollowSelected: () => void;
  deleteSelectedBody: () => void;
  clearTrailsOnly: () => void;
  setJoystick: (yaw: number, pitch: number) => void;
  setThrottle: (val: number) => void;
  selectSolarTarget: (id: string, flyNow?: boolean) => void;
  toggleAutopilot: () => void;
  fullStop: () => void;
  getSolarTargets: () => CockpitTargetOption[];
}

interface SimulatorCanvasProps {
  appMode: AppExperienceMode;
  sandboxTool: 'fling' | 'orbit';
  selectedPreset: BodyKind;
  timeScale: number;
  paused: boolean;
  cameraMode: CameraViewMode;
  overlays: OverlayOptions;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onCockpitTelemetry: (telemetry: CockpitTelemetry) => void;
  onTogglePause: () => void;
  onSelectPreset: (kind: BodyKind) => void;
  onToggleMute: () => void;
  onToggleHudHidden: () => void;
  onCycleMode: () => void;
  onScenarioTrailSuggestion?: (trail: OverlayOptions['trailMode']) => void;
}

function cloneBodySnapshot(b: Body) {
  return {
    name: b.name,
    kind: b.kind,
    x: b.x,
    y: b.y,
    vx: b.vx,
    vy: b.vy,
    mass: b.mass,
    radius: b.radius,
    color: b.color,
    secondaryColor: b.secondaryColor,
    atmosphereColor: b.atmosphereColor,
    hasRing: b.hasRing,
    ringTilt: b.ringTilt,
    ringColor: b.ringColor,
    pinned: b.pinned,
  };
}

const DEFAULT_TARGETS: CockpitTargetOption[] = REAL_SOLAR_SYSTEM
  .filter((p) => p.id !== 'moon')
  .map((p) => ({ id: p.id, name: p.name, color: p.color }));

export const SimulatorCanvas = forwardRef<SimulatorHandle, SimulatorCanvasProps>(
  function SimulatorCanvas(
    {
      appMode,
      sandboxTool,
      selectedPreset,
      timeScale,
      paused,
      cameraMode,
      overlays,
      onHudUpdate,
      onCockpitTelemetry,
      onTogglePause,
      onSelectPreset,
      onToggleMute,
      onToggleHudHidden,
      onCycleMode,
      onScenarioTrailSuggestion,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [dragLabel, setDragLabel] = useState<ScreenLabel | null>(null);

    const propsRef = useRef({
      appMode,
      sandboxTool,
      selectedPreset,
      timeScale,
      paused,
      cameraMode,
      overlays,
      onHudUpdate,
      onCockpitTelemetry,
      onTogglePause,
      onSelectPreset,
      onToggleMute,
      onToggleHudHidden,
      onCycleMode,
      onScenarioTrailSuggestion,
    });
    propsRef.current = {
      appMode,
      sandboxTool,
      selectedPreset,
      timeScale,
      paused,
      cameraMode,
      overlays,
      onHudUpdate,
      onCockpitTelemetry,
      onTogglePause,
      onSelectPreset,
      onToggleMute,
      onToggleHudHidden,
      onCycleMode,
      onScenarioTrailSuggestion,
    };

    const apiRef = useRef<SimulatorHandle | null>(null);

    useImperativeHandle(ref, () => ({
      loadScenario: (id) => apiRef.current?.loadScenario(id),
      resetScenario: () => apiRef.current?.resetScenario(),
      clearBodies: () => apiRef.current?.clearBodies(),
      undoClear: () => apiRef.current?.undoClear(),
      centerCamera: () => apiRef.current?.centerCamera(),
      setCameraMode: (mode) => apiRef.current?.setCameraMode(mode),
      clearSelection: () => apiRef.current?.clearSelection(),
      toggleFollowSelected: () => apiRef.current?.toggleFollowSelected(),
      deleteSelectedBody: () => apiRef.current?.deleteSelectedBody(),
      clearTrailsOnly: () => apiRef.current?.clearTrailsOnly(),
      setJoystick: (y, p) => apiRef.current?.setJoystick(y, p),
      setThrottle: (v) => apiRef.current?.setThrottle(v),
      selectSolarTarget: (id, fly) => apiRef.current?.selectSolarTarget(id, fly),
      toggleAutopilot: () => apiRef.current?.toggleAutopilot(),
      fullStop: () => apiRef.current?.fullStop(),
      getSolarTargets: () => apiRef.current?.getSolarTargets() ?? DEFAULT_TARGETS,
    }));

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      const engine = new AphelionSpaceEngine(mount);
      const canvas = engine.renderer.domElement;
      canvas.setAttribute('data-testid', 'orbital-canvas');
      canvas.setAttribute(
        'aria-label',
        'Interactive 3D space simulator viewport. Fly with the cockpit joystick and warp throttle, or switch to Sandbox to fling planets.',
      );
      canvas.className = 'block h-full w-full cursor-crosshair touch-none';

      let bodies: Body[] = [];
      let clearedBackup: ReturnType<typeof cloneBodySnapshot>[] | null = null;
      let activeScenarioId = 'solar-waltz';
      let simTime = 0;
      let collisionCount = 0;
      let selectedBodyId: number | null = null;
      let followingBodyId: number | null = null;
      let lastEventText: string | null = null;
      let lastEventSeq = 0;
      let prevMode: AppExperienceMode = propsRef.current.appMode;

      // Cockpit flight inputs (virtual joystick + keyboard)
      const joystickState = { yaw: 0, pitch: 0 };
      const keysDown = new Set<string>();

      // Input tracking
      const activePointers = new Map<number, { x: number; y: number }>();
      let dragOriginScreen: Vec2 | null = null;
      let dragState: DragVisual3D | null = null;
      let orbitDrag: { lastX: number; lastY: number; isPan: boolean } | null = null;
      let pinchLastDist: number | null = null;
      let pinchLastCenter: Vec2 | null = null;
      let lastPreviewRefresh = 0;

      const scenarioBaseDistance = (id: string): number => {
        const spec = SCENARIO_BY_ID[id];
        const z = spec?.recommendedZoom ?? 0.9;
        const base = 840 / Math.max(0.55, z);
        const w = Math.max(1, mount.clientWidth || window.innerWidth);
        const h = Math.max(1, mount.clientHeight || window.innerHeight);
        const aspect = w / h;
        if (aspect < 1.0) {
          return base * Math.min(2.15, 1.08 / Math.max(0.45, aspect));
        }
        return base;
      };

      const solarBaseDistance = (): number => {
        const w = Math.max(1, mount.clientWidth || window.innerWidth);
        const h = Math.max(1, mount.clientHeight || window.innerHeight);
        const aspect = w / h;
        const base = 980;
        return aspect < 1 ? base * Math.min(2.1, 1.08 / Math.max(0.45, aspect)) : base;
      };

      const buildSelectedInfo = (): SelectedBodyInfo | null => {
        if (selectedBodyId === null) return null;
        const body = bodies.find((b) => b.id === selectedBodyId);
        if (!body) return null;
        const speed = Math.hypot(body.vx, body.vy);
        const primary = findDominantAttractor(bodies, body.x, body.y, body.id);
        let distanceToPrimary: number | null = null;
        let primaryName: string | null = null;
        let orbitState: SelectedBodyInfo['orbitState'] = 'primary';

        if (primary && primary.mass > body.mass * 1.15) {
          distanceToPrimary = Math.hypot(body.x - primary.x, body.y - primary.y);
          primaryName = primary.name;
          const vCirc = computeCircularSpeed(primary, body.x, body.y);
          const relSpeed = Math.hypot(body.vx - primary.vx, body.vy - primary.vy);
          orbitState = relSpeed < vCirc * Math.SQRT2 ? 'bound' : 'escape';
        }

        return {
          id: body.id,
          name: body.name,
          kind: body.kind,
          mass: body.mass,
          radius: body.radius,
          speed,
          color: body.kind === 'blackhole' ? '#f59e0b' : body.color,
          distanceToPrimary,
          primaryName,
          orbitState,
          following: followingBodyId === body.id,
        };
      };

      const pushHud = () => {
        const { paused: isPaused, timeScale: ts } = propsRef.current;
        document.body.dataset.bodies = String(bodies.length);
        document.body.dataset.state = isPaused ? 'paused' : 'running';
        propsRef.current.onHudUpdate({
          bodyCount: bodies.length,
          simTime,
          collisionCount,
          paused: isPaused,
          timeScale: ts,
          activeScenarioId,
          selectedBody: buildSelectedInfo(),
          canUndoClear: clearedBackup !== null && clearedBackup.length > 0,
          systemEnergy: bodies.length > 1 ? computeSystemEnergy(bodies) : 0,
          lastEventText,
          lastEventSeq,
        });
      };

      const notifyEvent = (text: string) => {
        lastEventText = text;
        lastEventSeq += 1;
      };

      const loadScenario = (scenarioId: string) => {
        const spec = SCENARIO_BY_ID[scenarioId] ?? SCENARIO_BY_ID['solar-waltz'];
        activeScenarioId = spec.id;
        resetBodySequence();
        engine.clearAllBodies();
        engine.clearEffects();
        bodies = spec.build().map((s) => createBody(s));
        computeAccelerations(bodies);
        simTime = 0;
        collisionCount = 0;
        selectedBodyId = null;
        followingBodyId = null;
        clearedBackup = null;
        dragState = null;
        setDragLabel(null);

        const warmupSteps = 160;
        for (let i = 0; i < warmupSteps; i++) {
          stepSimulation(bodies, BASE_FIXED_DT, { recordTrails: true, trailMinDist: 3.5 });
        }

        if (propsRef.current.appMode === 'sandbox') {
          engine.resetCamera(scenarioBaseDistance(spec.id), propsRef.current.cameraMode);
          engine.snapCamera();
        }

        if (spec.recommendedTrail && propsRef.current.onScenarioTrailSuggestion) {
          propsRef.current.onScenarioTrailSuggestion(spec.recommendedTrail);
        }
        notifyEvent(`Loaded ${spec.label}`);
        pushHud();
      };

      const clearBodies = () => {
        if (bodies.length > 0) {
          clearedBackup = bodies.map(cloneBodySnapshot);
        }
        bodies = [];
        selectedBodyId = null;
        followingBodyId = null;
        collisionCount = 0;
        simTime = 0;
        dragState = null;
        setDragLabel(null);
        engine.clearAllBodies();
        engine.clearEffects();
        spaceAudio.playClear();
        notifyEvent('Canvas cleared — click-drag anywhere to launch bodies');
        pushHud();
      };

      const undoClear = () => {
        if (!clearedBackup || clearedBackup.length === 0) return;
        resetBodySequence();
        engine.clearAllBodies();
        bodies = clearedBackup.map((s) => createBody(s));
        computeAccelerations(bodies);
        clearedBackup = null;
        notifyEvent(`Restored ${bodies.length} bodies`);
        pushHud();
      };

      const centerCamera = () => {
        followingBodyId = null;
        if (propsRef.current.appMode === 'cockpit') {
          engine.solar.placeShipNearTarget(engine.solar.getTargetId(), false);
        } else if (propsRef.current.appMode === 'solar') {
          engine.resetCamera(solarBaseDistance(), propsRef.current.cameraMode);
        } else {
          engine.resetCamera(scenarioBaseDistance(activeScenarioId), propsRef.current.cameraMode);
        }
        pushHud();
      };

      const setCameraMode = (mode: CameraViewMode) => {
        const dist =
          propsRef.current.appMode === 'solar'
            ? solarBaseDistance()
            : scenarioBaseDistance(activeScenarioId);
        engine.setCameraPreset(mode, dist);
      };

      const api: SimulatorHandle = {
        loadScenario,
        resetScenario: () => {
          if (propsRef.current.appMode === 'cockpit') {
            engine.solar.placeShipNearTarget(engine.solar.getTargetId(), false);
          } else if (propsRef.current.appMode === 'solar') {
            engine.resetCamera(solarBaseDistance(), propsRef.current.cameraMode);
          } else {
            loadScenario(activeScenarioId);
          }
        },
        clearBodies,
        undoClear,
        centerCamera,
        setCameraMode,
        clearSelection: () => {
          selectedBodyId = null;
          followingBodyId = null;
          pushHud();
        },
        toggleFollowSelected: () => {
          if (selectedBodyId === null) return;
          followingBodyId = followingBodyId === selectedBodyId ? null : selectedBodyId;
          pushHud();
        },
        deleteSelectedBody: () => {
          if (selectedBodyId === null) return;
          const idx = bodies.findIndex((b) => b.id === selectedBodyId);
          if (idx >= 0) {
            const removed = bodies[idx];
            bodies.splice(idx, 1);
            if (followingBodyId === selectedBodyId) followingBodyId = null;
            selectedBodyId = null;
            computeAccelerations(bodies);
            notifyEvent(`Removed ${removed.name}`);
            pushHud();
          }
        },
        clearTrailsOnly: () => {
          clearAllTrails(bodies);
          notifyEvent('Trails cleared');
          pushHud();
        },
        setJoystick: (yaw, pitch) => {
          joystickState.yaw = yaw;
          joystickState.pitch = pitch;
        },
        setThrottle: (val) => {
          engine.solar.setThrottle(val);
        },
        selectSolarTarget: (id, flyNow = false) => {
          if (flyNow) {
            engine.solar.placeShipNearTarget(id, false);
            return;
          }
          if (propsRef.current.appMode === 'cockpit') {
            engine.solar.setTarget(id, true);
          } else {
            const node = engine.solar.nodeById.get(id);
            if (node) {
              engine.setFollowTarget(node.worldPos.x, node.worldPos.z);
              engine.solar.setTarget(id, false);
            }
          }
        },
        toggleAutopilot: () => {
          engine.solar.toggleAutopilot();
        },
        fullStop: () => {
          engine.solar.fullStop();
        },
        getSolarTargets: () => engine.solar.getTargets(),
      };
      apiRef.current = api;

      const updatePreview = (force = false) => {
        if (!dragState) return;
        const now = performance.now();
        if (!force && now - lastPreviewRefresh < 28) return;
        lastPreviewRefresh = now;
        dragState.velocity = computeLaunchVelocity(dragState.origin, dragState.pointer);
        if (propsRef.current.overlays.showPreview) {
          dragState.preview = predictLaunchTrajectory(
            bodies,
            dragState.origin,
            dragState.velocity,
            dragState.kind,
          );
        } else {
          dragState.preview = null;
        }
      };

      const hitTestBody = (world: Vec2): Body | null => {
        for (let i = bodies.length - 1; i >= 0; i--) {
          const b = bodies[i];
          const hitRadius = Math.max(b.radius * 1.45, 18);
          const dx = world.x - b.x;
          const dy = world.y - b.y;
          if (dx * dx + dy * dy <= hitRadius * hitRadius) {
            return b;
          }
        }
        return null;
      };

      const handlePointerDown = (e: PointerEvent) => {
        spaceAudio.unlock();
        const mode = propsRef.current.appMode;

        // Cockpit direct drag looks around smoothly
        if (mode === 'cockpit') {
          orbitDrag = { lastX: e.clientX, lastY: e.clientY, isPan: false };
          canvas.setPointerCapture(e.pointerId);
          return;
        }

        // Solar System mode always uses effortless 1-finger / left-click orbit!
        // Sandbox also uses easy left-click orbit when tool === 'orbit'!
        if (
          mode === 'solar' ||
          propsRef.current.sandboxTool === 'orbit' ||
          e.button === 2 ||
          e.shiftKey
        ) {
          orbitDrag = { lastX: e.clientX, lastY: e.clientY, isPan: e.altKey };
          canvas.setPointerCapture(e.pointerId);
          return;
        }
        if (e.button === 1) {
          orbitDrag = { lastX: e.clientX, lastY: e.clientY, isPan: true };
          followingBodyId = null;
          canvas.setPointerCapture(e.pointerId);
          return;
        }

        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        canvas.setPointerCapture(e.pointerId);

        if (activePointers.size === 2) {
          dragState = null;
          dragOriginScreen = null;
          setDragLabel(null);
          const pts = Array.from(activePointers.values());
          pinchLastDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          pinchLastCenter = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
          return;
        }

        if (activePointers.size === 1) {
          const world = engine.screenToWorld(e.clientX, e.clientY);
          dragOriginScreen = { x: e.clientX, y: e.clientY };
          dragState = {
            origin: world,
            pointer: world,
            velocity: { x: 0, y: 0 },
            kind: propsRef.current.selectedPreset,
            preview: null,
          };
        }
      };

      const handlePointerMove = (e: PointerEvent) => {
        if (orbitDrag) {
          const dx = e.clientX - orbitDrag.lastX;
          const dy = e.clientY - orbitDrag.lastY;
          orbitDrag.lastX = e.clientX;
          orbitDrag.lastY = e.clientY;
          if (propsRef.current.appMode === 'cockpit') {
            joystickState.yaw = Math.max(-1, Math.min(1, -dx * 0.04));
            joystickState.pitch = Math.max(-1, Math.min(1, -dy * 0.04));
          } else if (orbitDrag.isPan) {
            followingBodyId = null;
            engine.panBy(dx, dy);
          } else {
            engine.orbitBy(dx * 0.006, dy * 0.0055);
          }
          return;
        }

        if (activePointers.has(e.pointerId)) {
          activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (activePointers.size === 2) {
          const pts = Array.from(activePointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const center = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
          if (pinchLastDist && pinchLastDist > 10 && dist > 10) {
            engine.zoomBy(pinchLastDist / dist);
          }
          if (pinchLastCenter) {
            engine.orbitBy((center.x - pinchLastCenter.x) * 0.005, (center.y - pinchLastCenter.y) * 0.004);
          }
          pinchLastDist = dist;
          pinchLastCenter = center;
          return;
        }

        if (dragState) {
          dragState.pointer = engine.screenToWorld(e.clientX, e.clientY);
          updatePreview(false);
        }
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (orbitDrag) {
          if (propsRef.current.appMode === 'cockpit') {
            joystickState.yaw = 0;
            joystickState.pitch = 0;
          }
          orbitDrag = null;
          return;
        }

        activePointers.delete(e.pointerId);
        if (activePointers.size < 2) {
          pinchLastDist = null;
          pinchLastCenter = null;
        }

        if (!dragState || !dragOriginScreen) return;
        const movePx = Math.hypot(e.clientX - dragOriginScreen.x, e.clientY - dragOriginScreen.y);

        if (movePx < 6) {
          const hit = hitTestBody(dragState.origin);
          if (hit) {
            selectedBodyId = hit.id;
            dragState = null;
            dragOriginScreen = null;
            setDragLabel(null);
            pushHud();
            return;
          }
          if (selectedBodyId !== null) {
            selectedBodyId = null;
            followingBodyId = null;
            dragState = null;
            dragOriginScreen = null;
            setDragLabel(null);
            pushHud();
            return;
          }
        }

        const vel = computeLaunchVelocity(
          dragState.origin,
          engine.screenToWorld(e.clientX, e.clientY),
        );
        const kind = dragState.kind;
        const newBody = createBody({
          name: '',
          kind,
          x: dragState.origin.x,
          y: dragState.origin.y,
          vx: vel.x,
          vy: vel.y,
        });

        bodies.push(newBody);
        computeAccelerations(bodies);
        clearedBackup = null;

        const speed = Math.hypot(vel.x, vel.y);
        spaceAudio.playLaunch(kind, speed / MAX_LAUNCH_SPEED);
        engine.spawnShockwave(
          newBody.x,
          newBody.y,
          newBody.radius * 3.8,
          kind === 'blackhole' ? '#f59e0b' : newBody.color,
        );

        notifyEvent(`Launched ${PRESET_BY_KIND[kind].label} (${Math.round(speed)} u/s)`);

        dragState = null;
        dragOriginScreen = null;
        setDragLabel(null);
        pushHud();
      };

      const handlePointerCancel = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        orbitDrag = null;
        dragState = null;
        dragOriginScreen = null;
        pinchLastDist = null;
        pinchLastCenter = null;
        joystickState.yaw = 0;
        joystickState.pitch = 0;
        setDragLabel(null);
      };

      const handleWheel = (e: WheelEvent) => {
        e.preventDefault();
        if (propsRef.current.appMode === 'cockpit') {
          const cur = engine.solar;
          cur.setThrottle(Math.max(0, Math.min(1, (e.deltaY < 0 ? 0.06 : -0.06) + lastThrottle)));
        } else {
          engine.zoomBy(e.deltaY < 0 ? 0.89 : 1.12);
        }
      };

      const handleDoubleClick = () => centerCamera();
      const handleContextMenu = (e: MouseEvent) => e.preventDefault();

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        keysDown.add(e.key.toLowerCase());
        if (e.code === 'Space') {
          e.preventDefault();
          propsRef.current.onTogglePause();
        } else if (e.key === '1') {
          propsRef.current.onSelectPreset('moonlet');
        } else if (e.key === '2') {
          propsRef.current.onSelectPreset('rocky');
        } else if (e.key === '3') {
          propsRef.current.onSelectPreset('giant');
        } else if (e.key === '4') {
          propsRef.current.onSelectPreset('star');
        } else if (e.key === '5') {
          propsRef.current.onSelectPreset('blackhole');
        } else if (e.key === 'r' || e.key === 'R') {
          api.resetScenario();
        } else if (e.key === 'c' || e.key === 'C') {
          centerCamera();
        } else if (e.key === 'v' || e.key === 'V') {
          propsRef.current.onCycleMode();
        } else if (e.key === 'f' || e.key === 'F') {
          engine.solar.toggleAutopilot();
        } else if (e.key === 'x' || e.key === 'X') {
          engine.solar.fullStop();
        } else if (e.key === 'm' || e.key === 'M') {
          propsRef.current.onToggleMute();
        } else if (e.key === 'h' || e.key === 'H') {
          propsRef.current.onToggleHudHidden();
        } else if (e.key === 'Escape') {
          selectedBodyId = null;
          followingBodyId = null;
          dragState = null;
          setDragLabel(null);
          pushHud();
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBodyId !== null) {
          api.deleteSelectedBody();
        }
      };

      const handleKeyUp = (e: KeyboardEvent) => {
        keysDown.delete(e.key.toLowerCase());
      };

      const handleBlur = () => {
        activePointers.clear();
        keysDown.clear();
        dragState = null;
        dragOriginScreen = null;
        orbitDrag = null;
        joystickState.yaw = 0;
        joystickState.pitch = 0;
        setDragLabel(null);
      };

      const handleResize = () => {
        const w = Math.max(1, mount.clientWidth || window.innerWidth);
        const h = Math.max(1, mount.clientHeight || window.innerHeight);
        engine.resize(w, h);
      };

      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(mount);
      window.addEventListener('resize', handleResize);

      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerCancel);
      canvas.addEventListener('wheel', handleWheel, { passive: false });
      canvas.addEventListener('dblclick', handleDoubleClick);
      canvas.addEventListener('contextmenu', handleContextMenu);
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('blur', handleBlur);

      loadScenario('solar-waltz');

      let frameId = 0;
      let disposed = false;
      let lastFrameMs = performance.now();
      let accumulator = 0;
      let lastHudPushMs = 0;
      let lastTelemetryPushMs = 0;
      let lastLabelText = '';
      let lastThrottle = 0;

      const afterDraw = (cb: () => void) => {
        const gl = engine.renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const nowMs = performance.now();
        const rawDt = (nowMs - lastFrameMs) / 1000;
        lastFrameMs = nowMs;
        const realDt = Math.min(MAX_FRAME_DT, Math.max(0.001, rawDt));

        const { appMode: mode, paused: isPaused, timeScale: ts, overlays: ov } = propsRef.current;

        // Smooth camera snap whenever switching experience modes
        if (mode !== prevMode) {
          prevMode = mode;
          setDragLabel(null);
          dragState = null;
          if (mode === 'solar') {
            engine.resetCamera(solarBaseDistance(), propsRef.current.cameraMode);
            engine.snapCamera();
          } else if (mode === 'sandbox') {
            engine.resetCamera(scenarioBaseDistance(activeScenarioId), propsRef.current.cameraMode);
            engine.snapCamera();
          } else if (mode === 'cockpit') {
            engine.solar.placeShipNearTarget(engine.solar.getTargetId(), false);
          }
        }

        if (mode === 'cockpit' || mode === 'solar') {
          // Combine virtual joystick + keyboard WASD/Arrows
          const keyYaw =
            (keysDown.has('d') || keysDown.has('arrowright') ? 1 : 0) -
            (keysDown.has('a') || keysDown.has('arrowleft') ? 1 : 0);
          const keyPitch =
            (keysDown.has('s') || keysDown.has('arrowdown') ? 1 : 0) -
            (keysDown.has('w') || keysDown.has('arrowup') ? 1 : 0);
          const rollInput =
            (keysDown.has('q') ? 1 : 0) - (keysDown.has('e') ? 1 : 0);
          const boostHeld = keysDown.has('shift');

          const effJoy = {
            yaw: Math.max(-1, Math.min(1, joystickState.yaw + keyYaw)),
            pitch: Math.max(-1, Math.min(1, joystickState.pitch + keyPitch)),
          };

          const telemetry = engine.renderSolarFrame(
            realDt,
            mode === 'cockpit',
            effJoy,
            rollInput,
            boostHeld,
            isPaused ? 0 : ts,
          );
          lastThrottle = telemetry.throttle;

          if (nowMs - lastTelemetryPushMs > 60) {
            lastTelemetryPushMs = nowMs;
            propsRef.current.onCockpitTelemetry(telemetry);
          }
        } else {
          if (!isPaused && bodies.length > 0) {
            accumulator += realDt * ts;
            let steps = 0;
            const maxSteps = 18;
            while (accumulator >= BASE_FIXED_DT && steps < maxSteps) {
              const res = stepSimulation(bodies, BASE_FIXED_DT, {
                recordTrails: ov.trailMode !== 'off',
                trailMinDist: 3.2,
              });
              simTime += BASE_FIXED_DT;
              accumulator -= BASE_FIXED_DT;
              steps++;

              if (res.collisions.length > 0) {
                for (const hit of res.collisions) {
                  collisionCount += 1;
                  const burstCount = hit.involvedBlackHole
                    ? 42
                    : Math.min(34, 14 + Math.sqrt(hit.massDestroyed));
                  const speedScale = hit.involvedBlackHole
                    ? 185
                    : 98 + Math.min(100, Math.sqrt(hit.energy) * 0.14);
                  engine.spawnBurst(
                    hit.x,
                    hit.y,
                    hit.vx,
                    hit.vy,
                    hit.colorA,
                    hit.colorB,
                    burstCount,
                    speedScale,
                    hit.involvedBlackHole,
                  );
                  engine.spawnShockwave(
                    hit.x,
                    hit.y,
                    hit.mergedRadius * (hit.involvedBlackHole ? 7.5 : 5.0),
                    hit.involvedBlackHole ? '#f59e0b' : hit.colorB,
                  );
                  engine.addShake(
                    hit.involvedBlackHole ? 0.56 : Math.min(0.45, 0.14 + hit.massDestroyed / 850),
                  );
                  spaceAudio.playCollision(hit.energy, hit.involvedBlackHole);
                  notifyEvent(hit.involvedBlackHole ? 'Singularity absorbed mass' : 'Planetary merger');
                }
                if (selectedBodyId !== null && !bodies.some((b) => b.id === selectedBodyId)) {
                  selectedBodyId = null;
                }
                if (followingBodyId !== null && !bodies.some((b) => b.id === followingBodyId)) {
                  followingBodyId = null;
                }
              }
            }
            if (steps >= maxSteps) accumulator = 0;

            if (dragState && ov.showPreview && nowMs - lastPreviewRefresh > 90) {
              updatePreview(true);
            }
          }

          if (followingBodyId !== null) {
            const target = bodies.find((b) => b.id === followingBodyId);
            if (target) engine.setFollowTarget(target.x, target.y);
          }

          const label = engine.renderFrame(realDt, bodies, ov, selectedBodyId, dragState);
          const labelKey = label ? `${label.text}|${Math.round(label.x)}|${Math.round(label.y)}` : '';
          if (labelKey !== lastLabelText) {
            lastLabelText = labelKey;
            setDragLabel(label);
          }
        }

        if (nowMs - lastHudPushMs > 120) {
          lastHudPushMs = nowMs;
          pushHud();
        }

        if (engine.isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      frameId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        window.removeEventListener('resize', handleResize);
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointermove', handlePointerMove);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerCancel);
        canvas.removeEventListener('wheel', handleWheel);
        canvas.removeEventListener('dblclick', handleDoubleClick);
        canvas.removeEventListener('contextmenu', handleContextMenu);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('blur', handleBlur);
        engine.dispose();
      };
    }, []);

    return (
      <>
        <div ref={mountRef} className="absolute inset-0 h-full w-full overflow-hidden" />
        {dragLabel && appMode === 'sandbox' && (
          <div
            style={{
              transform: `translate(${Math.round(dragLabel.x)}px, ${Math.round(dragLabel.y)}px)`,
            }}
            className={`pointer-events-none fixed left-0 top-0 z-30 rounded border px-2 py-0.5 font-mono-tabular text-[11px] font-semibold shadow-lg ${
              dragLabel.state === 'circular'
                ? 'border-emerald-400/50 bg-[#051410]/90 text-emerald-300'
                : dragLabel.state === 'impact'
                  ? 'border-rose-400/50 bg-[#1a090c]/90 text-rose-300'
                  : dragLabel.state === 'escape'
                    ? 'border-amber-400/50 bg-[#1a1306]/90 text-amber-300'
                    : 'border-sky-400/50 bg-[#07111e]/90 text-sky-200'
            }`}
          >
            {dragLabel.text}
          </div>
        )}
      </>
    );
  },
);
