"use client";

let sharedAudioCtx: AudioContext | null = null;

function playSynthBell(): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }

  const now = sharedAudioCtx.currentTime;
  const freqs = [1046.5, 1318.5, 2093.0];

  freqs.forEach((freq, idx) => {
    if (!sharedAudioCtx) return;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = idx === 0 ? "sine" : "triangle";
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.28 : 0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.9);
  });
}

export function playKitchenBell(): void {
  if (typeof window === "undefined") return;
  try {
    const audio = new Audio("/sounds/bell.wav");
    audio.volume = 0.85;
    const promise = audio.play();
    if (promise) {
      promise.catch(() => {
        playSynthBell();
      });
    }
  } catch {
    playSynthBell();
  }
}
