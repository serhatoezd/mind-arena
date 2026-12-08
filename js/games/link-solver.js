// Spielfeld und Weg-Suche für Mind Link (ohne Oberfläche, daher auch einzeln testbar)

export function makeBoard(rows) {
  const w = rows[0].length;
  const cells = rows.join('').split('').map((ch) => ch === '#');
  const adj = cells.map((used, i) => {
    if (!used) return [];
    const near = [i - w, i + w];
    if (i % w > 0) near.push(i - 1);
    if (i % w < w - 1) near.push(i + 1);
    return near.filter((j) => cells[j]);
  });
  return { w, h: rows.length, cells, adj };
}

const stonesOf = (stones, c) => stones.reduce((list, v, i) => (v === c ? [...list, i] : list), []);

const mix = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

// Sucht für alle Farben gleichzeitig Wege, die sich nicht berühren dürfen.
// Rückgabe: Wege je Farbe oder null, wenn innerhalb des Aufwands nichts gefunden wurde.
export function solve(board, stones, colors, min, { budget = 40000, restarts = 8 } = {}) {
  for (let attempt = 0; attempt < restarts; attempt++) {
    const result = search(board, stones, colors, min, budget);
    if (result.paths) return result.paths;
    if (result.complete) return null; // alles durchprobiert
  }
  return null;
}

function search(board, stones, colors, min, budget) {
  const { adj, cells, w } = board;
  const size = cells.length;
  const used = cells.map((c, i) => !c || stones[i] >= 0);
  const manhattan = (a, b) => Math.abs((a % w) - (b % w)) + Math.abs(Math.floor(a / w) - Math.floor(b / w));
  // Zuerst die am stärksten festgelegten Farben: zwei Steine, dann einer, dann keiner
  const jobs = Array.from({ length: colors }, (_, c) => ({ c, at: stonesOf(stones, c) }))
    .sort((a, b) => b.at.length - a.at.length
      || (a.at.length === 2 ? manhattan(b.at[0], b.at[1]) - manhattan(a.at[0], a.at[1]) : 0));
  const paths = [];
  let steps = 0;
  let complete = true;

  const freeDegree = (i) => adj[i].reduce((n, j) => n + (used[j] ? 0 : 1), 0);
  // Enge Stellen zuerst füllen, damit keine unbrauchbaren Lücken entstehen
  const tightFirst = (list) => mix(list).sort((a, b) => freeDegree(a) - freeDegree(b));

  function reachable(from, to) {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      for (const j of adj[queue.pop()]) {
        if (j === to) return true;
        if (!used[j] && !seen.has(j)) { seen.add(j); queue.push(j); }
      }
    }
    return false;
  }

  // Haben die noch offenen Farben überhaupt genug Platz?
  function feasible(from) {
    const region = new Int16Array(size).fill(-1);
    const sizes = [];
    for (let i = 0; i < size; i++) {
      if (used[i] || region[i] >= 0) continue;
      const id = sizes.length;
      const queue = [i];
      let count = 0;
      region[i] = id;
      while (queue.length) {
        count++;
        for (const j of adj[queue.pop()]) {
          if (!used[j] && region[j] < 0) { region[j] = id; queue.push(j); }
        }
      }
      sizes.push(count);
    }
    let empty = 0;
    for (let k = from; k < jobs.length; k++) {
      const { at } = jobs[k];
      if (at.length === 2) {
        if (!reachable(at[0], at[1])) return false;
      } else if (at.length === 1) {
        if (!adj[at[0]].some((j) => !used[j] && sizes[region[j]] >= min - 1)) return false;
      } else empty++;
    }
    return sizes.reduce((n, s) => n + Math.floor(s / min), 0) >= empty;
  }

  function place(k) {
    if (k === jobs.length) return true;
    const { c, at } = jobs[k];
    const path = [];

    const done = () => {
      paths[c] = [...path];
      return feasible(k + 1) && place(k + 1);
    };

    // Wächst den Weg Feld für Feld bis zur Länge len (bei zwei Steinen bis zum Partner)
    function grow(x, len, target) {
      if (++steps > budget) { complete = false; return false; }
      if (target === undefined && path.length === len) return done();
      const next = target === undefined ? tightFirst(adj[x]) : mix(adj[x]).sort((a, b) => manhattan(a, target) - manhattan(b, target));
      for (const y of next) {
        if (y === target) {
          if (path.length + 1 !== len) continue;
          path.push(y);
          const ok = done();
          path.pop();
          if (ok) return true;
          continue;
        }
        if (used[y] || (target !== undefined && path.length + 1 + manhattan(y, target) > len)) continue;
        used[y] = true;
        path.push(y);
        const ok = grow(y, len, target);
        path.pop();
        used[y] = false;
        if (ok) return true;
        if (steps > budget) return false;
      }
      return false;
    }

    if (at.length === 2) {
      const [a, b] = at;
      const open = used.filter((u) => !u).length;
      path.push(a);
      for (let len = min; len <= open + 2; len++) {
        // Auf dem Gitter passt nur jede zweite Länge zwischen zwei Feldern
        if ((len - 1 - manhattan(a, b)) % 2 !== 0 || len - 1 < manhattan(a, b)) continue;
        if (grow(a, len, b)) return true;
        if (steps > budget) return false;
      }
      path.pop();
      return false;
    }

    // Mit einem oder keinem Stein genügt immer ein Weg mit der Mindestlänge
    const starts = at.length ? at : tightFirst(cells.map((_, i) => i).filter((i) => !used[i]));
    for (const s of starts) {
      const wasUsed = used[s];
      used[s] = true;
      path.push(s);
      const ok = grow(s, min);
      path.pop();
      used[s] = wasUsed;
      if (ok) return true;
      if (steps > budget) return false;
    }
    return false;
  }

  const found = feasible(0) && place(0);
  return { paths: found ? paths : null, complete };
}

// Prüft einen selbst gezeichneten Weg einer Farbe
export function pathDone(board, stones, path, color, min) {
  if (!path || path.length < min) return false;
  if (new Set(path).size !== path.length) return false;
  if (!path.every((x, i) => (i === 0 || board.adj[path[i - 1]].includes(x)) && (stones[x] < 0 || stones[x] === color))) return false;
  // Gesetzte Steine dieser Farbe müssen die Enden des Weges sein
  const ends = [path[0], path[path.length - 1]];
  return stonesOf(stones, color).every((s) => ends.includes(s))
    && path.slice(1, -1).every((x) => stones[x] < 0);
}
