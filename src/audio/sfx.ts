import { SOUNDS, type SoundName } from './sounds';

type AudioContextCtor = typeof AudioContext;

let context: AudioContext | null = null;
let enabled = true;

function contextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
}

/** Create/resume the AudioContext. Browsers only allow this from a user gesture, so call it from input handlers. */
function unlockAudio(): void {
  const Ctor = contextCtor();
  if (!Ctor) return;
  try {
    context ??= new Ctor();
    // Safari also reports "interrupted" (a call, the screen lock); resuming can reject when the device has no audio output.
    if (context.state !== 'running') Promise.resolve(context.resume()).catch(() => undefined);
  } catch { /* audio is optional */ }
}

export function setSoundEnabled(value: boolean): void {
  enabled = value;
}

/** Play a synthesized sound after an optional delay (seconds). Silently does nothing when muted or still locked. */
export function playSound(name: SoundName, delay = 0): void {
  if (!enabled || !context || context.state !== 'running') return;
  const ctx = context;
  const start = ctx.currentTime + delay;
  for (const note of SOUNDS[name]) {
    if (!note.gain) continue;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = note.type ?? 'sine';
    const t0 = start + note.at;
    osc.frequency.setValueAtTime(note.freq, t0);
    if (note.slideTo) osc.frequency.linearRampToValueAtTime(note.slideTo, t0 + note.dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(note.gain * 0.5, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + note.dur + 0.02);
  }
}

/** Unlock audio on the first gesture, and again after the system suspends or interrupts it (iOS: a call, the screen lock). */
export function installAudioUnlock(): void {
  const events = ['pointerdown', 'keydown', 'touchend'] as const;
  const handler = () => {
    unlockAudio();
  };
  events.forEach((name) => window.addEventListener(name, handler, { passive: true }));
}
