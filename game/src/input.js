// Input: mouse and keyboard. One job: turn clicks and keys into game
// actions — pick a colonist, pick a building, place the build ghost, pause,
// change speed, open the build palette — and keep the HUD in step.

import { BUILD_ORDER, BUILDINGS, TILE } from './config.js';
import { buildingAt, canPlace, placeBuilding, toast } from './world.js';
import { playSound } from './audio.js';

/**
 * Wire the canvas and the keyboard. `hooks` is what input cannot do itself:
 * refreshUI() redraws the side panels, toggleHelp() shows the how-to.
 */
export function bindInput(canvas, world, hooks) {
  const toTile = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      tx: Math.floor((event.clientX - rect.left) / TILE),
      ty: Math.floor((event.clientY - rect.top) / TILE),
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  canvas.addEventListener('mousemove', (event) => {
    const { tx, ty } = toTile(event);
    world.hover = { tx, ty };
    if (world.ghost) {
      world.ghost.tx = tx;
      world.ghost.ty = ty;
      world.ghost.valid = canPlace(world, world.ghost.type, tx, ty).ok;
    }
  });

  canvas.addEventListener('mouseleave', () => { world.hover = null; });

  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    cancelGhost(world);
    hooks.refreshUI();
  });

  canvas.addEventListener('click', (event) => {
    const { tx, ty, x, y } = toTile(event);
    if (world.ghost) {
      tryPlace(world, tx, ty);
      hooks.refreshUI();
      return;
    }
    const colonist = world.colonists.find((c) => Math.hypot(c.x - x, c.y - y) < 15);
    if (colonist) {
      world.selected = { kind: 'colonist', id: colonist.id };
      playSound('click');
      hooks.refreshUI();
      return;
    }
    const building = buildingAt(world, tx, ty);
    if (building) {
      world.selected = { kind: 'building', id: building.id };
      playSound('click');
      hooks.refreshUI();
      return;
    }
    world.selected = { kind: 'tile', tx, ty };
    hooks.refreshUI();
  });

  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      event.preventDefault();
      world.paused = !world.paused;
      hooks.refreshUI();
      return;
    }
    if (key === 'escape') {
      if (world.ghost) cancelGhost(world);
      else if (world.paletteOpen) world.paletteOpen = false;
      else world.selected = null;
      hooks.refreshUI();
      return;
    }
    if (key === 'b') {
      world.paletteOpen = !world.paletteOpen;
      if (!world.paletteOpen) cancelGhost(world);
      playSound('click');
      hooks.refreshUI();
      return;
    }
    if (key === 'm') {
      hooks.toggleMute();
      hooks.refreshUI();
      return;
    }
    if (key === 'h' || key === '?') {
      hooks.toggleHelp();
      return;
    }
    if (key === '+' || key === '=') {
      world.speed = world.speed >= 3 ? 1 : world.speed + 1;
      hooks.refreshUI();
      return;
    }
    if (key === '-') {
      world.speed = world.speed <= 1 ? 3 : world.speed - 1;
      hooks.refreshUI();
      return;
    }
    if (/^[1-9]$/.test(key)) {
      const n = Number(key);
      if (world.paletteOpen) {
        const type = BUILD_ORDER[n - 1];
        if (type) startGhost(world, type);
        hooks.refreshUI();
      } else if (n <= 3) {
        world.speed = n;
        world.paused = false;
        hooks.refreshUI();
      }
    }
  });
}

export function cancelGhost(world) {
  world.ghost = null;
}

export function startGhost(world, type) {
  const def = BUILDINGS[type];
  if (!def) return;
  if (!world.paletteOpen) world.paletteOpen = true;
  world.ghost = { type, tx: 11, ty: 8, valid: false };
  playSound('click');
}

function tryPlace(world, tx, ty) {
  const type = world.ghost.type;
  const check = canPlace(world, type, tx, ty);
  if (!check.ok) {
    toast(world, check.reason);
    playSound('error');
    return;
  }
  placeBuilding(world, type, tx, ty);
  playSound('build');
  toast(world, `${BUILDINGS[type].name} started — a builder will raise it.`);
}
