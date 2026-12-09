import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, compare, tieNote } from '../js/games/poker.js';

const c = (r, s) => ({ r, s });
const hand = (...list) => list.map(([r, s]) => c(r, s));
const kind = (...cards) => evaluate(hand(...cards))[0];

test('Poker: alle Handarten werden erkannt', () => {
  assert.equal(kind([2, '♠'], [5, '♦'], [7, '♣'], [9, '♥'], [11, '♣']), 0, 'Höchste Karte');
  assert.equal(kind([2, '♠'], [2, '♦'], [7, '♣'], [9, '♥'], [11, '♣']), 1, 'Paar');
  assert.equal(kind([2, '♠'], [2, '♦'], [7, '♣'], [7, '♥'], [11, '♣']), 2, 'Zwei Paare');
  assert.equal(kind([2, '♠'], [2, '♦'], [2, '♣'], [9, '♥'], [11, '♣']), 3, 'Drilling');
  assert.equal(kind([5, '♠'], [6, '♦'], [7, '♣'], [8, '♥'], [9, '♣']), 4, 'Straße');
  assert.equal(kind([2, '♠'], [5, '♠'], [7, '♠'], [9, '♠'], [11, '♠']), 5, 'Flush');
  assert.equal(kind([2, '♠'], [2, '♦'], [2, '♣'], [9, '♥'], [9, '♣']), 6, 'Full House');
  assert.equal(kind([2, '♠'], [2, '♦'], [2, '♣'], [2, '♥'], [9, '♣']), 7, 'Vierling');
  assert.equal(kind([5, '♠'], [6, '♠'], [7, '♠'], [8, '♠'], [9, '♠']), 8, 'Straight Flush');
});

test('Poker: Straße mit Ass unten (A-2-3-4-5) zählt, höchste Karte ist die 5', () => {
  const s = evaluate(hand([14, '♠'], [2, '♦'], [3, '♣'], [4, '♥'], [5, '♣']));
  assert.deepEqual(s, [4, 5]);
});

test('Poker: höhere Handart gewinnt, bei gleicher entscheiden die Beikarten', () => {
  const paar = evaluate(hand([2, '♠'], [2, '♦'], [7, '♣'], [9, '♥'], [11, '♣']));
  const zwei = evaluate(hand([2, '♠'], [2, '♦'], [7, '♣'], [7, '♥'], [11, '♣']));
  assert.ok(compare(zwei, paar) > 0);
  const paarHoch = evaluate(hand([2, '♠'], [2, '♦'], [7, '♣'], [9, '♥'], [13, '♣']));
  assert.ok(compare(paarHoch, paar) > 0, 'König als Beikarte schlägt Bube');
});

test('Poker: gleiche Werte in anderen Farben sind Gleichstand', () => {
  const a = evaluate(hand([2, '♠'], [5, '♦'], [7, '♣'], [9, '♥'], [11, '♣']));
  const b = evaluate(hand([2, '♦'], [5, '♠'], [7, '♥'], [9, '♣'], [11, '♦']));
  assert.equal(compare(a, b), 0);
});

test('Poker tieNote: nennt die entscheidende Beikarte', () => {
  const board = [[12, '♠'], [12, '♦'], [14, '♥']];
  const eins = { name: 'Spieler 1', score: evaluate(hand([4, '♠'], [3, '♣'], ...board)) };
  const nova = { name: 'Nova', score: evaluate(hand([11, '♠'], [10, '♠'], ...board)) };
  assert.match(tieNote(nova, [eins, nova]), /Beikarte Bube \(Spieler 1: 4\)/);
});

test('Poker tieNote: leer bei anderer Handart oder Gleichstand', () => {
  const a = { name: 'A', score: evaluate(hand([2, '♠'], [5, '♦'], [7, '♣'], [9, '♥'], [11, '♣'])) };
  const b = { name: 'B', score: evaluate(hand([3, '♠'], [3, '♦'], [7, '♣'], [9, '♥'], [13, '♣'])) };
  assert.equal(tieNote(b, [a, b]), '');
  const d = { name: 'D', score: evaluate(hand([2, '♦'], [5, '♠'], [7, '♥'], [9, '♣'], [11, '♦'])) };
  assert.equal(tieNote(a, [a, d]), '');
});
