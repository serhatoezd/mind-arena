import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBoard, solve, pathDone } from '../js/games/link-solver.js';
import { LEVELS } from '../js/games/link-levels.js';

const none = (board) => board.cells.map(() => -1);

test('Mind Link makeBoard: Nachbarn nur zwischen Feldern, Löcher sind leer', () => {
  const b = makeBoard(['###', '#.#', '###']);
  assert.equal(b.cells.filter(Boolean).length, 8);
  assert.deepEqual(b.adj[4], []);
  assert.ok(!b.adj[0].includes(4));
  assert.ok(b.adj[0].includes(1) && b.adj[0].includes(3));
});

test('Mind Link solve: findet Wege auf einem kleinen Feld', () => {
  const b = makeBoard(['####', '####']);
  const stones = none(b);
  stones[0] = 0; stones[3] = 0;
  stones[4] = 1; stones[7] = 1;
  const paths = solve(b, stones, 2, 2);
  assert.ok(paths, 'es gibt eine Lösung');
  assert.equal(paths.length, 2);
  assert.ok(pathDone(b, stones, paths[0], 0, 2) && pathDone(b, stones, paths[1], 1, 2));
});

test('Mind Link solve: meldet null, wenn nichts möglich ist', () => {
  const b = makeBoard(['###']);
  const stones = none(b);
  stones[0] = 0; stones[2] = 0;
  stones[1] = 1;
  assert.equal(solve(b, stones, 2, 1), null);
});

test('Mind Link pathDone: zu kurze oder falsche Wege zählen nicht', () => {
  const b = makeBoard(['####']);
  const stones = none(b);
  stones[0] = 0; stones[3] = 0;
  assert.equal(pathDone(b, stones, [0, 1, 2, 3], 0, 4), true);
  assert.equal(pathDone(b, stones, [0, 1, 2, 3], 0, 5), false, 'kürzer als gefordert');
  assert.equal(pathDone(b, stones, [0, 2, 3], 0, 2), false, 'Sprung über ein Feld');
  assert.equal(pathDone(b, stones, [0, 1, 0, 1, 2, 3], 0, 2), false, 'Feld doppelt benutzt');
});

test('Mind Link Stufen: jede Form ist rechteckig und hat genug Felder', () => {
  for (const [key, level] of Object.entries(LEVELS)) {
    for (const [name, rows] of level.shapes) {
      assert.ok(rows.every((r) => r.length === rows[0].length), `${key}/${name}: Zeilen unterschiedlich lang`);
      const cells = rows.join('').split('#').length - 1;
      assert.ok(cells >= level.colors * level.min, `${key}/${name}: zu wenige Felder`);
    }
  }
});
