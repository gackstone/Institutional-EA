/**
 * ArcadeFX.live - Web Audio Notification Sound Synthesizer
 * Zero-dependency, pure Web Audio API synthesizer.
 * Generates pristine, studio-grade harmonic notification chimes with zero external file dependencies.
 */

export type NotificationSoundType = 'SIGNAL' | 'EXECUTION' | 'TP_SL' | 'RISK' | 'MARKET' | 'SYSTEM';

class SoundEngine {
  private audioCtx: AudioContext | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.8;
  private lastPlayTime: number = 0;
  private minIntervalMs: number = 400; // prevent overlapping spam

  constructor() {
    // Check initial muted and volume preference from localStorage
    try {
      const saved = localStorage.getItem('arcadefx_sound_enabled');
      if (saved !== null) {
        this.isMuted = saved === 'false';
      }
      const savedVol = localStorage.getItem('arcadefx_sound_volume');
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          this.volume = parsed;
        }
      }
    } catch {
      // ignore
    }

    // Auto-unlock on first user interaction anywhere on the document
    if (typeof window !== 'undefined') {
      const unlockAudio = () => {
        this.initAudioContext();
        window.removeEventListener('click', unlockAudio);
        window.removeEventListener('keydown', unlockAudio);
        window.removeEventListener('touchstart', unlockAudio);
      };
      window.addEventListener('click', unlockAudio, { passive: true });
      window.addEventListener('keydown', unlockAudio, { passive: true });
      window.addEventListener('touchstart', unlockAudio, { passive: true });
    }
  }

  private initAudioContext(): AudioContext | null {
    if (!this.audioCtx && typeof window !== 'undefined') {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    try {
      localStorage.setItem('arcadefx_sound_enabled', String(!muted));
    } catch {
      // ignore
    }
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem('arcadefx_sound_volume', String(this.volume));
    } catch {
      // ignore
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  /**
   * Synthesizes and plays a designated acoustic chime
   */
  public play(type: NotificationSoundType = 'SYSTEM', forcePreview: boolean = false): void {
    if (this.isMuted && !forcePreview) {
      return;
    }

    const now = Date.now();
    if (!forcePreview && now - this.lastPlayTime < this.minIntervalMs) {
      return; // Throttled
    }
    this.lastPlayTime = now;

    const ctx = this.initAudioContext();
    if (!ctx) return;

    try {
      switch (type) {
        case 'SIGNAL':
          this.playSignalChime(ctx);
          break;
        case 'EXECUTION':
          this.playExecutionChime(ctx);
          break;
        case 'TP_SL':
          this.playTpSlChime(ctx);
          break;
        case 'RISK':
          this.playRiskAlert(ctx);
          break;
        case 'MARKET':
          this.playMarketPing(ctx);
          break;
        case 'SYSTEM':
        default:
          this.playSystemBell(ctx);
          break;
      }
    } catch (err) {
      console.warn('[SoundEngine] Playback error:', err);
    }
  }

  // A. Trade Signal: Rising melodic double chime (587Hz D5 -> 880Hz A5)
  private playSignalChime(ctx: AudioContext): void {
    const t0 = ctx.currentTime;
    this.playTone(ctx, 587.33, t0, 0.22, 'sine', 0.18);
    this.playTone(ctx, 880.0, t0 + 0.12, 0.35, 'sine', 0.24);
  }

  // B. Trade Execution: Harmonic major triad chord (523Hz C5 + 659Hz E5 + 784Hz G5)
  private playExecutionChime(ctx: AudioContext): void {
    const t0 = ctx.currentTime;
    this.playTone(ctx, 523.25, t0, 0.45, 'triangle', 0.15);
    this.playTone(ctx, 659.25, t0 + 0.04, 0.45, 'sine', 0.18);
    this.playTone(ctx, 783.99, t0 + 0.08, 0.55, 'sine', 0.22);
  }

  // C. Take Profit / Stop Loss: High euphoric arpeggio (659Hz E5 -> 880Hz A5 -> 1046Hz C6)
  private playTpSlChime(ctx: AudioContext): void {
    const t0 = ctx.currentTime;
    this.playTone(ctx, 659.25, t0, 0.25, 'sine', 0.16);
    this.playTone(ctx, 880.0, t0 + 0.1, 0.25, 'sine', 0.2);
    this.playTone(ctx, 1046.5, t0 + 0.2, 0.4, 'sine', 0.25);
  }

  // D. Critical Risk Warning: Urgent alternating alert (880Hz / 440Hz dual pulse)
  private playRiskAlert(ctx: AudioContext): void {
    const t0 = ctx.currentTime;
    this.playTone(ctx, 880.0, t0, 0.18, 'sawtooth', 0.16);
    this.playTone(ctx, 440.0, t0 + 0.15, 0.18, 'triangle', 0.2);
    this.playTone(ctx, 880.0, t0 + 0.3, 0.25, 'sawtooth', 0.16);
  }

  // E. Market Alert: Crisp double ping (660Hz E5)
  private playMarketPing(ctx: AudioContext): void {
    const t0 = ctx.currentTime;
    this.playTone(ctx, 659.25, t0, 0.18, 'sine', 0.22);
    this.playTone(ctx, 659.25, t0 + 0.14, 0.3, 'sine', 0.22);
  }

  // F. System Bell: Warm marimba chime (440Hz A4 -> 554Hz C#5)
  private playSystemBell(ctx: AudioContext): void {
    const t0 = ctx.currentTime;
    this.playTone(ctx, 440.0, t0, 0.25, 'sine', 0.16);
    this.playTone(ctx, 554.37, t0 + 0.12, 0.35, 'triangle', 0.2);
  }

  /**
   * Helper to play an exponential decay tone
   */
  private playTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    peakVolume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    const effectivePeak = Math.max(0.0001, peakVolume * this.volume);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(effectivePeak, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }
}

export const soundEngine = new SoundEngine();
