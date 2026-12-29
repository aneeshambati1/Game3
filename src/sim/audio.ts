import type { BodyKind } from './types';

/**
 * Lightweight procedural Web Audio synthesizer for launches, slingshots,
 * and momentum-conserving collisions. Zero external audio assets required.
 */
class SpaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private lastCollisionMs = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.32;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playLaunch(kind: BodyKind, speedRatio: number): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const baseFreq: Record<BodyKind, number> = {
      moonlet: 540,
      rocky: 320,
      giant: 185,
      star: 118,
      blackhole: 68,
    };

    const freq = baseFreq[kind] * (0.9 + Math.min(1, speedRatio) * 0.35);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = kind === 'blackhole' ? 'sawtooth' : kind === 'moonlet' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq * 0.45), now + 0.24);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(kind === 'blackhole' ? 420 : 1400, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playCollision(energy: number, involvedBlackHole: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastCollisionMs < 55) return;
    this.lastCollisionMs = nowMs;

    const now = this.ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.18, Math.log10(1 + energy / 1500) / 2.2));
    const rootFreq = involvedBlackHole ? 58 : 135 - intensity * 48;

    // Sub-bass resonant thud
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = involvedBlackHole ? 'sawtooth' : 'sine';
    sub.frequency.setValueAtTime(rootFreq * 1.4, now);
    sub.frequency.exponentialRampToValueAtTime(Math.max(28, rootFreq * 0.42), now + 0.42);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(involvedBlackHole ? 320 : 580, now);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.01);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + (involvedBlackHole ? 0.65 : 0.42));

    sub.connect(lp);
    lp.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + (involvedBlackHole ? 0.68 : 0.45));

    // Subtle crystalline shimmer on higher-energy impacts
    if (intensity > 0.35) {
      const shimmer = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      shimmer.type = 'triangle';
      const chimeFreq = involvedBlackHole ? 240 : 480 + intensity * 260;
      shimmer.frequency.setValueAtTime(chimeFreq, now);
      shimmer.frequency.exponentialRampToValueAtTime(chimeFreq * 1.18, now + 0.16);
      sGain.gain.setValueAtTime(0.001, now);
      sGain.gain.linearRampToValueAtTime(0.08 * intensity, now + 0.015);
      sGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);

      shimmer.connect(sGain);
      sGain.connect(this.masterGain);
      shimmer.start(now);
      shimmer.stop(now + 0.3);
    }
  }

  playClear(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }
}

export const spaceAudio = new SpaceAudioEngine();
