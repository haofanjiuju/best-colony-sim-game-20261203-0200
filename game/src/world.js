// The world: terrain, buildings, colonists, resources and the calendar.
// One job: hold the whole game state and answer the questions every other
// module asks about it (what is on this tile, can this go there, what season
// is it, how much room is left in the stockpile).

import {
  BUILDINGS, COLS, COLONIST_NAMES, DAY_MINUTES, ROWS, SEASONS,
  SEASON_DAYS, TILE_TYPES, TUNE,
} from './config.js';
import { chance, makeRng, randInt, randPick } from './rng.js';

let nextColonistId = 1;
let nextBuildingId = 1;

/** Create a fresh world. `seed` fixes the terrain; the opening settlement is the same every game. */
export function createWorld(seed = 7) {
  const rng = makeRng(seed);
  const tiles = new Uint8Array(COLS * ROWS);
  const shade = new Float32Array(COLS * ROWS);
  for (let i = 0; i < tiles.length; i += 1) {
    tiles[i] = TILE_TYPES.GRASS;
    shade[i] = rng();
  }
  // A pond in the north-west, with a dirt clearing around the hearth.
  carvePond(tiles, rng);
  scatter(tiles, rng, TILE_TYPES.FOREST, 48, 2, 5);
  scatter(tiles, rng, TILE_TYPES.ROCK, 16, 1, 3);
  scatter(tiles, rng, TILE_TYPES.BERRY, 10, 1, 2);
  dirtClearing(tiles, 11, 8, 3);

  const world = {
    seed,
    rng,
    tiles,
    shade,
    nodes: [],
    buildings: [],
    colonists: [],
    resources: { wood: 30, stone: 10, food: 24, planks: 0, gold: 5 },
    day: 1,
    minutes: 6 * 60 + 30,
    speed: 1,
    paused: false,
    muted: false,
    over: false,
    won: false,
    lost: false,
    log: [],
    toasts: [],
    fx: [],
    stats: { built: 0, chopped: 0, mined: 0, harvested: 0, baked: 0, planksMade: 0, traders: 0, wanderers: 0 },
    traderHere: false,
    traderDay: 0,
    lastWandererDay: 0,
    coldSnapDay: -1,
    foxDay: -1,
    selected: null,
    ghost: null,
    paletteOpen: false,
    hover: null,
    message: '',
  };

  // Resource nodes live on their tiles so chopping and mining have a target.
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const t = tiles[y * COLS + x];
      if (t === TILE_TYPES.FOREST) world.nodes.push({ kind: 'tree', tx: x, ty: y, amount: 1, claimedBy: 0 });
      if (t === TILE_TYPES.ROCK) world.nodes.push({ kind: 'rock', tx: x, ty: y, amount: 1, claimedBy: 0 });
      if (t === TILE_TYPES.BERRY) world.nodes.push({ kind: 'bush', tx: x, ty: y, amount: 1, claimedBy: 0 });
    }
  }

  // The opening settlement: hearth, two cottages, a woodcutters' hut, a crop plot.
  placeBuilding(world, 'hearth', 11, 8, true);
  placeBuilding(world, 'house', 9, 7, true);
  placeBuilding(world, 'house', 13, 7, true);
  placeBuilding(world, 'woodhut', 9, 10, true);
  placeBuilding(world, 'farm', 13, 10, true);

  const starters = [
    { name: 'Mira', role: 'woodcutter' },
    { name: 'Tobin', role: 'builder' },
    { name: 'Asha', role: 'farmer' },
    { name: 'Brin', role: 'woodcutter' },
    { name: 'Kess', role: 'miner' },
    { name: 'Jory', role: 'settler' },
  ];
  starters.forEach((s, i) => {
    spawnColonist(world, s.name, s.role, 10 + (i % 4), 8 + Math.floor(i / 4));
  });
  addLog(world, 'The hollow wakes. Six settlers, one hearth, and a long winter ahead.');
  return world;
}

function carvePond(tiles, rng) {
  const cx = 3 + Math.floor(rng() * 2);
  const cy = 2 + Math.floor(rng() * 2);
  for (let y = cy - 1; y <= cy + 1; y += 1) {
    for (let x = cx - 2; x <= cx + 2; x += 1) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) <= 3) tiles[y * COLS + x] = TILE_TYPES.WATER;
    }
  }
}

function scatter(tiles, rng, type, count, minCluster, maxCluster) {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 400) {
    guard += 1;
    const cx = randInt(rng, 1, COLS - 2);
    const cy = randInt(rng, 1, ROWS - 2);
    if (Math.abs(cx - 11) <= 3 && Math.abs(cy - 8) <= 3) continue;
    const size = randInt(rng, minCluster, maxCluster);
    for (let i = 0; i < size && placed < count; i += 1) {
      const x = cx + randInt(rng, -1, 1);
      const y = cy + randInt(rng, -1, 1);
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      if (tiles[y * COLS + x] !== TILE_TYPES.GRASS) continue;
      if (Math.abs(x - 11) <= 2 && Math.abs(y - 8) <= 2) continue;
      tiles[y * COLS + x] = type;
      placed += 1;
    }
  }
}

function dirtClearing(tiles, cx, cy, r) {
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      if (Math.abs(x - cx) + Math.abs(y - cy) <= r && tiles[y * COLS + x] === TILE_TYPES.GRASS) {
        tiles[y * COLS + x] = TILE_TYPES.DIRT;
      }
    }
  }
}

// ---- queries -------------------------------------------------------------

export function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return TILE_TYPES.WATER;
  return world.tiles[ty * COLS + tx];
}

export function buildingAt(world, tx, ty) {
  return world.buildings.find((b) => b.tx === tx && b.ty === ty) ?? null;
}

export function nodeAt(world, tx, ty) {
  return world.nodes.find((n) => n.tx === tx && n.ty === ty && n.amount > 0) ?? null;
}

export function isWalkable(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
  const t = tileAt(world, tx, ty);
  if (t === TILE_TYPES.WATER || t === TILE_TYPES.FOREST || t === TILE_TYPES.ROCK || t === TILE_TYPES.BERRY) return false;
  return buildingAt(world, tx, ty) === null;
}

/** Stockpile caps: wood, stone and food cap out; planks and gold do not. */
export function resourceCap(world, key) {
  if (key === 'planks' || key === 'gold') return Infinity;
  const stores = world.buildings.filter((b) => b.type === 'storage' && b.built).length;
  return TUNE.baseCap + stores * TUNE.storageCapBonus;
}

export function beds(world) {
  return world.buildings
    .filter((b) => b.built)
    .reduce((sum, b) => sum + (BUILDINGS[b.type].beds || 0), 0);
}

export function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / SEASON_DAYS) % 4];
}

export function isWinter(day) {
  return seasonOf(day) === 'Winter';
}

/** 0 = deep night, 1 = full day; used for the light overlay. */
export function daylight(world) {
  const h = world.minutes / 60;
  if (h >= 7 && h < 17) return 1;
  if (h >= 5 && h < 7) return (h - 5) / 2;
  if (h >= 17 && h < 20) return 1 - (h - 17) / 3;
  return 0;
}

export function clockString(world) {
  const h = Math.floor(world.minutes / 60);
  const m = Math.floor(world.minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ---- resources -----------------------------------------------------------

export function canAfford(world, cost) {
  return Object.entries(cost).every(([k, v]) => (world.resources[k] ?? 0) >= v);
}

export function spend(world, cost) {
  Object.entries(cost).forEach(([k, v]) => { world.resources[k] -= v; });
}

export function addResource(world, key, amount) {
  const cap = resourceCap(world, key);
  world.resources[key] = Math.max(0, Math.min(cap, (world.resources[key] ?? 0) + amount));
}

// ---- buildings -----------------------------------------------------------

export function canPlace(world, type, tx, ty) {
  const def = BUILDINGS[type];
  if (!def) return { ok: false, reason: 'Unknown building.' };
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return { ok: false, reason: 'Outside the hollow.' };
  const t = tileAt(world, tx, ty);
  if (t === TILE_TYPES.WATER) return { ok: false, reason: 'Too wet to build on.' };
  if (t === TILE_TYPES.FOREST || t === TILE_TYPES.ROCK || t === TILE_TYPES.BERRY) {
    return { ok: false, reason: 'Clear the ground first.' };
  }
  if (buildingAt(world, tx, ty)) return { ok: false, reason: 'Something stands there already.' };
  if (def.needsRock) {
    const nearRock = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(world, tx + dx, ty + dy) === TILE_TYPES.ROCK);
    if (!nearRock) return { ok: false, reason: 'A mine needs a rock face beside it.' };
  }
  if (!canAfford(world, def.cost)) return { ok: false, reason: 'Not enough stockpiled.' };
  return { ok: true };
}

/** Place a building; `instant` finishes it at once (the opening settlement). */
export function placeBuilding(world, type, tx, ty, instant = false) {
  const def = BUILDINGS[type];
  if (!instant) spend(world, def.cost);
  const b = {
    id: nextBuildingId,
    type,
    tx,
    ty,
    built: instant,
    progress: instant ? 1 : 0,
    growth: 0,
    crop: type === 'farm' ? 'empty' : null,
    claimedBy: 0,
    workTimer: 0,
  };
  nextBuildingId += 1;
  world.buildings.push(b);
  if (type === 'farm') dirtClearing(world.tiles, tx, ty, 0);
  return b;
}

// ---- colonists -----------------------------------------------------------

export function spawnColonist(world, name, role, tx, ty) {
  const c = {
    id: nextColonistId,
    name,
    role,
    x: (tx + 0.5) * 40,
    y: (ty + 0.5) * 40,
    tx,
    ty,
    path: [],
    state: 'idle',
    target: null,
    workTimer: 0,
    workTarget: null,
    carry: null,
    hunger: 20,
    energy: 90,
    health: 100,
    morale: 60,
    housed: false,
    repathIn: 0,
    bob: Math.random() * Math.PI * 2,
  };
  nextColonistId += 1;
  world.colonists.push(c);
  return c;
}

export function nextWandererName(world) {
  const used = new Set(world.colonists.map((c) => c.name));
  return COLONIST_NAMES.find((n) => !used.has(n)) ?? randPick(world.rng, COLONIST_NAMES);
}

// ---- log and toasts ------------------------------------------------------

export function addLog(world, text) {
  world.log.unshift({ day: world.day, text });
  if (world.log.length > 30) world.log.length = 30;
}

export function toast(world, text) {
  world.toasts.push({ text, life: 4 });
  if (world.toasts.length > 4) world.toasts.shift();
}

/** New rock faces surface every so often: stone is scarce, never endless. */
export function surfaceRocks(world, count) {
  const rng = world.rng;
  let placed = 0;
  for (let i = 0; i < 20 && placed < count; i += 1) {
    const x = randInt(rng, 1, COLS - 2);
    const y = randInt(rng, 1, ROWS - 2);
    if (world.tiles[y * COLS + x] !== TILE_TYPES.GRASS) continue;
    if (buildingAt(world, x, y)) continue;
    if (Math.abs(x - 11) <= 2 && Math.abs(y - 8) <= 2) continue;
    world.tiles[y * COLS + x] = TILE_TYPES.ROCK;
    world.nodes.push({ kind: 'rock', tx: x, ty: y, amount: 1, claimedBy: 0 });
    placed += 1;
  }
  if (placed > 0) addLog(world, 'The earth shifted in the night — new rock faces show on the hillside.');
}

/** Regrow a few trees each morning except in winter, when nothing grows. */
export function regrow(world) {
  if (isWinter(world.day)) return;
  const rng = world.rng;
  let grown = 0;
  for (let i = 0; i < 8 && grown < 6; i += 1) {
    const x = randInt(rng, 1, COLS - 2);
    const y = randInt(rng, 1, ROWS - 2);
    if (world.tiles[y * COLS + x] !== TILE_TYPES.GRASS) continue;
    if (buildingAt(world, x, y)) continue;
    if (Math.abs(x - 11) <= 2 && Math.abs(y - 8) <= 2) continue;
    world.tiles[y * COLS + x] = TILE_TYPES.FOREST;
    world.nodes.push({ kind: 'tree', tx: x, ty: y, amount: 1, claimedBy: 0 });
    grown += 1;
  }
  if (grown > 0 && chance(rng, 0.5)) addLog(world, 'New saplings push up through the thawed earth.');
}
