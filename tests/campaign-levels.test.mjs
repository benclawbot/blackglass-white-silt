// WHITE SILT / campaign topology. No renderer, physics, or external dependencies.
// Test cardinal movement only: two diagonally touching cells are NOT connected.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_LEVELS } from '../dist/campaign-levels.js';

function graph(rows) {
  const grid = rows.join(''), width = rows[0].length;
  const row = i => Math.floor(i / width), col = i => i % width;
  const floor = Array.from([...grid].keys()).filter(i => grid[i] !== '#');
  const neighbors = i => [i - 1, i + 1, i - width, i + width].filter(j => grid[j] !== '#');
  const marker = symbol => grid.indexOf(symbol);

  // A substantial island is a walled-off mass of at least four cells, not
  // touching any outer wall even diagonally. Each creates a real loop.
  const islands = [], seen = new Set();
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== '#' || seen.has(i)) continue;
    const island = new Set([i]);
    for (const v of island) {
      seen.add(v);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = v + dy * width + dx;
          if (Math.abs(col(v) - col(j)) <= 1 && grid[j] === '#') island.add(j);
        }
      }
    }
    if (i !== 0 && island.size >= 4) islands.push(i);
  }
  return { grid, width, row, col, floor, neighbors, marker, islands };
}

function shortest({neighbors}, from, to) {
  const queue = new Map([[from, [from]]]);
  for (const [v, path] of queue) {
    if (v === to) return path;
    for (const w of neighbors(v)) if (!queue.has(w)) queue.set(w, [...path, w]);
  }
}

// Prove the alternative really goes around scenery, not just one tile
// sideways on a broad road. The two paths may share only their endpoints.
// The closed curve must surround an actual wall island: a horizontal ray
// from the island between adjacent rows must cross it an odd number of times.
function wrapsIsland({neighbors, width, row, col}, path, island) {
  const blocked = new Set(path.slice(1, -1));
  const crosses = (v, w) => Math.abs(v - w) === width &&
    col(v) > col(island) && row(Math.min(v, w)) === row(island);
  const parity = path.slice(1).reduce((odd, v, i) => odd ^ crosses(path[i], v), 0);
  // Two graph states per cell: an odd or even crossing count so far.
  const queue = new Map([[2 * path[0] + parity, [path[0]]]]);
  for (const [state, branch] of queue) {
    const v = Math.floor(state / 2);
    if (v === path.at(-1)) {
      if (state % 2) return true;
      continue;
    }
    for (const w of neighbors(v)) {
      if (blocked.has(w) || branch.includes(w)) continue;
      const next = 2 * w + ((state % 2) ^ crosses(v, w));
      if (!queue.has(next)) queue.set(next, [...branch, w]);
    }
  }
  return false;
}

test('ten distinct locations, physical layouts, and radio stories', () => {
  assert.equal(CAMPAIGN_LEVELS.length, 10);
  for (const field of ['id', 'title', 'brief', 'theme', 'ending']) {
    assert.equal(new Set(CAMPAIGN_LEVELS.map(level => level[field])).size, 10, field);
  }
  const silhouettes = CAMPAIGN_LEVELS.map(({rows}) => rows.join('/').replace(/[S123X]/g, '.'));
  assert.equal(new Set(silhouettes).size, 10);
  const stations = CAMPAIGN_LEVELS.flatMap(level => level.objectives);
  for (const field of ['label', 'done']) {
    assert.equal(new Set(stations.map(item => item[field])).size, 30, field);
  }
});

for (const level of CAMPAIGN_LEVELS) {
  const { rows, objectives, title } = level;
  test(title + ': sealed edges, clear entrance, unique and accessible stations', () => {
    assert.match(rows[0], /^#+$/);
    assert.match(rows.at(-1), /^#+$/);
    for (const line of rows) {
      assert.match(line, /^#[.S123X#]+#$/);
      assert.equal(line.length, rows[0].length);
    }
    const map = graph(rows);
    assert.deepEqual(objectives.map(o => o.symbol), ['1', '2', '3']);
    for (const {label, verb, done} of objectives) {
      assert.ok(label && verb && done && (verb + ' ' + label).length <= 24);
    }
    for (const symbol of 'S123X') {
      assert.equal(map.grid.split(symbol).length, 2, symbol);
      assert.ok(map.neighbors(map.marker(symbol)).length >= 3, symbol + ' clearance');
    }
    const start = map.marker('S');
    let north = 0;
    while (map.grid[start + (north + 1) * map.width] !== '#') north++;
    assert.ok(north >= 2 && north <= 7, 'enter facing open space, then a bend');
    assert.ok(map.islands.length >= 3, 'multiple solid islands to travel around');
  });

  test(title + ': removing any single floor tile leaves the entire map connected', () => {
    const {floor, neighbors} = graph(rows);
    for (const removed of floor) {
      const visited = new Set([floor[0] === removed ? floor[1] : floor[0]]);
      for (const v of visited) for (const w of neighbors(v)) if (w !== removed) visited.add(w);
      assert.equal(visited.size, floor.length - 1, 'choke or dead end at tile ' + removed);
    }
  });

  test(title + ': every leg and destination has independent routes around scenery', () => {
    const map = graph(rows);
    for (const [from, to] of ['S1', '12', '23', '3X', 'S2', 'S3', 'SX']) {
      const route = shortest(map, map.marker(from), map.marker(to));
      assert.ok(route && route.length >= 7, from + ' → ' + to + ' needs travel');
      assert.ok(map.islands.some(island => wrapsIsland(map, route, island)),
        from + ' → ' + to + ' needs a second route around a solid island');
    }
  });
}
