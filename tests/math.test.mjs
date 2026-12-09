import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, feedback } from '../js/games/math.js';

test('Mind Math evaluate: Punkt vor Strich', () => {
  assert.equal(evaluate('2+3×4'), 14);
  assert.equal(evaluate('10−2×3'), 4);
  assert.equal(evaluate('12÷4+1'), 4);
  assert.equal(evaluate('6×2÷3'), 4);
  assert.equal(evaluate('7'), 7);
});

test('Mind Math evaluate: ungültige Schreibweise ergibt null', () => {
  for (const bad of ['', '+3', '3+', '3++4', '03+1', '4÷0', 'a+1', '1 + 2']) {
    assert.equal(evaluate(bad), null, bad);
  }
});

test('Mind Math feedback: Treffer, richtige Zeichen am falschen Platz, daneben', () => {
  assert.deepEqual(feedback('12+3', '12+3'), ['hit', 'hit', 'hit', 'hit']);
  assert.deepEqual(feedback('12+3', '3+21'), ['near', 'near', 'near', 'near']);
  assert.deepEqual(feedback('12+3', '45+6'), ['miss', 'miss', 'hit', 'miss']);
});

test('Mind Math feedback: doppelte Zeichen werden nicht zu oft gezählt', () => {
  // Der Code hat nur eine 1, der Tipp zwei: nur die erste darf markiert werden
  assert.deepEqual(feedback('1+2', '11+'), ['hit', 'miss', 'near']);
});
