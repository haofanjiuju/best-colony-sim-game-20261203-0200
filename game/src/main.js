// Boot and the game loop. One job: start the world, run the simulation
// forward in real time, draw every frame, and stage a screenshot scene when
// the page is opened with ?shot=.

import { MINUTES_PER_SECOND } from './config.js';
import { createWorld } from './world.js';
import { stepWorld } from './sim.js';
import { drawWorld } from './render.js';
import { bindInput } from './input.js';
import { buildUI, refreshUI, toggleMute } from './ui.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const world = createWorld(seed);
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const actions = {
  refreshUI: () => refreshUI(world),
  toggleMute: () => toggleMute(world),
  toggleHelp: () => document.getElementById('help-overlay').classList.toggle('open'),
  restart: () => window.location.reload(),
};
buildUI(world, actions);
bindInput(canvas, world, actions);

// A screenshot scene plays the real simulation forward, then holds the frame.
let shotInfo = null;
if (params.get('shot')) {
  shotInfo = stageShot(params.get('shot'), world);
}
refreshUI(world);

let last = performance.now();
let uiIn = 0;
function frame(now) {
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!world.paused && !world.over) {
    stepWorld(world, dtReal * world.speed * MINUTES_PER_SECOND);
  }
  drawWorld(ctx, world, now / 1000);
  uiIn += dtReal;
  if (uiIn > 0.5) {
    uiIn = 0;
    refreshUI(world);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handles the play-tester and the screenshot runner use.
window.GAME = { world, stepWorld, stageShot };
window.__ready = true;
window.__shot = shotInfo;
