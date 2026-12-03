// Sound: tiny synthesized blips, no audio files. One job: make the game
// answer a click, a finished building and a harvest with a sound, and let
// the player mute it.

let audioCtx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
}

function blip(freq, duration, type, gainValue, when = 0) {
  if (muted) return;
  const ac = ctx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(gainValue, ac.currentTime + when);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + duration);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(ac.currentTime + when);
  osc.stop(ac.currentTime + when + duration);
}

/** Named game sounds: click, chop, build, harvest, coin, error, win. */
export function playSound(name) {
  if (muted) return;
  switch (name) {
    case 'click': blip(660, 0.06, 'sine', 0.08); break;
    case 'chop': blip(180, 0.08, 'square', 0.06); break;
    case 'build': blip(440, 0.1, 'triangle', 0.1); blip(660, 0.12, 'triangle', 0.1, 0.09); break;
    case 'harvest': blip(880, 0.09, 'sine', 0.09); blip(1174, 0.12, 'sine', 0.09, 0.08); break;
    case 'coin': blip(988, 0.08, 'sine', 0.09); blip(1318, 0.14, 'sine', 0.09, 0.07); break;
    case 'error': blip(160, 0.15, 'sawtooth', 0.07); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.18, 'triangle', 0.1, i * 0.12)); break;
    default: break;
  }
}
