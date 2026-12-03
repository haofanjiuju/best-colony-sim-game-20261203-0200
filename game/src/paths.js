// Grid pathfinding. One job: find a walkable route across the tile grid.
// Breadth-first search, cheap on a 24x18 map, and colonists re-path only when
// their target moves or their route is blocked.

/**
 * Find a path of tile centres from (sx, sy) to (tx, ty).
 * `walkable(x, y)` answers whether a tile can be stepped on; the destination
 * itself may be unwalkable (a tree, a building) — the path then ends on the
 * nearest walkable tile beside it.
 * Returns an array of {x, y} pixel centres, or null when unreachable.
 */
export function findPath(walkable, cols, rows, sx, sy, tx, ty) {
  const startKey = sy * cols + sx;
  const came = new Map();
  came.set(startKey, -1);
  const queue = [startKey];
  let found = -1;
  // The destination tile itself is the goal even when unwalkable: colonists
  // stand beside what they work on, so treat it as reachable for the search.
  const goalKey = ty * cols + tx;
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur === goalKey) { found = cur; break; }
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    const neighbours = [
      [cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1],
    ];
    for (const [nx, ny] of neighbours) {
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const key = ny * cols + nx;
      if (came.has(key)) continue;
      const isGoal = key === goalKey;
      if (!isGoal && !walkable(nx, ny)) continue;
      came.set(key, cur);
      queue.push(key);
    }
  }
  if (found === -1) return null;
  const tiles = [];
  let cur = found;
  while (cur !== -1) {
    tiles.push({ tx: cur % cols, ty: Math.floor(cur / cols) });
    cur = came.get(cur);
  }
  tiles.reverse();
  // Drop the start tile (the colonist is already there) and the goal tile
  // itself when it is unwalkable: stop beside it instead.
  if (tiles.length > 0 && tiles[0].tx === sx && tiles[0].ty === sy) tiles.shift();
  if (tiles.length > 0) {
    const last = tiles[tiles.length - 1];
    if (last.tx === tx && last.ty === ty && !walkable(tx, ty)) tiles.pop();
  }
  return tiles;
}

/** Nearest walkable tile to (tx, ty), spiralling outwards, or null. */
export function nearestWalkable(walkable, cols, rows, tx, ty, maxRadius = 6) {
  if (walkable(tx, ty)) return { tx, ty };
  for (let r = 1; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (walkable(nx, ny)) return { tx: nx, ty: ny };
      }
    }
  }
  return null;
}
