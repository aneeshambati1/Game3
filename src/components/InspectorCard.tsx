import { Crosshair, Trash2, X } from 'lucide-react';
import { PRESET_BY_KIND } from '../sim/presets';
import type { SelectedBodyInfo } from '../sim/types';

interface InspectorCardProps {
  body: SelectedBodyInfo;
  onToggleFollow: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function InspectorCard({
  body,
  onToggleFollow,
  onDelete,
  onClose,
}: InspectorCardProps) {
  const preset = PRESET_BY_KIND[body.kind];

  return (
    <div
      role="region"
      aria-label={`Inspector for ${body.name}`}
      className="pointer-events-auto fixed left-3 top-20 z-20 w-56 rounded-lg border border-slate-700/80 bg-[#0b101b]/94 p-3 shadow-xl sm:left-5 sm:top-24"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: body.color }}
              aria-hidden="true"
            />
            <h2 className="truncate text-sm font-semibold text-slate-100">{body.name}</h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {preset.label} ·{' '}
            {body.orbitState === 'primary'
              ? 'Attractor'
              : body.orbitState === 'bound'
                ? 'Bound orbit'
                : 'Escape trajectory'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <dl className="font-mono-tabular mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-800 pt-2.5 text-xs">
        <div>
          <dt className="text-[10px] text-slate-500">Mass</dt>
          <dd className="text-slate-100">{body.mass.toFixed(body.mass < 10 ? 1 : 0)}</dd>
        </div>
        <div>
          <dt className="text-[10px] text-slate-500">Speed</dt>
          <dd className="text-slate-100">{body.speed.toFixed(1)} u/s</dd>
        </div>
        {body.distanceToPrimary !== null && body.primaryName && (
          <div className="col-span-2">
            <dt className="text-[10px] text-slate-500">Distance to {body.primaryName}</dt>
            <dd className="text-slate-100">{body.distanceToPrimary.toFixed(0)} u</dd>
          </div>
        )}
      </dl>

      <div className="mt-3 flex items-center gap-1.5 border-t border-slate-800 pt-2.5">
        <button
          type="button"
          onClick={onToggleFollow}
          aria-pressed={body.following}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            body.following
              ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
              : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:border-slate-600'
          }`}
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>{body.following ? 'Following' : 'Follow'}</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete ${body.name}`}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-rose-500/35 bg-rose-500/12 text-rose-200 transition-colors hover:bg-rose-500/25"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
