// Colonists: the little people. One job: each colonist's day — walk to a job,
// work it, carry the yield home, eat when hungry, sleep when tired, and
// weaken when the hollow cannot feed or house them.

import { COLS, ROWS, TILE, TILE_TYPES, TUNE } from './config.js';
import { findPath, nearestWalkable } from './paths.js';
import {
  addLog, addResource, beds, isWalkable, isWinter,
} from './world.js';
import { bakeryWork, buildOn, countBuilt, harvestFarm, mineWork, sawmillWork } from './buildings.js';

const HEARTH = { tx: 11, ty: 8 };

/** Advance every colonist by `dt` game minutes. */
export function updateColonists(world, dt) {
  for (const c of world.colonists) {
    if (c.health <= 0) continue;
    c.bob += dt * 0.02;
    updateNeeds(world, c, dt);
    if (c.state === 'gone') continue;
    switch (c.state) {
      case 'idle': decideWork(world, c); break;
      case 'toWork': followPath(world, c, dt, () => startWork(world, c)); break;
      case 'working': doWork(world, c, dt); break;
      case 'toStorage': followPath(world, c, dt, () => deposit(world, c)); break;
      case 'toEat': followPath(world, c, dt, () => eat(world, c)); break;
      case 'eating': eatTick(world, c, dt); break;
      case 'toSleep': followPath(world, c, dt, () => sleep(world, c)); break;
      case 'sleeping': sleepTick(world, c, dt); break;
      case 'stroll': followPath(world, c, dt, () => { c.state = 'idle'; }); break;
      default: c.state = 'idle'; break;
    }
  }
  // The dead leave at dawn; the hollow notices.
  const dead = world.colonists.filter((c) => c.health <= 0 && c.state !== 'gone');
  for (const c of dead) {
    c.state = 'gone';
    addLog(world, `${c.name} could take no more, and walked out of the hollow.`);
  }
  world.colonists = world.colonists.filter((c) => c.state !== 'gone' || c.health > 0);
}

function updateNeeds(world, c, dt) {
  const hours = dt / 60;
  const hungerRate = isWinter(world.day) ? TUNE.hungerPerHourWinter : TUNE.hungerPerHour;
  c.hunger = Math.min(100, c.hunger + hungerRate * hours);
  if (c.state !== 'sleeping') c.energy = Math.max(0, c.energy - TUNE.energyPerHour * hours);
  const housed = beds(world) >= world.colonists.length;
  c.housed = housed;
  const targetMorale = 40 + (housed ? 15 : 0) + (world.resources.food > 20 ? 15 : 0)
    + (world.traderHere ? 5 : 0);
  c.morale += (targetMorale - c.morale) * 0.01 * dt;
  if (c.hunger > 85 || c.energy < 5) c.health = Math.max(0, c.health - TUNE.healthLossPerHour * hours);
  else if (c.hunger < 60 && c.energy > 40) c.health = Math.min(100, c.health + TUNE.healthGainPerHour * hours);
  if (c.hunger > TUNE.eatThreshold && c.state !== 'eating' && c.state !== 'toEat'
    && c.state !== 'sleeping' && c.state !== 'toSleep') {
    releaseJob(c);
    headTo(world, c, 'toEat', HEARTH, 'eat');
  }
  const hour = world.minutes / 60;
  if ((hour >= 22 || hour < 5.5) && c.energy < TUNE.sleepEnergy && c.state !== 'sleeping' && c.state !== 'toSleep'
    && c.state !== 'eating' && c.state !== 'toEat') {
    releaseJob(c);
    const bed = findBed(world, c);
    headTo(world, c, 'toSleep', bed, 'sleep');
  }
}

/** Work speed: a happy, housed colonist works a fifth faster than a miserable one. */
export function workRate(c) {
  return 0.85 + (c.morale / 100) * 0.3;
}

/** The nearest bed to this colonist: the closest finished cottage, else the hearth. */
function findBed(world, c) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.buildings) {
    if (b.type !== 'house' || !b.built) continue;
    const d = Math.abs(b.tx * 40 + 20 - c.x) + Math.abs(b.ty * 40 + 20 - c.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  const home = best ?? world.buildings.find((b) => b.type === 'hearth');
  return home ? { tx: home.tx, ty: home.ty } : HEARTH;
}

// ---- movement ------------------------------------------------------------

function headTo(world, c, state, tile, kind) {
  const start = { tx: Math.floor(c.x / TILE), ty: Math.floor(c.y / TILE) };
  const dest = nearestWalkable((x, y) => isWalkable(world, x, y), COLS, ROWS, tile.tx, tile.ty)
    ?? { tx: start.tx, ty: start.ty };
  const path = findPath((x, y) => isWalkable(world, x, y), COLS, ROWS, start.tx, start.ty, dest.tx, dest.ty);
  c.path = (path ?? []).map((t) => ({ x: (t.tx + 0.5) * TILE, y: (t.ty + 0.5) * TILE }));
  c.state = state;
  c.target = { tx: dest.tx, ty: dest.ty, kind };
  c.repathIn = 120;
}

function followPath(world, c, dt, onArrive) {
  c.repathIn -= dt;
  if (c.path.length === 0) { onArrive(); return; }
  const next = c.path[0];
  const dx = next.x - c.x;
  const dy = next.y - c.y;
  const dist = Math.hypot(dx, dy);
  const step = TUNE.walkTilesPerMinute * TILE * dt * workRate(c);
  if (dist <= step) {
    c.x = next.x;
    c.y = next.y;
    c.path.shift();
    if (c.path.length === 0) onArrive();
    return;
  }
  c.x += (dx / dist) * step;
  c.y += (dy / dist) * step;
  c.facing = dx === 0 ? (c.facing ?? 1) : Math.sign(dx);
}

// ---- choosing work --------------------------------------------------------

function decideWork(world, c) {
  if (c.carry) { headTo(world, c, 'toStorage', HEARTH, 'deposit'); return; }
  const job = findJob(world, c);
  if (!job) {
    c.state = 'idle';
    c.workTimer = 0;
    // Nothing to do: after a while, take a stroll around the hollow instead
    // of standing frozen where the last job ended.
    c.strollIn = (c.strollIn ?? 30) - 1;
    if (c.strollIn <= 0) {
      c.strollIn = 40 + Math.floor(Math.random() * 40);
      const tx = Math.max(1, Math.min(COLS - 2, 11 + Math.floor(Math.random() * 9) - 4));
      const ty = Math.max(1, Math.min(ROWS - 2, 8 + Math.floor(Math.random() * 7) - 3));
      headTo(world, c, 'stroll', { tx, ty }, 'stroll');
    }
    return;
  }
  c.workTarget = job;
  headTo(world, c, 'toWork', { tx: job.tx, ty: job.ty }, 'work');
}

function nearestNode(world, kind, fromX, fromY, claimer) {
  let best = null;
  let bestD = Infinity;
  for (const n of world.nodes) {
    if (n.kind !== kind || n.amount <= 0) continue;
    if (n.claimedBy && n.claimedBy !== claimer) continue;
    const d = Math.hypot((n.tx + 0.5) * TILE - fromX, (n.ty + 0.5) * TILE - fromY);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function nearestBuilding(world, type, fromX, fromY, predicate) {
  let best = null;
  let bestD = Infinity;
  for (const b of world.buildings) {
    if (type && b.type !== type) continue;
    if (predicate && !predicate(b)) continue;
    const d = Math.hypot((b.tx + 0.5) * TILE - fromX, (b.ty + 0.5) * TILE - fromY);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** Stockpile targets: cutters rest once the pile is full — but in winter the
 * hollow stockpiles harder, and the targets rise with the cold. */
function woodTarget(world) {
  return isWinter(world.day) ? 200 : 120;
}
function stoneTarget(world) {
  return isWinter(world.day) ? 120 : 80;
}

function findJob(world, c) {
  const x = c.x;
  const y = c.y;
  const role = c.role;
  if (role === 'builder') {
    const site = nearestBuilding(world, null, x, y, (b) => !b.built);
    if (site) return { kind: 'building', building: site, tx: site.tx, ty: site.ty };
  }
  if (role === 'woodcutter' || role === 'settler') {
    // A full woodpile needs no more trees: cutters rest until building spends it.
    const tree = world.resources.wood < woodTarget(world) ? nearestNode(world, 'tree', x, y, c.id) : null;
    if (tree) return { kind: 'node', node: tree, tx: tree.tx, ty: tree.ty };
  }
  if (role === 'miner') {
    // A finished mine is a permanent workplace; surface rocks are the early source.
    if (countBuilt(world, 'mine') > 0 && world.resources.stone < stoneTarget(world)) {
      const mine = nearestBuilding(world, 'mine', x, y, (b) => b.built);
      if (mine) return { kind: 'building', building: mine, tx: mine.tx, ty: mine.ty };
    }
    const rock = world.resources.stone < stoneTarget(world) ? nearestNode(world, 'rock', x, y, c.id) : null;
    if (rock) return { kind: 'node', node: rock, tx: rock.tx, ty: rock.ty };
  }
  if (role === 'farmer') {
    const farm = nearestBuilding(world, 'farm', x, y, (b) => b.built && b.crop !== null);
    if (farm) return { kind: 'building', building: farm, tx: farm.tx, ty: farm.ty };
  }
  if (role === 'sawyer' && countBuilt(world, 'sawmill') > 0 && world.resources.wood >= TUNE.sawWoodIn
    && world.resources.planks < 15) {
    const mill = nearestBuilding(world, 'sawmill', x, y, (b) => b.built);
    if (mill) return { kind: 'building', building: mill, tx: mill.tx, ty: mill.ty };
  }
  if (role === 'baker' && countBuilt(world, 'bakery') > 0 && world.resources.wood >= TUNE.bakeWoodIn
    && world.resources.food < 120) {
    const oven = nearestBuilding(world, 'bakery', x, y, (b) => b.built);
    if (oven) return { kind: 'building', building: oven, tx: oven.tx, ty: oven.ty };
  }
  if (role === 'settler') {
    const site = nearestBuilding(world, null, x, y, (b) => !b.built);
    if (site) return { kind: 'building', building: site, tx: site.tx, ty: site.ty };
    const bush = nearestNode(world, 'bush', x, y, c.id);
    if (bush) return { kind: 'node', node: bush, tx: bush.tx, ty: bush.ty };
  }
  // Specialists with nothing to mill or bake pitch in instead of standing
  // around: sawyers and builders fell trees, bakers and builders tend crops.
  if (role === 'sawyer' || role === 'builder') {
    const tree = world.resources.wood < woodTarget(world) ? nearestNode(world, 'tree', x, y, c.id) : null;
    if (tree) return { kind: 'node', node: tree, tx: tree.tx, ty: tree.ty };
  }
  if (role === 'baker' || role === 'builder') {
    const farm = nearestBuilding(world, 'farm', x, y, (b) => b.built && b.crop !== null);
    if (farm) return { kind: 'building', building: farm, tx: farm.tx, ty: farm.ty };
  }
  // Nobody stands idle while work exists: a woodcutter with no trees picks
  // berries, a miner with no rock fells a tree, anyone helps raise a building.
  if (role === 'woodcutter' || role === 'miner') {
    const bush = nearestNode(world, 'bush', x, y, c.id);
    if (bush) return { kind: 'node', node: bush, tx: bush.tx, ty: bush.ty };
    const tree = role === 'miner' && world.resources.wood < woodTarget(world) ? nearestNode(world, 'tree', x, y, c.id) : null;
    if (tree) return { kind: 'node', node: tree, tx: tree.tx, ty: tree.ty };
    const site = nearestBuilding(world, null, x, y, (b) => !b.built);
    if (site) return { kind: 'building', building: site, tx: site.tx, ty: site.ty };
  }
  return null;
}

// ---- working -------------------------------------------------------------

function startWork(world, c) {
  const job = c.workTarget;
  if (!job) { c.state = 'idle'; return; }
  if (job.kind === 'node' && job.node.claimedBy && job.node.claimedBy !== c.id) {
    c.workTarget = null;
    c.state = 'idle';
    return;
  }
  if (job.kind === 'node') job.node.claimedBy = c.id;
  if (job.kind === 'building' && job.building.type !== 'farm') job.building.claimedBy = c.id;
  c.state = 'working';
  c.workTimer = 0;
}

function doWork(world, c, dt) {
  const job = c.workTarget;
  if (!job) { c.state = 'idle'; return; }
  const rate = workRate(c);
  if (job.kind === 'node') {
    const node = job.node;
    if (node.amount <= 0) { releaseJob(c); return; }
    c.workTimer += dt * rate;
    const need = node.kind === 'tree' ? TUNE.chopMinutes : node.kind === 'rock' ? TUNE.mineMinutes : TUNE.harvestMinutes;
    if (Math.floor(c.workTimer / 15) !== Math.floor((c.workTimer - dt * rate) / 15)) {
      world.fx.push({ kind: node.kind === 'tree' ? 'leaf' : 'chip', x: (node.tx + 0.5) * TILE, y: (node.ty + 0.5) * TILE, life: 0.8, max: 0.8 });
    }
    if (c.workTimer >= need) {
      node.amount -= 1;
      node.claimedBy = 0;
      if (node.kind === 'tree') {
        world.tiles[node.ty * COLS + node.tx] = TILE_TYPES.GRASS;
        world.stats.chopped += 1;
        c.carry = { key: 'wood', amount: TUNE.treeWood };
      } else if (node.kind === 'rock') {
        world.tiles[node.ty * COLS + node.tx] = TILE_TYPES.GRASS;
        world.stats.mined += 1;
        c.carry = { key: 'stone', amount: TUNE.rockStone };
      } else {
        world.tiles[node.ty * COLS + node.tx] = TILE_TYPES.GRASS;
        c.carry = { key: 'food', amount: TUNE.bushFood };
      }
      world.nodes = world.nodes.filter((n) => n.amount > 0);
      c.workTarget = null;
      headTo(world, c, 'toStorage', HEARTH, 'deposit');
    }
    return;
  }
  const b = job.building;
  if (!b.built) {
    if (buildOn(world, b, dt * rate)) {
      b.claimedBy = 0;
      c.workTarget = null;
      c.state = 'idle';
    }
    return;
  }
  if (b.type === 'farm') {
    if (b.crop === 'ready') {
      c.workTimer += dt * rate;
      if (c.workTimer >= TUNE.harvestMinutes) {
        c.carry = { key: 'food', amount: harvestFarm(world, b) };
        c.workTarget = null;
        headTo(world, c, 'toStorage', HEARTH, 'deposit');
      }
    } else if (b.crop === 'growing') {
      c.workTimer += dt * rate;
      if (c.workTimer >= TUNE.tendMinutes) {
        b.growth = Math.min(1, b.growth + 0.02);
        if (b.growth >= 1) b.crop = 'ready';
        c.workTimer = 0;
        c.workTarget = null;
        c.state = 'idle';
      }
    } else {
      c.workTarget = null;
      c.state = 'idle';
    }
    return;
  }
  if (b.type === 'sawmill') {
    if (sawmillWork(world, b, dt * rate)) {
      world.fx.push({ kind: 'sparkle', x: (b.tx + 0.5) * TILE, y: (b.ty + 0.5) * TILE, life: 1, max: 1 });
    }
    if (world.resources.wood < TUNE.sawWoodIn || world.resources.planks >= 15) { b.claimedBy = 0; c.workTarget = null; c.state = 'idle'; }
    return;
  }
  if (b.type === 'mine') {
    if (mineWork(world, b, dt * rate)) {
      world.fx.push({ kind: 'chip', x: (b.tx + 0.5) * TILE, y: (b.ty + 0.5) * TILE, life: 0.8, max: 0.8 });
    }
    if (world.resources.stone >= stoneTarget(world)) { b.claimedBy = 0; c.workTarget = null; c.state = 'idle'; }
    return;
  }
  if (b.type === 'bakery') {
    if (bakeryWork(world, b, dt * rate)) {
      world.fx.push({ kind: 'sparkle', x: (b.tx + 0.5) * TILE, y: (b.ty + 0.5) * TILE, life: 1, max: 1 });
    }
    if (world.resources.wood < TUNE.bakeWoodIn || world.resources.food >= 120) { b.claimedBy = 0; c.workTarget = null; c.state = 'idle'; }
    return;
  }
  c.workTarget = null;
  c.state = 'idle';
}

function releaseJob(c) {
  if (c.workTarget?.kind === 'node' && c.workTarget.node) c.workTarget.node.claimedBy = 0;
  if (c.workTarget?.kind === 'building' && c.workTarget.building) c.workTarget.building.claimedBy = 0;
  c.workTarget = null;
  c.state = 'idle';
}

function deposit(world, c) {
  if (c.carry) {
    addResource(world, c.carry.key, c.carry.amount);
    world.fx.push({ kind: 'sparkle', x: c.x, y: c.y - 10, life: 0.8, max: 0.8 });
    c.carry = null;
  }
  c.state = 'idle';
}

// ---- eating and sleeping ---------------------------------------------------

function eat(world, c) {
  c.state = 'eating';
  c.workTimer = 0;
}

function eatTick(world, c, dt) {
  c.workTimer += dt;
  if (c.workTimer < 20) return;
  if (world.resources.food >= 1) {
    world.resources.food -= 1;
    c.hunger = 0;
    world.fx.push({ kind: 'sparkle', x: c.x, y: c.y - 12, life: 0.8, max: 0.8 });
  } else if (c.lastHungryDay !== world.day) {
    c.lastHungryDay = world.day;
    addLog(world, `${c.name} went hungry — the storehouse is empty.`);
  }
  c.state = 'idle';
}

function sleep(world, c) {
  c.state = 'sleeping';
}

function sleepTick(world, c, dt) {
  const hour = world.minutes / 60;
  c.energy = Math.min(100, c.energy + (dt / 60) * 12);
  // Nobody sleeps past eight in the morning, however tired they are.
  if (hour >= 8 || (hour >= 5.5 && c.energy > 70) || c.energy >= 100) {
    c.state = 'idle';
  }
}

/** What a colonist is doing, in words, for the roster and the tooltip. */
export function statusText(c) {
  switch (c.state) {
    case 'idle': return 'resting';
    case 'toWork': return c.workTarget?.kind === 'node'
      ? `heading to ${c.workTarget.node.kind === 'tree' ? 'a tree' : c.workTarget.node.kind === 'rock' ? 'the rocks' : 'the berry bushes'}`
      : 'heading to work';
    case 'working': {
      const j = c.workTarget;
      if (!j) return 'working';
      if (j.kind === 'node') return j.node.kind === 'tree' ? 'chopping wood' : j.node.kind === 'rock' ? 'mining stone' : 'picking berries';
      if (!j.building.built) return 'raising a building';
      if (j.building.type === 'farm') return j.building.crop === 'ready' ? 'harvesting wheat' : 'tending crops';
      if (j.building.type === 'sawmill') return 'sawing planks';
      if (j.building.type === 'bakery') return 'baking bread';
      if (j.building.type === 'mine') return 'mining stone';
      return 'working';
    }
    case 'toStorage': return 'hauling the harvest home';
    case 'toEat': return 'going for a meal';
    case 'eating': return 'eating';
    case 'toSleep': return 'going to bed';
    case 'sleeping': return 'sleeping';
    case 'stroll': return 'taking a stroll';
    default: return c.state;
  }
}
