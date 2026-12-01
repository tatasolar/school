let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioCtx;
}

// "tlik-tlik" notification sound - two short percussive clicks
export function playNotificationSound() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') ctx.resume();

    const now = ctx.currentTime;

    // First "tlik" - high pitched click
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(2200, now);
    osc1.frequency.exponentialRampToValueAtTime(800, now + 0.05);
    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.exponentialRampToValueAtTime(0.3, now + 0.005);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc1.start(now);
    osc1.stop(now + 0.07);

    // Second "tlik" - slightly lower
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1800, now + 0.1);
    osc2.frequency.exponentialRampToValueAtTime(600, now + 0.15);
    gain2.gain.setValueAtTime(0.0001, now + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.3, now + 0.105);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc2.start(now + 0.1);
    osc2.stop(now + 0.17);
  } catch (e) {
    // Audio not available
  }
}
