/**
 * Payment confirmation sound player.
 * Uses the store's custom audio (/paysound.mp3) decoded into a Web Audio buffer
 * for instant, reliable mobile/desktop playback after async network calls,
 * with HTMLAudio + synthesized chime fallbacks.
 */

const PAYMENT_SOUND_URL = '/paysound.mp3';

let sharedAudioCtx: AudioContext | null = null;
let decodedCustomBuffer: AudioBuffer | null = null;
let customLoadPromise: Promise<AudioBuffer | null> | null = null;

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

function preloadCustomPaymentSound(): Promise<AudioBuffer | null> {
  if (decodedCustomBuffer) return Promise.resolve(decodedCustomBuffer);
  if (customLoadPromise) return customLoadPromise;

  const ctx = getAudioContext();
  if (!ctx || typeof fetch !== 'function') {
    return Promise.resolve(null);
  }

  customLoadPromise = fetch(PAYMENT_SOUND_URL, { cache: 'force-cache' })
    .then((res) => {
      if (!res.ok) throw new Error('Audio fetch failed');
      return res.arrayBuffer();
    })
    .then((arr) => ctx.decodeAudioData(arr))
    .then((buf) => {
      decodedCustomBuffer = buf;
      return buf;
    })
    .catch(() => {
      customLoadPromise = null;
      return null;
    });

  return customLoadPromise;
}

/**
 * Call synchronously inside user click/submit handlers before async work
 * so iOS Safari / Android Chrome unlock audio playback cleanly and preload the MP3.
 */
export function unlockPaymentAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    // 1-sample silent buffer unlocks Web Audio inside mobile Safari / Chrome WebViews
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);

    void preloadCustomPaymentSound();
  } catch {
    // Ignore audio context restrictions
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  peakGain = 0.34,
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

function playSynthFallback(
  ctx: AudioContext,
  variant: 'request_sent' | 'approved' | 'pos_paid'
): void {
  const playNotes = () => {
    if (variant === 'request_sent') {
      scheduleTone(ctx, 659.25, 0.0, 0.16, 0.32, 'sine');
      scheduleTone(ctx, 830.61, 0.09, 0.18, 0.35, 'sine');
      scheduleTone(ctx, 987.77, 0.18, 0.32, 0.38, 'sine');
      scheduleTone(ctx, 1318.51, 0.19, 0.36, 0.16, 'triangle');
    } else {
      scheduleTone(ctx, 523.25, 0.0, 0.14, 0.28, 'sine');
      scheduleTone(ctx, 659.25, 0.08, 0.16, 0.32, 'sine');
      scheduleTone(ctx, 783.99, 0.16, 0.2, 0.34, 'sine');
      scheduleTone(ctx, 1046.5, 0.24, 0.36, 0.38, 'sine');
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(playNotes).catch(() => {});
  } else {
    playNotes();
  }
}

function playDecodedBuffer(ctx: AudioContext, buf: AudioBuffer): void {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start(0);
}

/**
 * Plays the custom payment confirmation sound (/paysound.mp3) across customer & shopkeeper flows.
 */
export function playPaymentConfirmationSound(
  variant: 'request_sent' | 'approved' | 'pos_paid' = 'request_sent'
): void {
  try {
    const ctx = getAudioContext();

    if (ctx && decodedCustomBuffer) {
      if (ctx.state === 'suspended') {
        void ctx.resume().then(() => {
          if (decodedCustomBuffer) playDecodedBuffer(ctx, decodedCustomBuffer);
        });
      } else {
        playDecodedBuffer(ctx, decodedCustomBuffer);
      }
    } else if (typeof Audio !== 'undefined') {
      // Fallback to HTMLAudioElement while custom buffer warms up
      void preloadCustomPaymentSound();
      const audio = new Audio(PAYMENT_SOUND_URL);
      audio.volume = 1.0;
      void audio.play().catch(() => {
        if (ctx) playSynthFallback(ctx, variant);
      });
    } else if (ctx) {
      playSynthFallback(ctx, variant);
    }
  } catch {
    // Ignore audio playback errors
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([25, 30, 50]);
    }
  } catch {
    // Ignore vibration permission errors
  }
}
