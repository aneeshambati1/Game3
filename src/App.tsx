import { useCallback, useMemo, useRef, useState } from 'react';
import { Rocket } from 'lucide-react';
import { CockpitHud, type CockpitTelemetry } from './components/CockpitHud';
import { ControlDock } from './components/ControlDock';
import { InspectorCard } from './components/InspectorCard';
import { SimulatorCanvas, type SimulatorHandle } from './components/SimulatorCanvas';
import { TopHud } from './components/TopHud';
import type { AppExperienceMode, CameraViewMode } from './engine/spaceEngine';
import { spaceAudio } from './sim/audio';
import {
  REAL_SOLAR_SYSTEM,
  SI_AU,
  SOLAR_MASS_KG,
  formatRealDistance,
  formatRealSpeed,
  visVivaSpeedMs,
} from './sim/realSolarSystem';
import type { BodyKind, HudSnapshot, OverlayOptions, TrailMode } from './sim/types';

const INITIAL_HUD: HudSnapshot = {
  bodyCount: 6,
  simTime: 0,
  collisionCount: 0,
  paused: false,
  timeScale: 1,
  activeScenarioId: 'solar-waltz',
  selectedBody: null,
  canUndoClear: false,
  systemEnergy: 0,
  lastEventText: null,
  lastEventSeq: 0,
};

const INITIAL_TELEMETRY: CockpitTelemetry = {
  speedMs: 0,
  beta: 0,
  throttle: 0,
  targetId: 'earth',
  targetName: 'Earth',
  distanceMeters: 13_400_000,
  autopilot: false,
  reticle: null,
};

export default function App() {
  const simRef = useRef<SimulatorHandle | null>(null);
  const [appMode, setAppMode] = useState<AppExperienceMode>('cockpit');
  const [sandboxTool, setSandboxTool] = useState<'fling' | 'orbit'>('fling');
  const [selectedPreset, setSelectedPreset] = useState<BodyKind>('rocky');
  const [timeScale, setTimeScale] = useState<number>(1);
  const [paused, setPaused] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('cinematic');
  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [solarFocusId, setSolarFocusId] = useState<string>('earth');
  const [telemetry, setTelemetry] = useState<CockpitTelemetry>(INITIAL_TELEMETRY);
  const [overlays, setOverlays] = useState<OverlayOptions>({
    showPreview: true,
    showVectors: false,
    showGrid: false, // Clean cinematic space by default; grid available as optional toggle
    trailMode: 'medium',
  });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  const solarTargets = useMemo(
    () =>
      REAL_SOLAR_SYSTEM.filter((p) => p.id !== 'moon').map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
      })),
    [],
  );

  const focusedPlanet = useMemo(
    () => REAL_SOLAR_SYSTEM.find((p) => p.id === solarFocusId) ?? REAL_SOLAR_SYSTEM[3],
    [solarFocusId],
  );

  const handleTogglePause = useCallback(() => setPaused((prev) => !prev), []);

  const handleToggleMute = useCallback(() => {
    spaceAudio.unlock();
    setMuted(spaceAudio.toggleMute());
  }, []);

  const handleCycleMode = useCallback(() => {
    setAppMode((prev) => (prev === 'cockpit' ? 'solar' : prev === 'solar' ? 'sandbox' : 'cockpit'));
  }, []);

  const handleToggleCameraMode = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraViewMode = prev === 'cinematic' ? 'topdown' : 'cinematic';
      simRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleToggleHudHidden = useCallback(() => setHudHidden((prev) => !prev), []);

  const handleTrailModeChange = useCallback((mode: TrailMode) => {
    setOverlays((prev) => ({ ...prev, trailMode: mode }));
    if (mode === 'off') simRef.current?.clearTrailsOnly();
  }, []);

  const handleToggleOverlay = useCallback((key: 'showPreview' | 'showVectors' | 'showGrid') => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleScenarioTrailSuggestion = useCallback((trail: TrailMode) => {
    setOverlays((prev) => (prev.trailMode === 'off' ? prev : { ...prev, trailMode: trail }));
  }, []);

  const handleLoadScenario = useCallback((id: string) => {
    simRef.current?.loadScenario(id);
    setPaused(false);
  }, []);

  const handleJoystickChange = useCallback((yaw: number, pitch: number) => {
    simRef.current?.setJoystick(yaw, pitch);
  }, []);

  const handleThrottleChange = useCallback((val: number) => {
    simRef.current?.setThrottle(val);
  }, []);

  const handleSelectCockpitTarget = useCallback((id: string) => {
    setSolarFocusId(id);
    simRef.current?.selectSolarTarget(id, false);
  }, []);

  const handleBoardAtPlanet = useCallback((id: string) => {
    setSolarFocusId(id);
    simRef.current?.selectSolarTarget(id, true);
    setAppMode('cockpit');
  }, []);

  const meanSpeedMs = focusedPlanet.semiMajorAxisAU > 0
    ? visVivaSpeedMs(
        SOLAR_MASS_KG,
        focusedPlanet.semiMajorAxisAU * SI_AU,
        focusedPlanet.semiMajorAxisAU * SI_AU,
      )
    : 0;

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#020408]">
      <SimulatorCanvas
        ref={simRef}
        appMode={appMode}
        sandboxTool={sandboxTool}
        selectedPreset={selectedPreset}
        timeScale={timeScale}
        paused={paused}
        cameraMode={cameraMode}
        overlays={overlays}
        onHudUpdate={setHud}
        onCockpitTelemetry={setTelemetry}
        onTogglePause={handleTogglePause}
        onSelectPreset={setSelectedPreset}
        onToggleMute={handleToggleMute}
        onToggleHudHidden={handleToggleHudHidden}
        onCycleMode={handleCycleMode}
        onScenarioTrailSuggestion={handleScenarioTrailSuggestion}
      />

      <TopHud
        appMode={appMode}
        onChangeMode={setAppMode}
        hud={hud}
        muted={muted}
        cameraMode={cameraMode}
        hudHidden={hudHidden}
        onTogglePause={handleTogglePause}
        onReset={() => {
          simRef.current?.resetScenario();
          setPaused(false);
        }}
        onToggleMute={handleToggleMute}
        onCenterCamera={() => simRef.current?.centerCamera()}
        onToggleCameraMode={handleToggleCameraMode}
        onToggleHudHidden={handleToggleHudHidden}
      />

      {/* Mode 1: Wide-Window Spaceship Cockpit */}
      {appMode === 'cockpit' && !hudHidden && (
        <CockpitHud
          telemetry={telemetry}
          targets={solarTargets}
          onJoystickChange={handleJoystickChange}
          onThrottleChange={handleThrottleChange}
          onSelectTarget={handleSelectCockpitTarget}
          onToggleAutopilot={() => simRef.current?.toggleAutopilot()}
          onFullStop={() => simRef.current?.fullStop()}
        />
      )}

      {/* Mode 2: Real NASA JPL Solar System Overview Bar */}
      {appMode === 'solar' && !hudHidden && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-4">
          <div className="pointer-events-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700/75 bg-[#080d17]/90 px-3 py-2 shadow-2xl">
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: focusedPlanet.color }}
                />
                <span className="font-display text-sm font-semibold text-slate-100">
                  {focusedPlanet.name}
                </span>
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  R = {focusedPlanet.radiusKm.toLocaleString()} km
                </span>
              </div>
              <div className="font-mono-tabular mt-0.5 flex flex-wrap gap-x-3 text-[11px] text-slate-300">
                <span>
                  <span className="text-slate-500">m </span>
                  {focusedPlanet.massKg.toExponential(2)} kg
                </span>
                {focusedPlanet.semiMajorAxisAU > 0 && (
                  <>
                    <span>
                      <span className="text-slate-500">a </span>
                      {formatRealDistance(focusedPlanet.semiMajorAxisAU * SI_AU)}
                    </span>
                    <span>
                      <span className="text-slate-500">v </span>
                      {formatRealSpeed(meanSpeedMs)}
                    </span>
                    <span>
                      <span className="text-slate-500">inc </span>
                      {focusedPlanet.inclinationDeg.toFixed(2)}°
                    </span>
                    <span>
                      <span className="text-slate-500">e </span>
                      {focusedPlanet.eccentricity.toFixed(4)}
                    </span>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleBoardAtPlanet(focusedPlanet.id)}
              className="flex h-8 items-center gap-1.5 rounded-md border border-sky-400/60 bg-sky-500/22 px-3 text-xs font-medium text-sky-100 transition-colors hover:bg-sky-500/32 whitespace-nowrap"
            >
              <Rocket className="h-3.5 w-3.5" />
              <span>Fly Here</span>
            </button>
          </div>

          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-700/70 bg-[#080d17]/90 px-2 py-1.5">
            {solarTargets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSolarFocusId(t.id);
                  simRef.current?.selectSolarTarget(t.id, false);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  solarFocusId === t.id
                    ? 'bg-sky-500/25 text-sky-100 border border-sky-400/60'
                    : 'border border-transparent text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                <span>{t.name}</span>
              </button>
            ))}
          </div>
          <p className="hidden text-[11px] text-slate-400/80 sm:block">
            Drag to orbit 3D Solar System · Scroll to zoom · NASA JPL SI orbital mechanics (vis-viva, eccentricity &amp; inclination)
          </p>
        </div>
      )}

      {/* Mode 3: N-Body Sandbox Inspector & Control Dock */}
      {appMode === 'sandbox' && hud.selectedBody && !hudHidden && (
        <InspectorCard
          body={hud.selectedBody}
          onToggleFollow={() => simRef.current?.toggleFollowSelected()}
          onDelete={() => simRef.current?.deleteSelectedBody()}
          onClose={() => simRef.current?.clearSelection()}
        />
      )}

      {appMode === 'sandbox' && hud.bodyCount === 0 && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center px-6 text-center">
          <p className="font-display text-lg font-medium tracking-wide text-slate-200">
            Empty space
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Click and drag anywhere to fling a {selectedPreset === 'blackhole' ? 'singularity' : selectedPreset}, or pick a scenario below.
          </p>
        </div>
      )}

      {appMode === 'sandbox' && !hudHidden && (
        <ControlDock
          sandboxTool={sandboxTool}
          onChangeSandboxTool={setSandboxTool}
          selectedPreset={selectedPreset}
          onSelectPreset={setSelectedPreset}
          timeScale={timeScale}
          onTimeScaleChange={setTimeScale}
          overlays={overlays}
          onTrailModeChange={handleTrailModeChange}
          onToggleOverlay={handleToggleOverlay}
          activeScenarioId={hud.activeScenarioId}
          onLoadScenario={handleLoadScenario}
          onClear={() => simRef.current?.clearBodies()}
          canUndoClear={hud.canUndoClear}
          onUndoClear={() => simRef.current?.undoClear()}
        />
      )}
    </main>
  );
}
