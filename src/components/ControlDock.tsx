import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Grid,
  Hand,
  MousePointer2,
  MoveUpRight,
  Orbit,
  Trash2,
  Undo2,
} from 'lucide-react';
import { MASS_PRESETS, TIME_SCALE_STEPS, TRAIL_MODE_OPTIONS } from '../sim/presets';
import { SCENARIOS } from '../sim/scenarios';
import type { BodyKind, OverlayOptions, TrailMode } from '../sim/types';

interface ControlDockProps {
  sandboxTool: 'fling' | 'orbit';
  onChangeSandboxTool: (tool: 'fling' | 'orbit') => void;
  selectedPreset: BodyKind;
  onSelectPreset: (kind: BodyKind) => void;
  timeScale: number;
  onTimeScaleChange: (scale: number) => void;
  overlays: OverlayOptions;
  onTrailModeChange: (mode: TrailMode) => void;
  onToggleOverlay: (key: 'showPreview' | 'showVectors' | 'showGrid') => void;
  activeScenarioId: string;
  onLoadScenario: (id: string) => void;
  onClear: () => void;
  canUndoClear: boolean;
  onUndoClear: () => void;
}

function PresetGlyph({ kind, color }: { kind: BodyKind; color: string }) {
  if (kind === 'blackhole') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="10" ry="3.8" transform="rotate(-16 12 12)" fill="none" stroke="#f59e0b" strokeWidth="1.8" />
        <circle cx="12" cy="12" r="5" fill="#05080f" stroke="#fdba74" strokeWidth="1.4" />
      </svg>
    );
  }
  if (kind === 'star') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" fill="rgba(255, 190, 82, 0.25)" />
        <circle cx="12" cy="12" r="6" fill={color} />
      </svg>
    );
  }
  if (kind === 'giant') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-18 12 12)" fill="none" stroke="rgba(235, 206, 164, 0.75)" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="5.6" fill={color} />
      </svg>
    );
  }
  if (kind === 'rocky') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="4.8" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="3" fill={color} />
    </svg>
  );
}

export function ControlDock({
  sandboxTool,
  onChangeSandboxTool,
  selectedPreset,
  onSelectPreset,
  timeScale,
  onTimeScaleChange,
  overlays,
  onTrailModeChange,
  onToggleOverlay,
  activeScenarioId,
  onLoadScenario,
  onClear,
  canUndoClear,
  onUndoClear,
}: ControlDockProps) {
  const [scenariosOpen, setScenariosOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const activeScenario = SCENARIOS.find((s) => s.id === activeScenarioId) ?? SCENARIOS[0];

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center p-2.5 sm:p-4">
      {/* Scenarios Popover */}
      {scenariosOpen && (
        <div
          role="menu"
          aria-label="Orbital scenarios"
          className="pointer-events-auto mb-2 w-full max-w-md rounded-lg border border-slate-700/80 bg-[#0b101b]/95 p-2 shadow-2xl"
        >
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {SCENARIOS.map((sc) => {
              const isActive = sc.id === activeScenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onLoadScenario(sc.id);
                    setScenariosOpen(false);
                  }}
                  className={`flex flex-col items-start rounded-md px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    isActive
                      ? 'bg-sky-500/18 text-sky-100 border border-sky-400/40'
                      : 'border border-transparent text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <span className="text-xs font-semibold whitespace-nowrap">{sc.label}</span>
                  <span className="mt-0.5 text-[11px] leading-snug text-slate-400">
                    {sc.shortDesc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Dock Surface — crisp flat observatory console, zero backdrop-blur */}
      <div className="pointer-events-auto w-full max-w-[1410px] rounded-lg border border-slate-700/75 bg-[#0b101b]/92 px-2 py-2 shadow-2xl sm:px-2.5 sm:py-2">
        <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap lg:gap-2">
          {/* 0. Left-Drag Tool Toggle (desktop inline) */}
          <div
            role="group"
            aria-label="Drag tool"
            className="hidden shrink-0 items-center rounded-md border border-slate-800 bg-slate-900/90 p-0.5 lg:flex"
          >
            <button
              type="button"
              onClick={() => onChangeSandboxTool('fling')}
              aria-pressed={sandboxTool === 'fling'}
              title="Left-drag spawns & flings bodies"
              className={`flex h-8 items-center gap-1 rounded px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                sandboxTool === 'fling'
                  ? 'bg-sky-500/25 text-sky-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <MousePointer2 className="h-3.5 w-3.5" />
              <span>Fling</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSandboxTool('orbit')}
              aria-pressed={sandboxTool === 'orbit'}
              title="Left-drag orbits the 3D camera"
              className={`flex h-8 items-center gap-1 rounded px-2 text-[11px] font-medium whitespace-nowrap transition-colors ${
                sandboxTool === 'orbit'
                  ? 'bg-sky-500/25 text-sky-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              <span>Orbit</span>
            </button>
          </div>

          {/* 1. Mass Presets — all 5 fit cleanly without clipping on mobile & desktop */}
          <div
            role="group"
            aria-label="Mass presets"
            className="grid w-full grid-cols-5 gap-1 sm:flex sm:w-auto sm:shrink-0 sm:items-center"
          >
            {MASS_PRESETS.map((preset) => {
              const active = selectedPreset === preset.id;
              const shortLabel =
                preset.id === 'blackhole'
                  ? 'Hole'
                  : preset.id === 'giant'
                    ? 'Giant'
                    : preset.id === 'moonlet'
                      ? 'Moon'
                      : preset.label;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={(e) => {
                    onSelectPreset(preset.id);
                    e.currentTarget.blur();
                  }}
                  aria-pressed={active}
                  title={`${preset.label} (${preset.keyHint}) — ${preset.description}`}
                  className={`flex h-9 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border px-1 text-[10px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:flex-row sm:gap-1.5 sm:px-2 sm:text-xs ${
                    active
                      ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                      : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-slate-100'
                  }`}
                >
                  <PresetGlyph kind={preset.id} color={preset.color} />
                  <span className="sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile expand + tool row */}
          <div className="flex w-full items-center justify-between gap-1.5 lg:hidden">
            <div className="flex items-center gap-1">
              <div
                role="group"
                aria-label="Drag tool"
                className="flex items-center rounded-md border border-slate-800 bg-slate-900/90 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => onChangeSandboxTool('fling')}
                  aria-pressed={sandboxTool === 'fling'}
                  className={`flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium whitespace-nowrap ${
                    sandboxTool === 'fling' ? 'bg-sky-500/25 text-sky-100' : 'text-slate-400'
                  }`}
                >
                  <MousePointer2 className="h-3 w-3" />
                  <span>Fling</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSandboxTool('orbit')}
                  aria-pressed={sandboxTool === 'orbit'}
                  className={`flex h-7 items-center gap-1 rounded px-1.5 text-[11px] font-medium whitespace-nowrap ${
                    sandboxTool === 'orbit' ? 'bg-sky-500/25 text-sky-100' : 'text-slate-400'
                  }`}
                >
                  <Hand className="h-3 w-3" />
                  <span>Orbit</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMobileExpanded((v) => !v)}
                aria-expanded={mobileExpanded}
                aria-label="Toggle simulation controls"
                className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-700/70 bg-slate-800/60 px-2 text-[11px] font-medium text-slate-200"
              >
                <span>{mobileExpanded ? 'Less' : 'More'}</span>
                {mobileExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setScenariosOpen((v) => !v)}
                aria-expanded={scenariosOpen}
                aria-haspopup="menu"
                className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/70 px-2 text-[11px] font-medium text-slate-100 whitespace-nowrap"
              >
                <Orbit className="h-3 w-3 text-sky-300" />
                <span className="max-w-[78px] truncate">{activeScenario.label}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  onClear();
                  e.currentTarget.blur();
                }}
                aria-label="Clear all bodies"
                className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/12 px-2 text-[11px] font-medium text-rose-200 whitespace-nowrap"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Desktop vertical divider */}
          <div className="hidden h-6 w-px shrink-0 bg-slate-700/60 lg:block" aria-hidden="true" />

          {/* Secondary Controls Row (always visible on lg+, collapsible on mobile) */}
          <div
            className={`${
              mobileExpanded ? 'flex' : 'hidden'
            } w-full flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2 lg:flex lg:w-auto lg:shrink-0 lg:flex-nowrap lg:border-t-0 lg:pt-0 lg:gap-2`}
          >
            {/* 2. Trail Rendering */}
            <div className="flex items-center gap-1" role="group" aria-label="Trail length">
              <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">Trails</span>
              <div className="flex items-center rounded-md border border-slate-800 bg-slate-900/90 p-0.5">
                {TRAIL_MODE_OPTIONS.map((opt) => {
                  const active = overlays.trailMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={(e) => {
                        onTrailModeChange(opt.id);
                        e.currentTarget.blur();
                      }}
                      aria-pressed={active}
                      className={`rounded px-1.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? 'bg-sky-500/25 text-sky-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Time Scale Slider */}
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="time-scale-slider"
                className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
              >
                Speed
              </label>
              <input
                id="time-scale-slider"
                type="range"
                min={0.1}
                max={4}
                step={0.05}
                value={timeScale}
                onChange={(e) => onTimeScaleChange(parseFloat(e.target.value))}
                className="orbit-slider w-20 sm:w-22"
              />
              <span
                data-testid="time-scale-readout"
                className="font-mono-tabular w-8 text-right text-[11px] font-medium text-sky-300"
              >
                {timeScale.toFixed(1)}×
              </span>
              <div className="hidden items-center gap-0.5 2xl:flex">
                {TIME_SCALE_STEPS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => onTimeScaleChange(step)}
                    className={`rounded px-1 py-0.5 font-mono-tabular text-[10px] transition-colors ${
                      Math.abs(timeScale - step) < 0.08
                        ? 'bg-sky-500/20 text-sky-200'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    {step}×
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Overlay Toggles */}
            <div className="flex items-center gap-1" role="group" aria-label="Visual guides">
              <button
                type="button"
                onClick={(e) => {
                  onToggleOverlay('showPreview');
                  e.currentTarget.blur();
                }}
                aria-pressed={overlays.showPreview}
                title="Toggle trajectory preview"
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  overlays.showPreview
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  onToggleOverlay('showVectors');
                  e.currentTarget.blur();
                }}
                aria-pressed={overlays.showVectors}
                title="Toggle velocity and gravity vectors"
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  overlays.showVectors
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <MoveUpRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  onToggleOverlay('showGrid');
                  e.currentTarget.blur();
                }}
                aria-pressed={overlays.showGrid}
                title="Toggle polar reference grid"
                className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                  overlays.showGrid
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 5. Scenario Selector (desktop inline; mobile uses header row) */}
            <button
              type="button"
              onClick={() => setScenariosOpen((v) => !v)}
              aria-expanded={scenariosOpen}
              aria-haspopup="menu"
              className="hidden h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/70 px-2.5 text-xs font-medium text-slate-100 whitespace-nowrap transition-colors hover:border-sky-400/50 hover:text-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 lg:flex"
            >
              <Orbit className="h-3.5 w-3.5 text-sky-300" />
              <span>{activeScenario.label}</span>
              <ChevronUp className={`h-3.5 w-3.5 text-slate-400 transition-transform ${scenariosOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* 6. Clear / Undo Button */}
            <div className="flex items-center gap-1">
              {canUndoClear && (
                <button
                  type="button"
                  onClick={onUndoClear}
                  aria-label="Undo clear"
                  title="Restore cleared bodies"
                  className="flex h-9 items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 text-xs font-medium text-sky-200 whitespace-nowrap transition-colors hover:bg-sky-500/25"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Undo</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  onClear();
                  e.currentTarget.blur();
                }}
                aria-label="Clear all bodies"
                className="hidden h-9 shrink-0 items-center gap-1.5 rounded-md border border-rose-500/35 bg-rose-500/12 px-2.5 text-xs font-medium text-rose-200 whitespace-nowrap transition-colors hover:border-rose-400/60 hover:bg-rose-500/22 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 lg:flex"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet one-line control hint on desktop */}
      <p className="mt-1.5 hidden text-[11px] text-slate-400/80 sm:block">
        Toggle Fling / Orbit · Right-drag or Shift-drag orbits 3D view · Scroll to zoom · Click body to inspect · V switch Cockpit / Solar / Sandbox · Space pause · H hide UI
      </p>
    </div>
  );
}
