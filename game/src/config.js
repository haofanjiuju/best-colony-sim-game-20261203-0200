// Emberfall Hollow — tuning tables: map, calendar, buildings, roles, names.
// One job: every number the rest of the game reads lives here, so balance
// changes never touch the simulation code.

export const TILE = 40;
export const COLS = 24;
export const ROWS = 18;
export const MAP_W = COLS * TILE;
export const MAP_H = ROWS * TILE;

/** Game minutes that pass per real second at speed 1: a day lasts 36 s. */
export const MINUTES_PER_SECOND = 40;
export const DAY_MINUTES = 1440;
export const SEASON_DAYS = 10;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_ICONS = ['🌱', '☀️', '🍂', '❄️'];
export const FINAL_DAY = 40;
export const WIN_POPULATION = 12;
export const WIN_FOOD = 120;

export const TILE_TYPES = { GRASS: 0, FOREST: 1, ROCK: 2, BERRY: 3, WATER: 4, DIRT: 5 };

/** Buildings: id, display name, icon, cost, beds, work slots, flavour. */
export const BUILDINGS = {
  hearth: {
    id: 'hearth', name: 'Hearth Hall', icon: '🔥',
    cost: { wood: 0, stone: 0, planks: 0, gold: 0 },
    beds: 0, slots: 0, unique: true,
    desc: 'The heart of the hollow. Colonists eat and gather here.',
  },
  house: {
    id: 'house', name: 'Cottage', icon: '🏠',
    cost: { wood: 20, stone: 5, planks: 0, gold: 0 },
    beds: 2, slots: 0, hotkey: '1',
    desc: 'Beds for 2 colonists. A colonist without a bed sleeps rough and works slower.',
  },
  farm: {
    id: 'farm', name: 'Crop Plot', icon: '🌾',
    cost: { wood: 10, stone: 0, planks: 0, gold: 0 },
    beds: 0, slots: 1, hotkey: '2',
    desc: 'Farmers plant, tend and harvest it. A ripe plot yields 8 food.',
  },
  woodhut: {
    id: 'woodhut', name: "Woodcutters' Hut", icon: '🪓',
    cost: { wood: 10, stone: 0, planks: 0, gold: 0 },
    beds: 0, slots: 2, hotkey: '3',
    desc: 'Woodcutters work from here. Each tree they fell yields 4 wood.',
  },
  mine: {
    id: 'mine', name: 'Stone Mine', icon: '⛏️',
    cost: { wood: 15, stone: 5, planks: 0, gold: 0 },
    beds: 0, slots: 2, hotkey: '4', needsRock: true,
    desc: 'Miners dig stone here, day after day. Must sit beside a rock tile.',
  },
  sawmill: {
    id: 'sawmill', name: 'Sawmill', icon: '🪵',
    cost: { wood: 15, stone: 10, planks: 0, gold: 0 },
    beds: 0, slots: 1, hotkey: '5',
    desc: 'A sawyer turns 2 wood into 1 plank. Planks build the finer things.',
  },
  bakery: {
    id: 'bakery', name: 'Bakery', icon: '🍞',
    cost: { wood: 15, stone: 10, planks: 0, gold: 0 },
    beds: 0, slots: 1, hotkey: '6',
    desc: 'A baker turns 1 wood and stored grain into 2 food. Keeps winter survivable.',
  },
  storage: {
    id: 'storage', name: 'Storehouse', icon: '📦',
    cost: { wood: 10, stone: 0, planks: 0, gold: 0 },
    beds: 0, slots: 0, hotkey: '7',
    desc: 'Raises the stockpile cap for wood, stone and food by 150 each.',
  },
  well: {
    id: 'well', name: 'Well', icon: '💧',
    cost: { wood: 5, stone: 5, planks: 0, gold: 0 },
    beds: 0, slots: 0, hotkey: '8',
    desc: 'Crop plots within 3 tiles grow half again as fast. Raises spirits.',
  },
  market: {
    id: 'market', name: 'Market Stall', icon: '🏪',
    cost: { wood: 10, stone: 5, planks: 0, gold: 0 },
    beds: 0, slots: 0, hotkey: '9',
    desc: 'Sells the hollow’s surplus for 2 gold a day and draws the travelling trader.',
  },
};

/** Build order in the palette (hearth is pre-placed, never built). */
export const BUILD_ORDER = ['house', 'farm', 'woodhut', 'mine', 'sawmill', 'bakery', 'storage', 'well', 'market'];

export const ROLES = {
  settler: { name: 'Settler', icon: '🧑', color: '#8a7a5c', desc: 'Does odd jobs and helps raise new buildings.' },
  woodcutter: { name: 'Woodcutter', icon: '🪓', color: '#3f7d3a', desc: 'Fells trees and hauls the wood home.' },
  miner: { name: 'Miner', icon: '⛏️', color: '#6b6f76', desc: 'Digs stone from the rock face.' },
  farmer: { name: 'Farmer', icon: '🌾', color: '#b8862e', desc: 'Plants, tends and harvests crop plots.' },
  sawyer: { name: 'Sawyer', icon: '🪵', color: '#a0662c', desc: 'Saws wood into planks at the sawmill.' },
  baker: { name: 'Baker', icon: '🍞', color: '#c98a4b', desc: 'Bakes bread at the bakery.' },
  builder: { name: 'Builder', icon: '🔨', color: '#4a6b8a', desc: 'Raises new buildings. Nothing gets built without one.' },
};

export const COLONIST_NAMES = [
  'Mira', 'Tobin', 'Asha', 'Brin', 'Kess', 'Jory',
  'Sable', 'Fen', 'Odell', 'Wren', 'Cass', 'Pike',
  'Hazel', 'Rook', 'Tamsin', 'Bram',
];

/** Tuning the colonist simulation reads. */
export const TUNE = {
  walkTilesPerMinute: 0.085,
  chopMinutes: 45,
  mineMinutes: 60,
  mineMinutes: 90,
  tendMinutes: 30,
  harvestMinutes: 40,
  sawMinutes: 60,
  bakeMinutes: 45,
  buildWorkMinutes: 120,
  treeWood: 4,
  rockStone: 4,
  bushFood: 3,
  farmFood: 6,
  sawWoodIn: 2,
  sawPlanksOut: 1,
  bakeWoodIn: 1,
  bakeFoodOut: 2,
  hungerPerHour: 1.5,
  hungerPerHourWinter: 2.25,
  energyPerHour: 1.0,
  eatThreshold: 60,
  sleepEnergy: 30,
  healthLossPerHour: 2,
  healthGainPerHour: 1,
  wandererEveryDays: 5,
  traderEveryDays: 6,
  marketGoldPerDay: 2,
  baseCap: 150,
  storageCapBonus: 150,
};
