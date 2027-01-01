/**
 * Synthesizes crisp, PhonePe / UPI-style payment confirmation chimes
 * via the browser's built-in Web Audio API (no external audio files needed).
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

/**
 * Call synchronously inside user click/submit handlers before async work
 * so iOS Safari / Android Chrome unlock audio playback cleanly.
 */
export function unlockPaymentAudio(): void {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context restrictions
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain = 0.16,
  wave: OscillatorType = 'sine'
): void {
  const startTime = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = wave;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + durationSec + 0.02);
}

/**
 * Plays a pleasant multi-note payment confirmation chime + optional gentle haptic pulse.
 */
export function playPaymentConfirmationSound(
  variant: 'request_sent' | 'approved' | 'pos_paid' = 'request_sent'
): void {
  try {
    const ctx = getAudioContext();
    if (ctx) {
      const playNotes = () => {
        if (variant === 'request_sent') {
          // Bright 3-note PhonePe-inspired upward chime (E5 -> G#5 -> B5 + warm E6 shimmer)
          scheduleTone(ctx, 659.25, 0.0, 0.14, 0.15, 'sine');
          scheduleTone(ctx, 830.61, 0.09, 0.16, 0.17, 'sine');
          scheduleTone(ctx, 987.77, 0.18, 0.28, 0.19, 'sine');
          scheduleTone(ctx, 1318.51, 0.19, 0.32, 0.08, 'triangle');
        } else {
          // Classic verified credit double-bell chime (C5 -> E5 -> G5 -> C6)
          scheduleTone(ctx, 523.25, 0.0, 0.12, 0.13, 'sine');
          scheduleTone(ctx, 659.25, 0.08, 0.14, 0.15, 'sine');
          scheduleTone(ctx, 783.99, 0.16, 0.18, 0.16, 'sine');
          scheduleTone(ctx, 1046.5, 0.24, 0.34, 0.18, 'sine');
        }
      };

      if (ctx.state === 'suspended') {
        void ctx.resume().then(playNotes).catch(() => {});
      } else {
        playNotes();
      }
    }
  } catch {
    // Ignore audio synthesis failures
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([25, 30, 50]);
    }
  } catch {
    // Ignore vibration permission errors
  }
}
