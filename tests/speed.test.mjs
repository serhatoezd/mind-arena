import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS } from '../js/games/speed.js';

const STEPS = [0, 1, 2, 3, 4];
const COUNTS = [3, 4];
const TIMES = 200;

function eachTask(kind, fn) {
  for (const step of STEPS) for (const count of COUNTS) for (let i = 0; i < TIMES; i++) fn(TASKS[kind](step, count), step, count);
}

for (const kind of Object.keys(TASKS)) {
  test(`Mind Speed ${kind}: richtige Antwort ist dabei, alle Antworten verschieden`, () => {
    eachTask(kind, (t, step, count) => {
      assert.equal(t.options.length, count, `${kind} Stufe ${step}: falsche Anzahl Antworten`);
      assert.ok(t.options.includes(t.right), `${kind} Stufe ${step}: richtige Antwort fehlt in ${t.options}`);
      assert.equal(new Set(t.options).size, count, `${kind} Stufe ${step}: doppelte Antworten in ${t.options}`);
      assert.ok(t.title, `${kind}: Frage fehlt`);
    });
  });
}

test('Mind Speed calc: Ergebnis stimmt mit Punkt vor Strich', () => {
  eachTask('calc', (t) => {
    const expr = t.text.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
    assert.equal(Function(`"use strict"; return (${expr})`)(), t.right, t.text);
  });
});

test('Mind Speed series: 4 Zahlen und ein Fragezeichen, keine negative Lösung', () => {
  eachTask('series', (t) => {
    const parts = t.text.split(', ');
    assert.equal(parts.length, 5, t.text);
    assert.equal(parts.at(-1), '?');
    assert.ok(t.right >= 0, t.text);
  });
});

test('Mind Speed circles: so viele volle Kreise wie die Lösung', () => {
  eachTask('circles', (t) => {
    const shape = t.titleShape;
    const n = t.text.split(' ').filter((c) => c === shape).length;
    assert.equal(n, t.right, t.text);
  });
});
