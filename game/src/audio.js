// audio.js — synthesized sound effects and ambient drone with WebAudio.
// No audio files are loaded; every sound is built from oscillators and
// filtered noise so the game stays fully offline and self-contained.

export function createAudio() {
  const audio = {
    context: null,
    master: null,
    muted: false,
    thrustNodes: null,
    ambientStarted: false,
  };
  return audio;
}

// Lazily create the AudioContext on the first user gesture; browsers block
// audio before any interaction, so every call guards on context existing.
export function ensureAudio(audio) {
  if (audio.context) {
    if (audio.context.state === 'suspended') audio.context.resume();
    return;
  }
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    audio.context = new Ctor();
    audio.master = audio.context.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(audio.context.destination);
  } catch (error) {
    audio.context = null; // audio stays silent, the game still plays
  }
}

// Toggle mute; returns the new muted state for the HUD.
export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  if (audio.muted) stopThrustSound(audio);
  return audio.muted;
}

// Short sine ping used when a scan answers.
export function playScanPing(audio) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  const osc = audio.context.createOscillator();
  const gain = audio.context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1180, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.45);
  gain.gain.setValueAtTime(0.22, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(now);
  osc.stop(now + 0.55);
}

// Rising three-note chime when a discovery lands.
export function playDiscoveryChime(audio) {
  if (!audio.context || audio.muted) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, index) => {
    const start = audio.context.currentTime + index * 0.09;
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.7);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(start);
    osc.stop(start + 0.75);
  });
}

// Low thud when the hull takes a hit from an asteroid.
export function playImpactThud(audio) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  const osc = audio.context.createOscillator();
  const gain = audio.context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(140, now);
  osc.frequency.exponentialRampToValueAtTime(45, now + 0.25);
  gain.gain.setValueAtTime(0.35, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(now);
  osc.stop(now + 0.32);
}

// Two-tone pickup blip for fuel caches and relics.
export function playPickupBlip(audio) {
  if (!audio.context || audio.muted) return;
  const now = audio.context.currentTime;
  [880, 1318].forEach((frequency, index) => {
    const start = now + index * 0.07;
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    osc.type = 'square';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(start);
    osc.stop(start + 0.2);
  });
}

// Continuous filtered-noise rumble while the thruster fires.
export function startThrustSound(audio) {
  if (!audio.context || audio.muted || audio.thrustNodes) return;
  const bufferSize = audio.context.sampleRate * 1;
  const buffer = audio.context.createBuffer(1, bufferSize, audio.context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = audio.context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const gain = audio.context.createGain();
  gain.gain.value = 0.06;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  source.start();
  audio.thrustNodes = { source, gain };
}

export function stopThrustSound(audio) {
  if (!audio.thrustNodes) return;
  try {
    audio.thrustNodes.source.stop();
  } catch (error) {
    // Already stopped; nothing to clean up.
  }
  audio.thrustNodes = null;
}

// Quiet two-oscillator ambient drone that starts once per session.
export function startAmbientDrone(audio) {
  if (!audio.context || audio.muted || audio.ambientStarted) return;
  audio.ambientStarted = true;
  const now = audio.context.currentTime;
  [55, 82.5].forEach((frequency) => {
    const osc = audio.context.createOscillator();
    const gain = audio.context.createGain();
    const lfo = audio.context.createOscillator();
    const lfoGain = audio.context.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    lfo.type = 'sine';
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 0.012;
    gain.gain.value = 0.035;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(now);
    lfo.start(now);
  });
}
