// The calendar: days, seasons, traders, wanderers, and the events that test
// the settlement. One job: everything that happens because time passed,
// including winning and losing.

import { FINAL_DAY, SEASON_DAYS, TUNE, WIN_FOOD, WIN_POPULATION } from './config.js';
import {
  addLog, addResource, beds, isWinter, nextWandererName, regrow, seasonOf, spawnColonist, surfaceRocks, toast,
} from './world.js';
import { countBuilt } from './buildings.js';

/** Advance the clock by `dt` game minutes; roll days over as they pass. */
export function advanceClock(world, dt) {
  const before = world.minutes + world.day * 1440;
  world.minutes += dt;
  while (world.minutes >= 1440) {
    world.minutes -= 1440;
    world.day += 1;
    onNewDay(world);
  }
  void before;
}

function onNewDay(world) {
  const day = world.day;
  const season = seasonOf(day);
  regrow(world);
  if (day % SEASON_DAYS === 1 && day > 1) {
    addLog(world, `A new season turns: ${season} settles over the hollow.`);
    toast(world, `${season} has come — Day ${day}`);
  }
  // The market sells surplus every morning.
  const market = countBuilt(world, 'market');
  if (market > 0) {
    addResource(world, 'gold', TUNE.marketGoldPerDay * market);
  }
  // Fresh rock faces surface every eight days, so stone never runs dry for good.
  if (day % 8 === 0) surfaceRocks(world, 2);
  // A wanderer joins when there is a bed, food to spare, and a few days have passed.
  if (day - world.lastWandererDay >= TUNE.wandererEveryDays
    && world.colonists.length < 16
    && beds(world) > world.colonists.length
    && world.resources.food >= 15) {
    world.lastWandererDay = day;
    const name = nextWandererName(world);
    const c = spawnColonist(world, name, 'settler', 0, 9);
    c.state = 'idle';
    world.stats.wanderers += 1;
    addLog(world, `${name} wandered in from the old road and asked to stay.`);
    toast(world, `${name} has joined the hollow!`);
  }
  // The travelling trader, every six days from day 6.
  if (day >= 6 && day % TUNE.traderEveryDays === 0) {
    world.traderHere = true;
    world.traderDay = day;
    world.stats.traders += 1;
    addLog(world, 'A trader has set up by the old road — coin for goods, goods for coin.');
    toast(world, 'The trader is here! Open the market stall.');
  }
  // The fox, once, on day 9: it steals food unless the hollow is watchful.
  if (day === 9 && world.foxDay === -1) {
    world.foxDay = day;
    const stolen = Math.min(6, world.resources.food);
    world.resources.food -= stolen;
    addLog(world, `A fox slipped into the storehouse at night and stole ${stolen} food.`);
    toast(world, `A fox stole ${stolen} food in the night!`);
  }
  // The cold snap, once, in the first week of winter: everyone eats double today.
  if (isWinter(day) && day % SEASON_DAYS === 3 && world.coldSnapDay !== day) {
    world.coldSnapDay = day;
    addLog(world, 'A cold snap grips the hollow — every colonist eats double today.');
    toast(world, 'Cold snap! Rations are doubled today.');
    for (const c of world.colonists) c.hunger = Math.min(100, c.hunger + 30);
  }
  checkEndings(world);
}

function checkEndings(world) {
  if (world.over || world.staging) return;
  if (world.colonists.length >= WIN_POPULATION && world.resources.food >= WIN_FOOD) {
    world.over = true;
    world.won = true;
    addLog(world, `The hollow thrives: ${world.colonists.length} souls and a full storehouse.`);
    return;
  }
  if (world.colonists.length === 0) {
    world.over = true;
    world.lost = true;
    addLog(world, 'The last colonist left. The hearth has gone cold.');
    return;
  }
  if (world.day > FINAL_DAY && !world.won) {
    world.over = true;
    world.lost = true;
    addLog(world, 'Winter ended, and the hollow never grew enough to thrive.');
  }
}

/** Trade offers while the trader is in the hollow. */
export const TRADES = [
  { id: 'sell-wood', label: 'Sell 10 wood', cost: { wood: 10 }, gain: { gold: 10 } },
  { id: 'sell-planks', label: 'Sell 5 planks', cost: { planks: 5 }, gain: { gold: 12 } },
  { id: 'buy-food', label: 'Buy 15 food', cost: { gold: 10 }, gain: { food: 15 } },
  { id: 'buy-stone', label: 'Buy 10 stone', cost: { gold: 8 }, gain: { stone: 10 } },
];

export function doTrade(world, tradeId) {
  const trade = TRADES.find((t) => t.id === tradeId);
  if (!trade || !world.traderHere) return false;
  const canPay = Object.entries(trade.cost).every(([k, v]) => (world.resources[k] ?? 0) >= v);
  if (!canPay) return false;
  Object.entries(trade.cost).forEach(([k, v]) => { world.resources[k] -= v; });
  Object.entries(trade.gain).forEach(([k, v]) => addResource(world, k, v));
  addLog(world, `Traded with the traveller: ${trade.label}.`);
  return true;
}

/** Send the trader on his way at dawn the next day. */
export function updateTrader(world) {
  if (world.traderHere && world.day > world.traderDay) {
    world.traderHere = false;
    addLog(world, 'The trader packed up and took the old road south.');
  }
}
