// Screenshot scenes. One job: stage the game for its photographs. Each scene
// plays the real simulation forward from a fresh world with a simple governor
// — assign roles, raise buildings in order when the stockpile allows — so the
// frame is what a well-played game really looks like, and the same seed
// always stages the same frame.

import { BUILDINGS, COLS, ROWS } from './config.js';
import { canPlace, placeBuilding } from './world.js';
import { stepWorld } from './sim.js';

/** Build order the governor raises, in the order the hollow needs them. */
const GOVERNOR_QUEUE = [
  'farm', 'farm', 'woodhut', 'sawmill', 'house', 'bakery',
  'mine', 'house', 'storage', 'well', 'market', 'house', 'farm',
  'house', 'house', 'farm', 'storage',
];

/** How many colonists the governor wants in each role. */
const ROLE_TARGETS = {
  woodcutter: 2, miner: 1, farmer: 2, builder: 1, sawyer: 1, baker: 1,
};

function govern(world) {
  // Roles first: settlers take the role the hollow is shortest on.
  const counts = {};
  for (const c of world.colonists) counts[c.role] = (counts[c.role] ?? 0) + 1;
  const sawmill = world.buildings.some((b) => b.type === 'sawmill' && b.built);
  const bakery = world.buildings.some((b) => b.type === 'bakery' && b.built);
  const targets = { ...ROLE_TARGETS };
  if (!sawmill || world.colonists.length < 8) targets.sawyer = 0;
  if (!bakery || world.colonists.length < 9) targets.baker = 0;
  for (const c of world.colonists) {
    if (c.role !== 'settler') continue;
    for (const [role, want] of Object.entries(targets)) {
      if ((counts[role] ?? 0) < want) {
        c.role = role;
        counts[role] = (counts[role] ?? 0) + 1;
        c.state = 'idle';
        c.workTarget = null;
        break;
      }
    }
  }
  // Then building: one at a time — the next in the queue, at the first free
  // spot near the hearth, so the stockpile is never spent to zero.
  if (!world.buildings.some((b) => !b.built)) placeNext(world);
}

function findSpot(world, type) {
  // Ring out from the hearth; a mine scans the whole map for a rock face.
  if (type === 'mine') {
    for (let y = 1; y < ROWS - 1; y += 1) {
      for (let x = 1; x < COLS - 1; x += 1) {
        if (canPlace(world, type, x, y).ok) return { tx: x, ty: y };
      }
    }
    return null;
  }
  for (let r = 2; r <= 9; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = 11 + dx;
        const ty = 8 + dy;
        if (canPlace(world, type, tx, ty).ok) return { tx, ty };
      }
    }
  }
  return null;
}

function placeNext(world, throttle = true) {
  // Every queued building gets its turn: one skipped for lack of stone is
  // tried again later, never dropped, so the hollow keeps growing. When the
  // whole queue is raised, it starts over — a second wave of cottages and
  // plots. Two brakes keep it a settlement, not a sprawl: at most one
  // building every twelve hours, and the stockpile keeps a buffer after
  // paying, so wood and stone never hit zero and the ghost stays affordable.
  const now = world.day * 1440 + world.minutes;
  if (throttle && world.lastPlacedAt !== undefined && now - world.lastPlacedAt < 720) return false;
  world.govPlaced = world.govPlaced ?? new Set();
  for (let round = 0; round < 2; round += 1) {
    for (let i = 0; i < GOVERNOR_QUEUE.length; i += 1) {
      if (world.govPlaced.has(i)) continue;
      const type = GOVERNOR_QUEUE[i];
      if (!governorWants(world, type)) continue;
      const def = BUILDINGS[type];
      if (world.resources.wood < def.cost.wood + 20) continue;
      if (world.resources.stone < def.cost.stone + 5) continue;
      const spot = findSpot(world, type);
      if (!spot) continue;
      placeBuilding(world, type, spot.tx, spot.ty);
      world.govPlaced.add(i);
      world.lastPlacedAt = now;
      return true;
    }
    world.govPlaced.clear();
  }
  return false;
}

/** The governor never raises more of a thing than the hollow can use. */
function governorWants(world, type) {
  const count = world.buildings.filter((b) => b.type === type).length;
  if (type === 'farm' && count >= 6) return false;
  if (type === 'house' && count >= 8) return false;
  if (type === 'storage' && count >= 3) return false;
  if (type === 'market' && count >= 1) return false;
  if (type === 'well' && count >= 2) return false;
  if (type === 'sawmill' && count >= 1) return false;
  if (type === 'bakery' && count >= 1) return false;
  if (type === 'mine' && count >= 1) return false;
  if (type === 'woodhut' && count >= 2) return false;
  return true;
}

/** Run the simulation forward `days` days, governing once an hour. */
function simulateDays(world, days) {
  const totalMinutes = days * 1440;
  let done = 0;
  while (done < totalMinutes) {
    stepWorld(world, 60);
    done += 60;
    govern(world);
    if (world.over) break;
  }
}

/** Let the settlement live an hour and a half at the scene's hour, so the colonists' states match the clock, then hold the clock there. */
function settle(world, targetMinutes) {
  world.minutes = targetMinutes;
  stepWorld(world, 90);
  world.minutes = targetMinutes;
}

/**
 * Stage the named scene on a fresh world and return a note for the shot log.
 * The world is left paused at the scene's hour, palette and ghost set so the
 * frame shows the build menu open over the map where the scene asks for it.
 */
export function stageShot(name, world) {
  // A staged scene is a photograph, not a playthrough: the settlement never
  // ends mid-pose, so the end overlay cannot cover the frame.
  world.staging = true;
  if (name === 'cover') {
    simulateDays(world, 12);
    settle(world, 11 * 60);
    ensureConstruction(world);
    world.minutes = 11 * 60;
    world.paused = true;
    world.paletteOpen = true;
    const ghostType = pickGhost(world);
    const spot = ghostType ? findSpot(world, ghostType) : null;
    if (spot) world.ghost = { type: ghostType, tx: spot.tx, ty: spot.ty, valid: canPlace(world, ghostType, spot.tx, spot.ty).ok };
    return `cover: Day ${world.day}, late morning, build palette open, ${ghostType ?? 'no'} ghost placed`;
  }
  if (name === 'settlement') {
    simulateDays(world, 20);
    settle(world, 14 * 60);
    world.minutes = 14 * 60;
    world.paused = true;
    world.paletteOpen = false;
    return `settlement: Day ${world.day}, afternoon, full settlement`;
  }
  if (name === 'winter') {
    simulateDays(world, 32);
    settle(world, 10 * 60);
    world.minutes = 10 * 60;
    world.paused = true;
    world.paletteOpen = false;
    return `winter: Day ${world.day}, Winter snow, stockpiles counted`;
  }
  // night
  simulateDays(world, 14);
  settle(world, 21 * 60 + 30);
  world.minutes = 21 * 60 + 30;
  world.paused = true;
  world.paletteOpen = false;
  return `night: Day ${world.day}, evening, windows lit`;
}

/** The ghost for the cover: a house when the hollow can afford one, else a farm. */
function pickGhost(world) {
  if (findSpot(world, 'house')) return 'house';
  if (findSpot(world, 'farm')) return 'farm';
  return null;
}

/** Make sure a building is going up in the cover frame: place one and give the builder an hour to reach it. */
function ensureConstruction(world) {
  const underway = world.buildings.some((b) => !b.built);
  if (underway) return;
  if (placeNext(world, false) || placeSpare(world, 'farm') || placeSpare(world, 'house')) {
    for (const c of world.colonists) {
      if (c.role === 'settler') { c.role = 'builder'; c.state = 'idle'; c.workTarget = null; break; }
    }
    stepWorld(world, 60);
  }
}

/** Place one spare building of `type` at the first free spot, outside the queue. */
function placeSpare(world, type) {
  const spot = findSpot(world, type);
  if (!spot) return false;
  placeBuilding(world, type, spot.tx, spot.ty);
  return true;
}
