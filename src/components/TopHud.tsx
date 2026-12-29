import {
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Globe,
  Orbit,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppExperienceMode, CameraViewMode } from '../engine/spaceEngine';
import type { HudSnapshot } from '../sim/types';

interface TopHudProps {
  appMode: AppExperienceMode;
  onChangeMode: (mode: AppExperienceMode) => void;
  hud: HudSnapshot;
  muted: boolean;
  cameraMode: CameraViewMode;
  hudHidden: boolean;
  onTogglePause: () => void;
  onReset: () => void;
  onToggleMute: () => void;
  onCenterCamera: () => void;
  onToggleCameraMode: () => void;
  onToggleHudHidden: () => void;
}

const MODE_TABS: Array<{ id: AppExperienceMode; label: string; short: string; Icon: typeof Rocket }> = [
  { id: 'cockpit', label: 'Cockpit', short: 'Ship', Icon: Rocket },
  { id: 'solar', label: 'Solar System', short: 'Solar', Icon: Globe },
  { id: 'sandbox', label: 'Sandbox', short: 'Lab', Icon: Orbit },
];

export function TopHud({
  appMode,
  onChangeMode,
  hud,
  muted,
  cameraMode,
  hudHidden,
  onTogglePause,
  onReset,
  onToggleMute,
  onCenterCamera,
  onToggleCameraMode,
  onToggleHudHidden,
}: TopHudProps) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-2.5 sm:gap-4 sm:p-4">
      {/* Left: Brand Wordmark + Mode Switcher */}
      <div className="pointer-events-auto flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display text-base font-semibold tracking-wider text-slate-50 sm:text-lg whitespace-nowrap leading-none">
            APHELION
          </h1>
          {appMode === 'sandbox' ? (
            <div className="font-mono-tabular flex items-center gap-x-1.5 whitespace-nowrap text-[10px] text-slate-300/90 sm:text-[11px]">
              <span data-testid="body-count">
                <span className="font-medium text-slate-100">{hud.bodyCount}</span>{' '}
                <span className="text-slate-400">bodies</span>
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>
                <span className="text-slate-400">T+</span>
                <span className="text-slate-100">{hud.simTime.toFixed(1)}s</span>
              </span>
              {hud.collisionCount > 0 && (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span data-testid="collision-count" className="text-amber-300">
                    {hud.collisionCount} {hud.collisionCount === 1 ? 'merger' : 'mergers'}
                  </span>
                </>
              )}
            </div>
          ) : (
            <span className="font-mono-tabular text-[10px] text-slate-400 whitespace-nowrap">
              {appMode === 'cockpit' ? 'Relativistic Flight Bridge' : 'Real SI Solar System'}
            </span>
          )}
        </div>

        {/* Crisp Mode Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Simulation view mode"
          className="flex items-center rounded-md border border-slate-700/75 bg-[#080d17]/88 p-0.5"
        >
          {MODE_TABS.map(({ id, label, short, Icon }) => {
            const active = appMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={(e) => {
                  onChangeMode(id);
                  e.currentTarget.blur();
                }}
                className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium whitespace-nowrap transition-colors sm:h-8 sm:px-2.5 sm:text-xs ${
                  active
                    ? 'bg-sky-500/25 text-sky-100 border border-sky-400/60'
                    : 'border border-transparent text-slate-300 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Compact Utility Controls */}
      <div className="pointer-events-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        {appMode !== 'cockpit' && (
          <button
            type="button"
            onClick={(e) => {
              onToggleCameraMode();
              e.currentTarget.blur();
            }}
            aria-label={`Switch camera angle (currently ${cameraMode})`}
            title={cameraMode === 'cinematic' ? 'Switch to Top-Down view' : 'Switch to 3D Cinematic view'}
            className="flex h-8 w-8 items-center justify-center gap-1.5 rounded-md border border-slate-700/75 bg-[#090e18]/88 text-xs font-medium text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-200 sm:h-9 sm:w-auto sm:px-2.5 whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5 text-sky-300" />
            <span className="hidden md:inline">
              {cameraMode === 'cinematic' ? 'Cinematic' : 'Top-Down'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            onTogglePause();
            e.currentTarget.blur();
          }}
          aria-label={hud.paused ? 'Resume simulation' : 'Pause simulation'}
          title={hud.paused ? 'Resume (Space)' : 'Pause (Space)'}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/75 bg-[#090e18]/88 text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-200 sm:h-9 sm:w-9"
        >
          {hud.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={(e) => {
            onReset();
            e.currentTarget.blur();
          }}
          aria-label="Reset view"
          title="Reset (R)"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/75 bg-[#090e18]/88 text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-200 sm:h-9 sm:w-9"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            onCenterCamera();
            e.currentTarget.blur();
          }}
          aria-label="Center camera"
          title="Center view (C)"
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/75 bg-[#090e18]/88 text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-200 sm:h-9 sm:w-9"
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            onToggleMute();
            e.currentTarget.blur();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          title={muted ? 'Unmute (M)' : 'Mute (M)'}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/75 bg-[#090e18]/88 text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-200 sm:h-9 sm:w-9"
        >
          {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={(e) => {
            onToggleHudHidden();
            e.currentTarget.blur();
          }}
          aria-label={hudHidden ? 'Show controls' : 'Hide controls'}
          title={hudHidden ? 'Show controls (H)' : 'Hide controls (H)'}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/75 bg-[#090e18]/88 text-slate-200 transition-colors hover:border-sky-400/60 hover:text-sky-200 sm:h-9 sm:w-9"
        >
          {hudHidden ? <Eye className="h-3.5 w-3.5 text-sky-300" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
