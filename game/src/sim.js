// One simulation step. One job: advance the world by `dt` game minutes in
// small, stable substeps — clock, colonists, buildings, trader, particles —
// in that order, so a staged screenshot and live play run the same code.

import { advanceClock, updateTrader } from './economy.js';
import { updateColonists } from './colonists.js';
import { updateBuildings } from './buildings.js';

const MAX_SUBSTEP = 5;

/** Advance `world` by `dt` game minutes. Does nothing once the game is over. */
export function stepWorld(world, dt) {
  if (world.over) return;
  let left = dt;
  while (left > 0) {
    const step = Math.min(MAX_SUBSTEP, left);
    left -= step;
    advanceClock(world, step);
    updateColonists(world, step);
    updateBuildings(world, step);
    updateTrader(world);
    updateFx(world, step);
  }
}

function updateFx(world, dt) {
  // Seconds of life, counted in game minutes at 40 minutes a real second.
  const decay = dt / 40;
  for (const p of world.fx) p.life -= decay;
  world.fx = world.fx.filter((p) => p.life > 0);
  for (const t of world.toasts) t.life -= decay;
  world.toasts = world.toasts.filter((t) => t.life > 0);
  // Chimney smoke, a puff every couple of seconds from each finished hearth and bakery.
  world.smokeIn = (world.smokeIn ?? 0) + dt;
  if (world.smokeIn > 120) {
    world.smokeIn = 0;
    for (const b of world.buildings) {
      if (!b.built) continue;
      if (b.type === 'hearth') {
        world.fx.push({ kind: 'smoke', x: (b.tx + 0.7) * 40, y: (b.ty + 0.1) * 40, life: 3, max: 3 });
      }
      if (b.type === 'bakery') {
        world.fx.push({ kind: 'smoke', x: (b.tx + 0.3) * 40, y: (b.ty + 0.1) * 40, life: 2.5, max: 2.5 });
      }
    }
  }
}
