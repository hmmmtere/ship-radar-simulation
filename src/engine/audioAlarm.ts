/**
 * Synthesized Web Audio API maritime bridge collision warning alarm.
 * Avoids external audio file dependencies while providing realistic pulsed alert tones.
 */
class MaritimeAudioAlarm {
  private ctx: AudioContext | null = null;
  private intervalId: number | null = null;
  private isPlaying = false;
  private isMuted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {
        // Browser may require user gesture before audio unlocks
      });
    }
    return this.ctx;
  }

  private playPulsePair() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const freqs = [880, 660];

    freqs.forEach((freq, idx) => {
      const start = now + idx * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.14);
    });
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted) {
      this.stop();
    }
  }

  public start() {
    if (this.isMuted || this.isPlaying) return;
    this.isPlaying = true;
    this.playPulsePair();
    this.intervalId = window.setInterval(() => {
      this.playPulsePair();
    }, 1100);
  }

  public stop() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isPlaying = false;
  }

  public testBeep() {
    this.isMuted = false;
    this.ensureContext();
    this.playPulsePair();
  }
}

export const maritimeAudioAlarm = new MaritimeAudioAlarm();
