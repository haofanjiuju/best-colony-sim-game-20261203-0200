// Buildings at work: construction, crop growth, and what each finished
// building contributes. One job: the buildings themselves — colonists do the
// walking and the working in colonists.js, the calendar in economy.js.

import { BUILDINGS, TUNE } from './config.js';
import { addLog, addResource } from './world.js';

/** A builder standing at a site adds this much progress per game minute. */
const BUILD_RATE = 1 / TUNE.buildWorkMinutes;

/** Advance construction and crop growth by `dt` game minutes. */
export function updateBuildings(world, dt) {
  for (const b of world.buildings) {
    if (b.type === 'farm' && b.built) growFarm(world, b, dt);
  }
}

function growFarm(world, farm, dt) {
  if (farm.crop === 'empty') {
    farm.crop = 'growing';
    farm.growth = 0;
    return;
  }
  if (farm.crop !== 'growing') return;
  // A well within 3 tiles waters the plot: half again as fast.
  const nearWell = world.buildings.some(
    (b) => b.type === 'well' && b.built
      && Math.abs(b.tx - farm.tx) + Math.abs(b.ty - farm.ty) <= 3,
  );
  const rate = (nearWell ? 1.5 : 1) / (3 * 1440);
  farm.growth += dt * rate;
  if (farm.growth >= 1) {
    farm.crop = 'ready';
    farm.growth = 1;
  }
}

/** Work a builder does on a site; returns true when the building is finished. */
export function buildOn(world, building, dt) {
  building.progress += dt * BUILD_RATE;
  if (building.progress >= 1) {
    building.progress = 1;
    building.built = true;
    world.stats.built += 1;
    const def = BUILDINGS[building.type];
    addLog(world, `${def.name} finished — the hollow grows.`);
    world.fx.push({ kind: 'sparkle', x: (building.tx + 0.5) * 40, y: (building.ty + 0.5) * 40, life: 1.2, max: 1.2 });
    return true;
  }
  return false;
}

/** A sawyer at the sawmill: 2 wood in, 1 plank out, over an hour of work. */
export function sawmillWork(world, building, dt) {
  building.workTimer += dt;
  if (building.workTimer < TUNE.sawMinutes) return false;
  building.workTimer = 0;
  if (world.resources.wood < TUNE.sawWoodIn) return false;
  world.resources.wood -= TUNE.sawWoodIn;
  addResource(world, 'planks', TUNE.sawPlanksOut);
  world.stats.planksMade += TUNE.sawPlanksOut;
  return true;
}

/** A baker at the bakery: 1 wood in, 2 food out, over three quarters of an hour. */
export function bakeryWork(world, building, dt) {
  building.workTimer += dt;
  if (building.workTimer < TUNE.bakeMinutes) return false;
  building.workTimer = 0;
  if (world.resources.wood < TUNE.bakeWoodIn) return false;
  world.resources.wood -= TUNE.bakeWoodIn;
  addResource(world, 'food', TUNE.bakeFoodOut);
  world.stats.baked += TUNE.bakeFoodOut;
  return true;
}

/** A miner at the mine: 4 stone out of the rock face, over an hour and a half. */
export function mineWork(world, building, dt) {
  building.workTimer += dt;
  if (building.workTimer < TUNE.mineMinutes) return false;
  building.workTimer = 0;
  addResource(world, 'stone', TUNE.rockStone);
  world.stats.mined += 1;
  return true;
}

/** Harvest a ripe crop plot: the farmer carries the food home. */
export function harvestFarm(world, farm) {
  farm.crop = 'empty';
  farm.growth = 0;
  world.stats.harvested += 1;
  return TUNE.farmFood;
}

/** Count finished buildings of a type. */
export function countBuilt(world, type) {
  return world.buildings.filter((b) => b.type === type && b.built).length;
}

/** Free work slots at a building of this type (buildings under construction offer none). */
export function freeSlots(world, type) {
  const def = BUILDINGS[type];
  if (!def.slots) return 0;
  let taken = 0;
  for (const c of world.colonists) {
    if (c.workTarget && c.workTarget.kind === 'building' && c.workTarget.building.type === type) taken += 1;
  }
  const total = world.buildings
    .filter((b) => b.type === type && b.built)
    .reduce((sum) => sum + def.slots, 0);
  return Math.max(0, total - taken);
}
