// Rendering: the whole settlement on one canvas. One job: draw the world
// top-down — terrain, trees, buildings, colonists with their names and what
// they are doing, the build ghost, and the light of the hour — so a
// screenshot reads as a colony sim at a glance.

import { BUILDINGS, COLS, ROLES, ROWS, TILE, TILE_TYPES } from './config.js';
import { daylight, isWinter } from './world.js';

const GRASS_A = '#7fae56';
const GRASS_B = '#74a24c';
const DIRT = '#a98a5f';
const WATER = '#4d8fb8';
const WATER_DEEP = '#3f7ba3';

const STATUS_ICON = {
  'chopping wood': '🪓', 'mining stone': '⛏️', 'picking berries': '🫐',
  'raising a building': '🔨', 'harvesting wheat': '🌾', 'tending crops': '🌱',
  'sawing planks': '🪵', 'baking bread': '🍞', 'hauling the harvest home': '📦',
};

/** Draw the whole scene. `now` is wall-clock seconds, for water and smoke. */
export function drawWorld(ctx, world, now) {
  drawTerrain(ctx, world, now);
  drawNodes(ctx, world);
  drawBuildings(ctx, world, now);
  drawColonists(ctx, world, now);
  drawFx(ctx, world);
  drawOverlays(ctx, world, now);
}

function drawTerrain(ctx, world, now) {
  const winter = isWinter(world.day);
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const t = world.tiles[y * COLS + x];
      const s = world.shade[y * COLS + x];
      const px = x * TILE;
      const py = y * TILE;
      if (t === TILE_TYPES.WATER) {
        ctx.fillStyle = WATER;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = WATER_DEEP;
        const w = Math.sin(now * 1.2 + x * 1.7 + y * 0.9) * 3;
        ctx.fillRect(px + 6, py + 12 + w, TILE - 12, 3);
        ctx.fillRect(px + 10, py + 26 - w, TILE - 20, 3);
        continue;
      }
      if (winter) {
        ctx.fillStyle = s > 0.5 ? '#e8eef2' : '#dde6ec';
      } else if (t === TILE_TYPES.DIRT) {
        ctx.fillStyle = s > 0.5 ? DIRT : '#9d7f56';
      } else {
        ctx.fillStyle = s > 0.5 ? GRASS_A : GRASS_B;
      }
      ctx.fillRect(px, py, TILE, TILE);
      if (t === TILE_TYPES.GRASS && s > 0.82) {
        ctx.fillStyle = winter ? '#c9d6c9' : '#6b9a48';
        ctx.fillRect(px + 8 + (s * 20 | 0), py + 10, 3, 6);
        ctx.fillRect(px + 22, py + 24, 3, 6);
      }
    }
  }
}

function drawNodes(ctx, world) {
  const winter = isWinter(world.day);
  for (const n of world.nodes) {
    if (n.amount <= 0) continue;
    const cx = (n.tx + 0.5) * TILE;
    const cy = (n.ty + 0.5) * TILE;
    if (n.kind === 'tree') {
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(cx - 3, cy - 2, 6, 14);
      ctx.fillStyle = winter ? '#7d9b7a' : '#2f6b2f';
      ctx.beginPath(); ctx.arc(cx - 7, cy - 8, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 7, cy - 8, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = winter ? '#93b08e' : '#3f8a3a';
      ctx.beginPath(); ctx.arc(cx, cy - 14, 11, 0, Math.PI * 2); ctx.fill();
    } else if (n.kind === 'rock') {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.moveTo(cx - 13, cy + 8); ctx.lineTo(cx - 9, cy - 10); ctx.lineTo(cx + 4, cy - 13);
      ctx.lineTo(cx + 13, cy - 2); ctx.lineTo(cx + 10, cy + 9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a9a9b0';
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 10); ctx.lineTo(cx + 4, cy - 13); ctx.lineTo(cx + 6, cy - 4); ctx.lineTo(cx - 4, cy - 2);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#2f6b2f';
      ctx.beginPath(); ctx.arc(cx - 6, cy + 2, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 6, cy + 2, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = winter ? '#c94f5e' : '#d94f5e';
      ctx.beginPath(); ctx.arc(cx - 6, cy - 1, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 5, cy + 3, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 1, cy - 4, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawBuildings(ctx, world, now) {
  const night = daylight(world) < 0.4;
  for (const b of world.buildings) {
    const px = b.tx * TILE;
    const py = b.ty * TILE;
    if (!b.built) {
      drawConstruction(ctx, px, py, b.progress);
      continue;
    }
    switch (b.type) {
      case 'hearth': drawHearth(ctx, px, py, night); break;
      case 'house': drawHouse(ctx, px, py, night); break;
      case 'farm': drawFarm(ctx, px, py, b); break;
      case 'woodhut': drawWoodhut(ctx, px, py); break;
      case 'mine': drawMine(ctx, px, py); break;
      case 'sawmill': drawSawmill(ctx, px, py, now); break;
      case 'bakery': drawBakery(ctx, px, py, night); break;
      case 'storage': drawStorage(ctx, px, py); break;
      case 'well': drawWell(ctx, px, py); break;
      case 'market': drawMarket(ctx, px, py); break;
      default: break;
    }
    if (b.type === 'farm' && b.crop === 'ready') {
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', px + TILE / 2, py - 2);
    }
  }
}

function roof(ctx, px, py, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(px - 2, py + 16); ctx.lineTo(px + TILE / 2, py - 2); ctx.lineTo(px + TILE + 2, py + 16);
  ctx.closePath(); ctx.fill();
}

function windowGlow(ctx, x, y, night) {
  ctx.fillStyle = night ? '#ffd94d' : '#3a2f22';
  ctx.fillRect(x, y, 7, 8);
}

function drawHearth(ctx, px, py, night) {
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(px + 2, py + 10, TILE - 4, TILE - 12);
  roof(ctx, px, py + 12, '#5d3f27');
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(px + 28, py - 4, 6, 12);
  ctx.fillStyle = '#3a2f22';
  ctx.fillRect(px + 16, py + 26, 9, 12);
  windowGlow(ctx, px + 7, py + 22, night);
  windowGlow(ctx, px + 26, py + 22, night);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.arc(px + 20, py + 32, 3, 0, Math.PI * 2); ctx.fill();
}

function drawHouse(ctx, px, py, night) {
  ctx.fillStyle = '#d9c49a';
  ctx.fillRect(px + 3, py + 12, TILE - 6, TILE - 14);
  roof(ctx, px, py + 14, '#a8542f');
  ctx.fillStyle = '#5d3f27';
  ctx.fillRect(px + 16, py + 26, 8, 12);
  windowGlow(ctx, px + 7, py + 24, night);
  windowGlow(ctx, px + 27, py + 24, night);
}

function drawFarm(ctx, px, py, b) {
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(px + 2, py + 4, TILE - 4, TILE - 6);
  ctx.fillStyle = '#6e4f2e';
  for (let r = 0; r < 3; r += 1) ctx.fillRect(px + 4, py + 10 + r * 9, TILE - 8, 3);
  if (b.crop === 'growing' || b.crop === 'ready') {
    const h = b.crop === 'ready' ? 12 : 4 + b.growth * 8;
    ctx.strokeStyle = b.crop === 'ready' ? '#d9a83c' : '#4e8a3a';
    ctx.lineWidth = 2;
    for (let r = 0; r < 3; r += 1) {
      for (let i = 0; i < 4; i += 1) {
        const x = px + 8 + i * 9;
        const y = py + 10 + r * 9;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
      }
    }
  }
}

function drawWoodhut(ctx, px, py) {
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(px + 3, py + 12, TILE - 6, TILE - 14);
  roof(ctx, px, py + 14, '#4e3a22');
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(px + 24, py + 28, 12, 4);
  ctx.fillRect(px + 26, py + 24, 12, 4);
  ctx.fillStyle = '#3f8a3a';
  ctx.beginPath(); ctx.arc(px + 10, py + 30, 5, 0, Math.PI * 2); ctx.fill();
}

function drawMine(ctx, px, py) {
  ctx.fillStyle = '#6e6e76';
  ctx.fillRect(px + 2, py + 4, TILE - 4, TILE - 6);
  ctx.fillStyle = '#2b2b30';
  ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE - 8, 11, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#8d8d94';
  ctx.fillRect(px + 5, py + 6, 8, 6);
  ctx.fillRect(px + 27, py + 8, 7, 5);
}

function drawSawmill(ctx, px, py, now) {
  ctx.fillStyle = '#9a7a4a';
  ctx.fillRect(px + 3, py + 12, TILE - 6, TILE - 14);
  roof(ctx, px, py + 14, '#5d3f27');
  ctx.save();
  ctx.translate(px + 12, py + 26);
  ctx.rotate(now * 2);
  ctx.fillStyle = '#c9c9cf';
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#c9a86a';
  ctx.fillRect(px + 24, py + 30, 12, 4);
  ctx.fillRect(px + 26, py + 26, 12, 4);
}

function drawBakery(ctx, px, py, night) {
  ctx.fillStyle = '#d9b98a';
  ctx.fillRect(px + 3, py + 12, TILE - 6, TILE - 14);
  roof(ctx, px, py + 14, '#8a4a2f');
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(px + 28, py - 2, 6, 12);
  windowGlow(ctx, px + 8, py + 24, night);
  ctx.fillStyle = '#c98a4b';
  ctx.beginPath(); ctx.ellipse(px + 24, py + 32, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
}

function drawStorage(ctx, px, py) {
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(px + 3, py + 12, TILE - 6, TILE - 14);
  roof(ctx, px, py + 14, '#4e3a22');
  ctx.fillStyle = '#c9a86a';
  ctx.fillRect(px + 8, py + 26, 10, 8);
  ctx.fillRect(px + 22, py + 26, 10, 8);
  ctx.strokeStyle = '#7a5a38';
  ctx.strokeRect(px + 8, py + 26, 10, 8);
  ctx.strokeRect(px + 22, py + 26, 10, 8);
}

function drawWell(ctx, px, py) {
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2 + 4, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b4a5e';
  ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2 + 4, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(px + 8, py + 2, 3, 14);
  ctx.fillRect(px + 29, py + 2, 3, 14);
  ctx.fillStyle = '#a8542f';
  ctx.beginPath();
  ctx.moveTo(px + 4, py + 6); ctx.lineTo(px + TILE / 2, py - 2); ctx.lineTo(px + TILE - 4, py + 6);
  ctx.closePath(); ctx.fill();
}

function drawMarket(ctx, px, py) {
  ctx.fillStyle = '#7a5a38';
  ctx.fillRect(px + 4, py + 20, TILE - 8, TILE - 22);
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#c94f5e' : '#f2ead8';
    ctx.fillRect(px + 4 + i * 8, py + 12, 8, 9);
  }
  ctx.fillStyle = '#d9a83c';
  ctx.beginPath(); ctx.arc(px + 12, py + 28, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 26, py + 28, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4e8a3a';
  ctx.beginPath(); ctx.arc(px + 19, py + 28, 3, 0, Math.PI * 2); ctx.fill();
}

function drawConstruction(ctx, px, py, progress) {
  ctx.strokeStyle = '#8a6a44';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 6, py + 12, TILE - 12, TILE - 14);
  ctx.beginPath();
  ctx.moveTo(px + 6, py + 12); ctx.lineTo(px + TILE - 6, py + TILE - 2);
  ctx.moveTo(px + TILE - 6, py + 12); ctx.lineTo(px + 6, py + TILE - 2);
  ctx.stroke();
  ctx.fillStyle = '#e8e0c8';
  ctx.fillRect(px + 4, py + 2, TILE - 8, 6);
  ctx.fillStyle = '#4e8a3a';
  ctx.fillRect(px + 4, py + 2, (TILE - 8) * Math.min(1, progress), 6);
}

function drawColonists(ctx, world, now) {
  for (const c of world.colonists) {
    const bob = Math.sin(c.bob) * 1.5;
    const role = ROLES[c.role] ?? ROLES.settler;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y + 8, 7, 3, 0, 0, Math.PI * 2); ctx.fill();
    // Body: tunic in the role's colour, head, hair.
    ctx.fillStyle = role.color;
    ctx.beginPath(); ctx.arc(c.x, c.y + 2 + bob, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath(); ctx.arc(c.x, c.y - 6 + bob, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3520';
    ctx.beginPath(); ctx.arc(c.x, c.y - 8 + bob, 5.5, Math.PI, 0); ctx.fill();
    // What they carry rides above their head.
    if (c.carry) {
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      const icon = c.carry.key === 'wood' ? '🪵' : c.carry.key === 'stone' ? '🪨' : '🌾';
      ctx.fillText(icon, c.x, c.y - 16 + bob);
    }
    // Name label, and the work icon while they work.
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.strokeText(c.name, c.x, c.y - 24 + bob);
    ctx.fillStyle = '#2b2b30';
    ctx.fillText(c.name, c.x, c.y - 24 + bob);
    const icon = STATUS_ICON[statusOf(c)];
    if (icon) {
      ctx.font = '11px sans-serif';
      ctx.fillText(icon, c.x + 16, c.y - 22 + bob);
    }
    // Work progress ring.
    if (c.state === 'working' && c.workTimer > 0) {
      const need = workNeed(c);
      if (need > 0) {
        const p = Math.min(1, c.workTimer / need);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(c.x, c.y - 6 + bob, 10, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); ctx.stroke();
      }
    }
    // Selection ring.
    if (world.selected?.kind === 'colonist' && world.selected.id === c.id) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(c.x, c.y, 13, 0, Math.PI * 2); ctx.stroke();
    }
  }
  void now;
}

function statusOf(c) {
  if (c.state === 'working') {
    const j = c.workTarget;
    if (!j) return '';
    if (j.kind === 'node') return j.node.kind === 'tree' ? 'chopping wood' : j.node.kind === 'rock' ? 'mining stone' : 'picking berries';
    if (!j.building.built) return 'raising a building';
    if (j.building.type === 'farm') return j.building.crop === 'ready' ? 'harvesting wheat' : 'tending crops';
    if (j.building.type === 'sawmill') return 'sawing planks';
    if (j.building.type === 'bakery') return 'baking bread';
    if (j.building.type === 'mine') return 'mining stone';
  }
  if (c.state === 'toStorage' || c.carry) return 'hauling the harvest home';
  return '';
}

function workNeed(c) {
  const j = c.workTarget;
  if (!j) return 0;
  if (j.kind === 'node') return j.node.kind === 'tree' ? 45 : j.node.kind === 'rock' ? 60 : 40;
  if (!j.building.built) return 120;
  if (j.building.type === 'farm') return j.building.crop === 'ready' ? 40 : 30;
  if (j.building.type === 'mine') return 90;
  return 0;
}

function drawFx(ctx, world) {
  for (const p of world.fx) {
    const t = p.life / p.max;
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220,220,220,${0.5 * t})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - (1 - t) * 30, 4 + (1 - t) * 5, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = `rgba(80,160,60,${t})`;
      ctx.fillRect(p.x - 3, p.y - 3 + (1 - t) * 12, 5, 3);
    } else if (p.kind === 'chip') {
      ctx.fillStyle = `rgba(160,160,170,${t})`;
      ctx.fillRect(p.x - 2, p.y - 2 + (1 - t) * 10, 4, 3);
    } else {
      ctx.fillStyle = `rgba(255,217,77,${t})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - (1 - t) * 14, 2 + (1 - t) * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawOverlays(ctx, world, now) {
  const light = daylight(world);
  // Night darkens the map; windows already glow.
  if (light < 1) {
    ctx.fillStyle = `rgba(20,30,70,${(1 - light) * 0.5})`;
    ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
  }
  // Warm light spills from lit windows after dark, so the settlement glows.
  if (light < 0.4) {
    for (const b of world.buildings) {
      if (!b.built || (b.type !== 'house' && b.type !== 'bakery' && b.type !== 'hearth')) continue;
      const cx = (b.tx + 0.5) * TILE;
      const cy = (b.ty + 0.5) * TILE;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
      g.addColorStop(0, 'rgba(255,217,77,0.55)');
      g.addColorStop(1, 'rgba(255,217,77,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 26, cy - 26, 52, 52);
    }
  }
  // Winter snowfall.
  if (isWinter(world.day)) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 40; i += 1) {
      const x = ((i * 137 + now * 12) % (COLS * TILE));
      const y = ((i * 89 + now * 22) % (ROWS * TILE));
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Build ghost: green where it fits, red where it does not.
  const ghost = world.ghost;
  if (ghost) {
    ctx.fillStyle = ghost.valid ? 'rgba(80,200,90,0.45)' : 'rgba(220,60,60,0.45)';
    ctx.fillRect(ghost.tx * TILE, ghost.ty * TILE, TILE, TILE);
    ctx.strokeStyle = ghost.valid ? '#2f8a3a' : '#c93030';
    ctx.lineWidth = 2;
    ctx.strokeRect(ghost.tx * TILE + 1, ghost.ty * TILE + 1, TILE - 2, TILE - 2);
    const def = BUILDINGS[ghost.type];
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(def.icon, (ghost.tx + 0.5) * TILE, (ghost.ty + 0.5) * TILE + 7);
  }
  // Hovered tile outline.
  if (world.hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(world.hover.tx * TILE + 1, world.hover.ty * TILE + 1, TILE - 2, TILE - 2);
  }
  // Selected building outline.
  if (world.selected?.kind === 'building') {
    const b = world.buildings.find((x) => x.id === world.selected.id);
    if (b) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.tx * TILE + 1, b.ty * TILE + 1, TILE - 2, TILE - 2);
    }
  }
}
