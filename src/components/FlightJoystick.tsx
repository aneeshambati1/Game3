import { useCallback, useRef, useState } from 'react';

interface FlightJoystickProps {
  onChange: (yaw: number, pitch: number) => void;
}

/**
 * Tactile virtual flight joystick for mobile touch & desktop mouse steering
 * inside the panoramic spacecraft cockpit. Spring-returns smoothly to center.
 */
export function FlightJoystick({ onChange }: FlightJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const MAX_RADIUS = 38;

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_RADIUS) {
        const s = MAX_RADIUS / dist;
        dx *= s;
        dy *= s;
      }
      const nx = dx / MAX_RADIUS;
      const ny = dy / MAX_RADIUS;
      const dz = 0.08;
      const outX = Math.abs(nx) < dz ? 0 : (nx - Math.sign(nx) * dz) / (1 - dz);
      const outY = Math.abs(ny) < dz ? 0 : (ny - Math.sign(ny) * dz) / (1 - dz);
      setKnob({ x: dx, y: dy, active: true });
      onChange(outX, outY);
    },
    [onChange],
  );

  const release = useCallback(() => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  }, [onChange]);

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={baseRef}
        role="application"
        aria-label="Flight steering joystick"
        onPointerDown={(e) => {
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          release();
        }}
        onPointerCancel={release}
        className={`relative flex h-28 w-28 touch-none items-center justify-center rounded-full border transition-colors ${
          knob.active
            ? 'border-sky-400/70 bg-[#081222]/80'
            : 'border-slate-500/40 bg-[#060c16]/65'
        }`}
      >
        {/* Crosshair ticks */}
        <div className="pointer-events-none absolute inset-x-3 h-px bg-slate-500/25" />
        <div className="pointer-events-none absolute inset-y-3 w-px bg-slate-500/25" />
        <div className="pointer-events-none absolute h-12 w-12 rounded-full border border-slate-500/20" />

        {/* Spring-centered joystick knob */}
        <div
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            transition: knob.active ? 'none' : 'transform 140ms ease-out',
          }}
          className={`pointer-events-none h-11 w-11 rounded-full border shadow-lg ${
            knob.active
              ? 'border-sky-300 bg-sky-500/40'
              : 'border-slate-400/60 bg-slate-700/70'
          }`}
        >
          <div className="flex h-full w-full items-center justify-center">
            <div className={`h-2 w-2 rounded-full ${knob.active ? 'bg-sky-200' : 'bg-slate-300/70'}`} />
          </div>
        </div>
      </div>
      <span className="font-mono-tabular text-[10px] tracking-widest text-slate-400/90 uppercase">
        Steer
      </span>
    </div>
  );
}
