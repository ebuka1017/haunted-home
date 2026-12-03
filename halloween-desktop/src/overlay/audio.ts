export type SoundName = "shot" | "thud" | "zap" | "fire" | "holy" | "death" | "sting" | "fizzle" | "drip" | "whoosh" | "flutter";

/**
 * Synthesised sound effects (Web Audio). No audio files are bundled or loaded, so the app
 * stays fully offline and there is nothing to validate. Does nothing when muted.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  enabled = true;
  volume = 0.6;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.min(1, Math.max(0, volume));
  }

  private ensure(): AudioContext | null {
    if (!this.enabled || this.volume <= 0) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    return this.ctx;
  }

  private noise(ctx: AudioContext, seconds: number): AudioBufferSourceNode {
    const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }

  private shape(g: GainNode, t: number, attack: number, peak: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private tone(ctx: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this.shape(g, t, 0.01, peak, dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private burst(ctx: AudioContext, out: AudioNode, kind: BiquadFilterType, freq: number, t: number, dur: number, peak: number, q = 1, endFreq?: number): void {
    const n = this.noise(ctx, dur + 0.05);
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    f.type = kind;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    f.Q.value = q;
    this.shape(g, t, 0.008, peak, dur);
    n.connect(f).connect(g).connect(out);
    n.start(t);
    n.stop(t + dur + 0.05);
  }

  play(name: SoundName): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = this.volume;
    out.connect(ctx.destination);
    switch (name) {
      case "shot":
        this.burst(ctx, out, "bandpass", 1800, t, 0.12, 0.9, 0.8);
        this.tone(ctx, out, "sine", 320, 55, t, 0.16, 0.8);
        break;
      case "thud":
        this.tone(ctx, out, "sine", 130, 38, t, 0.28, 1);
        this.burst(ctx, out, "lowpass", 400, t, 0.1, 0.6);
        break;
      case "zap":
        this.tone(ctx, out, "sawtooth", 160, 2200, t, 0.28, 0.35);
        this.burst(ctx, out, "highpass", 3000, t, 0.3, 0.45);
        break;
      case "fire":
        this.burst(ctx, out, "lowpass", 1200, t, 0.55, 0.9, 0.7, 500);
        break;
      case "holy":
        this.tone(ctx, out, "sine", 880, 880, t, 0.7, 0.3);
        this.tone(ctx, out, "sine", 1320, 1320, t + 0.04, 0.6, 0.22);
        this.tone(ctx, out, "triangle", 1760, 1760, t + 0.08, 0.5, 0.12);
        break;
      case "death":
        this.burst(ctx, out, "lowpass", 500, t, 0.2, 0.5);
        this.tone(ctx, out, "sine", 110, 45, t, 0.25, 0.5);
        break;
      case "sting":
        for (const [f, p] of [[392, 0.28], [415, 0.28], [622, 0.22]] as const) this.tone(ctx, out, "sawtooth", f, f * 0.85, t, 0.9, p * 0.7);
        this.burst(ctx, out, "bandpass", 900, t, 0.8, 0.35, 0.5, 300);
        break;
      case "fizzle":
        this.burst(ctx, out, "bandpass", 700, t, 0.22, 0.35, 0.6, 250);
        break;
      case "drip":
        this.tone(ctx, out, "sine", 1300, 650, t, 0.09, 0.25);
        break;
      case "whoosh":
        this.burst(ctx, out, "bandpass", 300, t, 0.6, 0.5, 1.2, 1600);
        break;
      case "flutter":
        for (let i = 0; i < 8; i++) this.burst(ctx, out, "bandpass", 1500, t + i * 0.09, 0.07, 0.18, 2);
        break;
    }
  }
}
