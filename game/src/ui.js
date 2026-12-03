// The HUD: everything around the map. One job: keep the top bar, the build
// palette, the colonist roster, the selection panel, the objectives and the
// event log showing the truth of the world, and hand the player's clicks
// back to the game.

import {
  BUILD_ORDER, BUILDINGS, FINAL_DAY, ROLES, SEASON_DAYS, SEASON_ICONS,
  WIN_FOOD, WIN_POPULATION,
} from './config.js';
import { beds, canAfford, clockString, seasonOf } from './world.js';
import { statusText } from './colonists.js';
import { TRADES, doTrade } from './economy.js';
import { playSound, setMuted } from './audio.js';
import { cancelGhost, startGhost } from './input.js';

let lastRosterSig = '';
let lastLogSig = '';
let lastObjectivesSig = '';

/** Build the static parts once and wire every button. `actions` come from main.js. */
export function buildUI(world, actions) {
  const palette = document.getElementById('build-cards');
  palette.innerHTML = '';
  for (const type of BUILD_ORDER) {
    const def = BUILDINGS[type];
    const card = document.createElement('button');
    card.className = 'build-card';
    card.dataset.type = type;
    card.innerHTML = `
      <span class="build-icon">${def.icon}</span>
      <span class="build-name">${def.name}</span>
      <span class="build-cost">${costString(def.cost)}</span>
      <span class="build-key">${def.hotkey ?? ''}</span>
      <span class="build-desc">${def.desc}</span>`;
    card.addEventListener('click', () => {
      startGhost(world, type);
      actions.refreshUI();
    });
    palette.appendChild(card);
  }

  document.getElementById('build-btn').addEventListener('click', () => {
    world.paletteOpen = !world.paletteOpen;
    if (!world.paletteOpen) cancelGhost(world);
    playSound('click');
    actions.refreshUI();
  });
  document.getElementById('palette-close').addEventListener('click', () => {
    world.paletteOpen = false;
    cancelGhost(world);
    actions.refreshUI();
  });
  document.getElementById('pause-btn').addEventListener('click', () => {
    world.paused = !world.paused;
    actions.refreshUI();
  });
  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      world.speed = Number(btn.dataset.speed);
      world.paused = false;
      actions.refreshUI();
    });
  });
  document.getElementById('mute-btn').addEventListener('click', () => {
    actions.toggleMute();
    actions.refreshUI();
  });
  document.getElementById('help-btn').addEventListener('click', () => actions.toggleHelp());
  document.getElementById('help-close').addEventListener('click', () => actions.toggleHelp());
  document.getElementById('end-restart').addEventListener('click', () => actions.restart());

  document.getElementById('colonist-list').addEventListener('click', (event) => {
    const row = event.target.closest('[data-colonist]');
    if (!row) return;
    world.selected = { kind: 'colonist', id: Number(row.dataset.colonist) };
    playSound('click');
    actions.refreshUI();
  });
  document.getElementById('selected-panel').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-role]');
    if (!btn) return;
    const id = Number(btn.dataset.colonist);
    const colonist = world.colonists.find((c) => c.id === id);
    if (colonist) {
      colonist.role = btn.dataset.role;
      colonist.state = 'idle';
      colonist.workTarget = null;
      playSound('click');
      actions.refreshUI();
    }
  });
  document.getElementById('trader-deals').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-trade]');
    if (!btn) return;
    if (doTrade(world, btn.dataset.trade)) playSound('coin');
    else playSound('error');
    actions.refreshUI();
  });
}

function costString(cost) {
  const parts = [];
  if (cost.wood) parts.push(`🌲${cost.wood}`);
  if (cost.stone) parts.push(`🪨${cost.stone}`);
  if (cost.planks) parts.push(`🪵${cost.planks}`);
  if (cost.gold) parts.push(`🪙${cost.gold}`);
  return parts.length ? parts.join(' ') : 'Free';
}

/** Refresh every live number and list from the world. Cheap enough to call often. */
export function refreshUI(world) {
  setText('res-wood', world.resources.wood);
  setText('res-stone', world.resources.stone);
  setText('res-food', world.resources.food);
  setText('res-planks', world.resources.planks);
  setText('res-gold', world.resources.gold);
  document.getElementById('res-food').parentElement.classList.toggle('low', world.resources.food < 10);
  document.getElementById('res-wood').parentElement.classList.toggle('low', world.resources.wood < 5);
  setText('pop-count', `${world.colonists.length}/${beds(world)}`);
  setText('day-label', `Day ${world.day}`);
  const seasonIndex = Math.floor((world.day - 1) / SEASON_DAYS) % 4;
  setText('season-label', `${SEASON_ICONS[seasonIndex]} ${seasonOf(world.day)}`);
  setText('clock-label', clockString(world));
  document.getElementById('day-progress').style.width = `${(world.minutes / 1440) * 100}%`;
  document.getElementById('pause-btn').textContent = world.paused ? '▶' : '⏸';
  document.getElementById('mute-btn').textContent = world.muted ? '🔇' : '🔊';
  document.querySelectorAll('.speed-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.speed) === world.speed && !world.paused);
  });
  document.getElementById('build-btn').classList.toggle('active', world.paletteOpen);
  document.getElementById('build-palette').classList.toggle('open', world.paletteOpen);

  document.querySelectorAll('.build-card').forEach((card) => {
    const def = BUILDINGS[card.dataset.type];
    card.classList.toggle('unaffordable', !canAfford(world, def.cost));
    card.classList.toggle('ghosting', world.ghost?.type === card.dataset.type);
  });

  refreshRoster(world);
  refreshSelected(world);
  refreshObjectives(world);
  refreshLog(world);
  refreshToasts(world);
  refreshTrader(world);
  if (world.over) showEnd(world);
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el && el.textContent !== String(value)) el.textContent = String(value);
}

function refreshRoster(world) {
  const sig = world.colonists.map((c) => `${c.id}:${c.role}:${c.state}:${c.hunger | 0}:${c.health | 0}`).join('|');
  if (sig === lastRosterSig) return;
  lastRosterSig = sig;
  const list = document.getElementById('colonist-list');
  list.innerHTML = world.colonists.map((c) => {
    const role = ROLES[c.role];
    const selected = world.selected?.kind === 'colonist' && world.selected.id === c.id;
    return `<div class="colonist-row${selected ? ' selected' : ''}" data-colonist="${c.id}">
      <span class="c-icon">${role.icon}</span>
      <span class="c-name">${c.name}</span>
      <span class="c-role">${role.name}</span>
      <span class="c-status">${statusText(c)}</span>
      <span class="c-bars" title="Hunger ${Math.round(c.hunger)} · Health ${Math.round(c.health)}">
        <span class="bar hunger" style="width:${Math.round(c.hunger)}%"></span>
        <span class="bar health" style="width:${Math.round(c.health)}%"></span>
      </span>
    </div>`;
  }).join('');
}

function refreshSelected(world) {
  const panel = document.getElementById('selected-panel');
  const sel = world.selected;
  if (!sel) {
    panel.innerHTML = '<p class="hint">Click a colonist or a building to inspect it. Press <b>B</b> to build.</p>';
    return;
  }
  if (sel.kind === 'colonist') {
    const c = world.colonists.find((x) => x.id === sel.id);
    if (!c) { world.selected = null; return; }
    const role = ROLES[c.role];
    panel.innerHTML = `
      <h3>${role.icon} ${c.name} <span class="sub">${role.name}</span></h3>
      <p>${statusText(c)} · Hunger ${Math.round(c.hunger)} · Energy ${Math.round(c.energy)} · Health ${Math.round(c.health)} · Morale ${Math.round(c.morale)}</p>
      <p class="sub">${c.housed ? 'Has a bed.' : 'No bed — sleeps rough.'}${c.carry ? ` Carrying ${c.carry.amount} ${c.carry.key}.` : ''}</p>
      <div class="role-buttons">${Object.entries(ROLES).map(([id, r]) => `
        <button data-role="${id}" data-colonist="${c.id}" class="${c.role === id ? 'active' : ''}" title="${r.desc}">${r.icon} ${r.name}</button>`).join('')}
      </div>`;
    return;
  }
  if (sel.kind === 'building') {
    const b = world.buildings.find((x) => x.id === sel.id);
    if (!b) { world.selected = null; return; }
    const def = BUILDINGS[b.type];
    let detail = '';
    if (!b.built) detail = `Under construction — ${Math.round(b.progress * 100)}% raised.`;
    else if (b.type === 'farm') detail = b.crop === 'ready' ? 'Ripe! A farmer can harvest it now.' : b.crop === 'growing' ? `Growing — ${Math.round(b.growth * 100)}% grown.` : 'Empty — a farmer will plant it.';
    else if (b.type === 'house') detail = `Beds for ${def.beds} colonists.`;
    else if (def.slots) detail = `Work slots: ${def.slots}.`;
    else detail = def.desc;
    panel.innerHTML = `<h3>${def.icon} ${def.name}</h3><p>${detail}</p>`;
    return;
  }
  const t = sel;
  panel.innerHTML = `<h3>🗺️ Tile ${t.tx}, ${t.ty}</h3><p class="sub">Open ground. Press <b>B</b> and pick a building to raise something here.</p>`;
}

function refreshObjectives(world) {
  const items = [
    { done: world.colonists.length >= WIN_POPULATION, text: `Grow to ${WIN_POPULATION} colonists (${world.colonists.length}/${WIN_POPULATION})` },
    { done: world.resources.food >= WIN_FOOD, text: `Stockpile ${WIN_FOOD} food (${world.resources.food}/${WIN_FOOD})` },
    { done: false, text: `Survive to the end of Winter — Day ${FINAL_DAY} (now Day ${world.day})` },
  ];
  const sig = items.map((i) => `${i.done}:${i.text}`).join('|');
  if (sig === lastObjectivesSig) return;
  lastObjectivesSig = sig;
  document.getElementById('objectives').innerHTML = items.map((i) => `
    <li class="${i.done ? 'done' : ''}">${i.done ? '✅' : '▢'} ${i.text}</li>`).join('');
}

function refreshLog(world) {
  const sig = world.log.slice(0, 6).map((e) => `${e.day}:${e.text}`).join('|');
  if (sig === lastLogSig) return;
  lastLogSig = sig;
  document.getElementById('event-log').innerHTML = world.log.slice(0, 6).map((e) => `
    <li><b>Day ${e.day}</b> — ${e.text}</li>`).join('');
}

function refreshToasts(world) {
  const box = document.getElementById('toasts');
  box.innerHTML = world.toasts.map((t) => `<div class="toast">${t.text}</div>`).join('');
}

function refreshTrader(world) {
  const panel = document.getElementById('trader-panel');
  panel.classList.toggle('open', world.traderHere);
  if (!world.traderHere) return;
  document.getElementById('trader-deals').innerHTML = TRADES.map((t) => {
    const canPay = Object.entries(t.cost).every(([k, v]) => (world.resources[k] ?? 0) >= v);
    return `<button data-trade="${t.id}" ${canPay ? '' : 'disabled'}>${t.label} → ${gainString(t.gain)}</button>`;
  }).join('');
}

function gainString(gain) {
  return Object.entries(gain).map(([k, v]) => `${k === 'gold' ? '🪙' : k === 'food' ? '🌾' : '🪵'}${v}`).join(' ');
}

function showEnd(world) {
  const overlay = document.getElementById('end-overlay');
  overlay.classList.add('open');
  document.getElementById('end-title').textContent = world.won ? '🏆 The Hollow Thrives!' : '🥀 The Hearth Has Gone Cold';
  document.getElementById('end-text').textContent = world.won
    ? `Day ${world.day}: ${world.colonists.length} colonists call Emberfall Hollow home, and the storehouse overflows. You built a settlement that lasts.`
    : `Day ${world.day}: the hollow could not hold together. ${world.stats.built} buildings raised, ${world.stats.chopped} trees felled, ${world.stats.harvested} harvests brought in — try again, and mind the food.`;
  if (world.won) playSound('win');
}

export function toggleMute(world) {
  world.muted = !world.muted;
  setMuted(world.muted);
}
