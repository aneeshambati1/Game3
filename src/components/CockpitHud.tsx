import { Navigation, OctagonX } from 'lucide-react';
import {
  SI_C,
  formatDuration,
  formatRealDistance,
  formatRealSpeed,
  lorentzGamma,
} from '../sim/realSolarSystem';
import { FlightJoystick } from './FlightJoystick';

export interface CockpitTelemetry {
  speedMs: number;
  beta: number;
  throttle: number; // 0..1 mapped non-linearly from 0 -> 0.99 c
  targetId: string;
  targetName: string;
  distanceMeters: number;
  autopilot: boolean;
  reticle: {
    x: number;
    y: number;
    inFront: boolean;
    onScreen: boolean;
    edgeAngle: number;
  } | null;
}

export interface CockpitTargetOption {
  id: string;
  name: string;
  color: string;
}

interface CockpitHudProps {
  telemetry: CockpitTelemetry;
  targets: CockpitTargetOption[];
  onJoystickChange: (yaw: number, pitch: number) => void;
  onThrottleChange: (val: number) => void;
  onSelectTarget: (id: string) => void;
  onToggleAutopilot: () => void;
  onFullStop: () => void;
}

const SPEED_PRESETS = [
  { label: '10k km/h', throttle: 0.08 },
  { label: '0.05c', throttle: 0.42 },
  { label: '0.5c', throttle: 0.78 },
  { label: '0.99c', throttle: 1.0 },
];

export function CockpitHud({
  telemetry,
  targets,
  onJoystickChange,
  onThrottleChange,
  onSelectTarget,
  onToggleAutopilot,
  onFullStop,
}: CockpitHudProps) {
  const gamma = lorentzGamma(telemetry.speedMs);
  const etaSeconds =
    telemetry.speedMs > 50 ? telemetry.distanceMeters / telemetry.speedMs : Infinity;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Live Projected Holographic Target Reticle */}
      {telemetry.reticle && telemetry.reticle.onScreen && (
        <div
          style={{
            transform: `translate(${Math.round(telemetry.reticle.x)}px, ${Math.round(telemetry.reticle.y)}px)`,
          }}
          className="pointer-events-none fixed left-0 top-0 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative flex h-11 w-11 items-center justify-center">
            <div
              className={`h-8 w-8 rotate-45 rounded-sm border ${
                telemetry.autopilot ? 'border-emerald-300/90' : 'border-sky-300/75'
              }`}
            />
            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-center">
              <div className="font-mono-tabular text-[10px] font-semibold tracking-wider text-sky-200 drop-shadow">
                {telemetry.targetName.toUpperCase()} · {formatRealDistance(telemetry.distanceMeters)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Off-Screen Direction Chevron when target is behind/side */}
      {telemetry.reticle && !telemetry.reticle.onScreen && (
        <div
          style={{
            left: '50%',
            top: '48%',
            transform: `translate(-50%, -50%) rotate(${telemetry.reticle.edgeAngle}rad) translateX(135px)`,
          }}
          className="pointer-events-none fixed flex items-center"
        >
          <div className="h-0 w-0 border-y-[6px] border-l-[10px] border-y-transparent border-l-amber-300/90 drop-shadow" />
        </div>
      )}

      {/* Faint Center Flight Bore-Sight Crosshair */}
      <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-45">
        <div className="relative h-6 w-6">
          <div className="absolute left-1/2 top-0 h-1.5 w-px -translate-x-1/2 bg-sky-200" />
          <div className="absolute bottom-0 left-1/2 h-1.5 w-px -translate-x-1/2 bg-sky-200" />
          <div className="absolute left-0 top-1/2 h-px w-1.5 -translate-y-1/2 bg-sky-200" />
          <div className="absolute right-0 top-1/2 h-px w-1.5 -translate-y-1/2 bg-sky-200" />
          <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-200" />
        </div>
      </div>

      {/* Bottom Panoramic Cockpit Instrument Brow */}
      <div className="fixed inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 sm:p-5">
        {/* Left: Virtual Flight Joystick */}
        <div className="pointer-events-auto">
          <FlightJoystick onChange={onJoystickChange} />
        </div>

        {/* Center: Compact Glass Telemetry & Destination Selector */}
        <div className="pointer-events-auto hidden max-w-[660px] flex-1 flex-col items-center gap-2 md:flex">
          <div className="flex flex-wrap items-center justify-center gap-1 rounded-md border border-slate-700/65 bg-[#060b14]/82 px-2 py-1">
            {targets.map((t) => {
              const active = t.id === telemetry.targetId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTarget(t.id)}
                  className={`flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-sky-500/25 text-sky-100 border border-sky-400/60'
                      : 'border border-transparent text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: t.color }}
                    aria-hidden="true"
                  />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </div>

          <div className="font-mono-tabular flex items-center gap-4 rounded-md border border-slate-700/60 bg-[#060b14]/80 px-4 py-1.5 text-[11px]">
            <div>
              <span className="text-slate-500">SPD </span>
              <span className="font-semibold text-sky-200">{formatRealSpeed(telemetry.speedMs)}</span>
            </div>
            <div>
              <span className="text-slate-500">γ </span>
              <span className={gamma > 1.2 ? 'font-semibold text-amber-300' : 'text-slate-200'}>
                {gamma.toFixed(3)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">DST </span>
              <span className="text-slate-100">{formatRealDistance(telemetry.distanceMeters)}</span>
            </div>
            <div>
              <span className="text-slate-500">ETA </span>
              <span className="text-slate-200">{formatDuration(etaSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={onToggleAutopilot}
              className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                telemetry.autopilot
                  ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200'
                  : 'border-sky-400/50 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
              }`}
            >
              <Navigation className="h-3 w-3" />
              <span>{telemetry.autopilot ? 'Cruising' : 'Auto-Fly'}</span>
            </button>
          </div>
          <p className="text-[10px] text-slate-400/80">
            Steer with Joystick or WASD/Arrows · F Auto-Fly · X Full Stop · V Exit Cockpit · Light speed c = {(SI_C / 1000).toLocaleString()} km/s
          </p>
        </div>

        {/* Right: Relativistic Throttle Control (0 -> 0.99 c) */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 rounded-lg border border-slate-700/65 bg-[#060b14]/82 p-2.5 sm:p-3">
          <div className="font-mono-tabular flex w-full items-baseline justify-between gap-3">
            <span className="text-[10px] tracking-widest text-slate-400 uppercase">Warp</span>
            <span className="text-xs font-semibold text-sky-200">
              {formatRealSpeed(telemetry.speedMs)}
            </span>
          </div>
          <input
            type="range"
            aria-label="Relativistic warp throttle"
            min={0}
            max={1}
            step={0.01}
            value={telemetry.throttle}
            onChange={(e) => onThrottleChange(parseFloat(e.target.value))}
            className="orbit-slider w-32 sm:w-40"
          />
          <div className="flex w-full items-center justify-between gap-1">
            {SPEED_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onThrottleChange(p.throttle)}
                className={`rounded px-1.5 py-0.5 font-mono-tabular text-[9px] transition-colors ${
                  Math.abs(telemetry.throttle - p.throttle) < 0.05
                    ? 'bg-sky-500/30 text-sky-100'
                    : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex w-full items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleAutopilot}
              className={`flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold md:hidden ${
                telemetry.autopilot
                  ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200'
                  : 'border-sky-400/50 bg-sky-500/20 text-sky-100'
              }`}
            >
              <Navigation className="h-3 w-3" />
              <span>{telemetry.autopilot ? 'Cruising' : `Fly → ${telemetry.targetName}`}</span>
            </button>
            <button
              type="button"
              onClick={onFullStop}
              className="flex h-7 items-center justify-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-2 text-[10px] font-medium text-rose-200 hover:bg-rose-500/25"
            >
              <OctagonX className="h-3 w-3" />
              <span>Stop</span>
            </button>
          </div>
          {/* Mobile target scroller right above throttle */}
          <div className="flex w-40 items-center gap-1 overflow-x-auto pb-0.5 md:hidden">
            {targets.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTarget(t.id)}
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  t.id === telemetry.targetId
                    ? 'bg-sky-500/30 text-sky-100'
                    : 'bg-slate-800/70 text-slate-300'
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
