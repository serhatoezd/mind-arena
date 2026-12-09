import { h, render, setupScreen, gameHeader, endScreen, pick, shuffle, rank, scoreboard } from '../common.js';
import { sfx, sleep } from '../fx.js';
import { makeBoard, solve, pathDone } from './link-solver.js';
import { LEVELS } from './link-levels.js';

export const meta = {
  id: 'mindlink',
  icon: '🔗',
  accent: '#3ccf8e',
  title: 'Mind Link',
  players: '2 Spieler',
  tagline: 'Leg Steine so, dass sich alle Paare noch verbinden lassen – und entlarve den Gegner mit „Unmöglich!“.',
  features: ['Wege zeichnen', 'Formen', '3 Stufen'],
  isNew: true,
};

const LETTERS = 'ABCDEFGHI';
const COLOR_VALUES = ['#5aa9e6', '#3ccf8e', '#f2c14e', '#e879b0', '#a78bfa', '#f08a4b', '#f06a6a', '#4fd6d6', '#e8e6f0'];
// Wie oft der Computer eine unlösbare Stellung bemerkt
const BOT_NOTICE = { easy: 0.5, normal: 0.8, hard: 1 };
const THOROUGH = { budget: 80000, restarts: 12 };

const RULES = [
  'Von jeder Farbe gibt es genau 2 Steine. Ein paar liegen schon zu Beginn auf dem Feld (gestrichelter Rand).',
  'Wer beginnt, legt 1 Stein. Danach legt jeder pro Zug 2 Steine in verschiedenen Farben.',
  'Es muss möglich bleiben, alle Paare gleichzeitig zu verbinden: Wege gehen nur gerade (nicht schräg), dürfen nebeneinander laufen, aber kein Feld teilen und haben eine Mindestlänge (beide Steine zählen mit).',
  'Schwierigkeit: Leicht hat 6 Farben, Wege ab 4 Feldern. Mittel hat 7 Farben, Wege ab 5 Feldern. Schwer hat 9 Farben, Wege ab 5 Feldern.',
  'Glaubst du, dass das nicht mehr geht, rufe vor deinem Zug „Unmöglich!“.',
  'Dann muss der andere es beweisen und alle Wege mit dem Finger zeichnen, auch für Farben, deren Steine noch fehlen. Schafft er es, bekommt er den Punkt, sonst du.',
  'Liegen alle Steine, muss „Unmöglich!“ gerufen werden. Wer eine Runde verliert, beginnt die nächste. Jede Runde hat eine andere Form.',
];

const OPTIONS = [
  { id: 'level', label: 'Schwierigkeit', default: 'easy', choices: [
    { value: 'easy', label: 'Leicht' },
    { value: 'normal', label: 'Mittel' },
    { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'bot', label: 'Computer-Stärke', default: 'normal', choices: [
    { value: 'easy', label: 'Leicht' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'target', label: 'Punkte zum Sieg', default: '3', choices: [
    { value: '1', label: '1 Punkt' }, { value: '3', label: '3 Punkte' }, { value: '5', label: '5 Punkte' },
  ] },
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 2, onStart: play, options: OPTIONS });
}

function play(players, opts) {
  const L = LEVELS[opts.level];
  newRound({
    setup: players,
    opts,
    L,
    target: Number(opts.target),
    shapes: shuffle(L.shapes),
    players: players.map((p) => ({ ...p, score: 0 })),
    round: 0,
    starter: 0,
  });
}

// ---------- Hilfen zum Stand ----------
const count = (s, c) => s.stones.filter((v) => v === c).length;
const openColors = (s) => [...Array(s.L.colors).keys()].filter((c) => count(s, c) < 2);
const emptyCells = (s) => s.stones.map((v, i) => (v < 0 && s.board.cells[i] ? i : -1)).filter((i) => i >= 0);
const placedSinceStart = (s) => s.stones.filter((v) => v >= 0).length > s.preset.size;
// Farben, die in diesem Zug noch gelegt werden dürfen
const choosable = (s) => openColors(s).filter((c) => !s.mine.some((i) => s.stones[i] === c));
const mover = (s) => s.players[s.turn];

// Vorgegebene Steine zufällig verteilen, aber immer lösbar
function presetStones(board, L) {
  const free = board.cells.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  for (let t = 0; t < 100; t++) {
    const stones = board.cells.map(() => -1);
    const cells = shuffle(free);
    shuffle([...Array(L.colors).keys()]).slice(0, L.preset).forEach((c, k) => { stones[cells[k]] = c; });
    if (solve(board, stones, L.colors, L.min)) return stones;
  }
  return board.cells.map(() => -1);
}

// ---------- Runde ----------
function newRound(s) {
  const [name, rows] = s.shapes[s.round % s.shapes.length];
  s.round++;
  s.shapeName = name;
  s.board = makeBoard(rows);
  s.stones = presetStones(s.board, s.L);
  s.preset = new Set(s.stones.map((v, i) => (v >= 0 ? i : -1)).filter((i) => i >= 0));
  s.turn = s.starter;
  s.phase = 'place';
  s.paths = [];
  s.message = '';

  s.ui = {
    score: h('div', { class: 'link-score' }),
    status: h('p', { class: 'link-status', 'aria-live': 'polite' }),
    palette: h('div', { class: 'link-palette' }),
    board: h('div', { class: 'link-board', style: { '--w': s.board.w } }),
    actions: h('div', { class: 'actions link-actions' }),
  };
  bindDrawing(s);
  render(
    gameHeader(meta, `Runde ${s.round} · ${s.L.label} · ${name}`),
    h('div', { class: 'card link-card' }, s.ui.score, s.ui.status,
      h('p', { class: 'muted center link-info' }, `Wege ab ${s.L.min} Feldern`), s.ui.palette, s.ui.board, s.ui.actions));
  startTurn(s, true);
}

function startTurn(s, opening = false) {
  s.mine = [];
  s.need = opening ? 1 : Math.min(2, openColors(s).length);
  s.sel = openColors(s)[0];
  update(s);
  if (mover(s).bot) botTurn(s);
}

async function botTurn(s) {
  const { ui } = s;
  const round = s.round;
  await sleep(1100);
  if (!ui.board.isConnected || s.round !== round) return; // Spiel wurde inzwischen verlassen
  if (!openColors(s).length) return callImpossible(s);

  const solution = solve(s.board, s.stones, s.L.colors, s.L.min, THOROUGH);
  if (!solution && placedSinceStart(s) && Math.random() < BOT_NOTICE[s.opts.bot]) return callImpossible(s);

  shuffle(openColors(s)).slice(0, s.need).forEach((c) => {
    // Entlang einer Lösung legen, dann bleibt die Stellung sicher lösbar
    const path = solution?.[c];
    const ends = path ? [path[0], path[path.length - 1]].filter((i) => s.stones[i] < 0) : [];
    s.stones[pick(ends.length ? ends : emptyCells(s))] = c;
  });
  sfx.peg();
  s.turn = 1 - s.turn;
  startTurn(s);
}

function tapPlace(s, i) {
  if (s.phase !== 'place' || mover(s).bot) return;
  const own = s.mine.indexOf(i);
  if (own >= 0) { // gerade gelegten Stein zurücknehmen
    s.sel = s.stones[i];
    s.stones[i] = -1;
    s.mine.splice(own, 1);
    return update(s);
  }
  if (s.stones[i] >= 0 || !choosable(s).includes(s.sel)) return;
  s.stones[i] = s.sel;
  s.mine.push(i);
  sfx.peg();
  if (s.mine.length >= s.need) {
    s.turn = 1 - s.turn;
    return startTurn(s);
  }
  s.sel = choosable(s)[0];
  update(s);
}

// ---------- Unmöglich & Beweis ----------
async function callImpossible(s) {
  const caller = s.turn;
  const prover = 1 - caller;
  s.caller = caller;
  s.message = `${s.players[caller].name} ruft „Unmöglich!“`;
  sfx.go();
  if (!s.players[prover].bot) {
    s.phase = 'prove';
    s.paths = Array.from({ length: s.L.colors }, () => []);
    s.sel = 0;
    return update(s);
  }
  s.phase = 'wait';
  update(s);
  const { ui } = s;
  const round = s.round;
  await sleep(1200);
  if (!ui.board.isConnected || s.round !== round) return;
  const solution = solve(s.board, s.stones, s.L.colors, s.L.min, THOROUGH);
  if (solution) endRound(s, prover, `${s.players[prover].name} hat es bewiesen.`, solution);
  else endRound(s, caller, `${s.players[prover].name} findet keine Lösung.`, null);
}

function giveUp(s) {
  const solution = solve(s.board, s.stones, s.L.colors, s.L.min, THOROUGH);
  const name = s.players[1 - s.caller].name;
  endRound(s, s.caller,
    `${name} konnte es nicht beweisen. ${solution ? 'So wäre es gegangen:' : 'Auch der Computer findet keinen Weg.'}`,
    solution);
}

function endRound(s, winner, why, paths) {
  s.players[winner].score++;
  s.starter = 1 - winner;
  s.winner = winner;
  s.phase = 'over';
  s.paths = paths || [];
  s.message = `${why} Punkt für ${s.players[winner].name}.`;
  if (s.players[winner].bot) sfx.lose(); else sfx.win();
  update(s);
}

function matchOver(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.score),
    value: (p) => `${p.score} ${p.score === 1 ? 'Punkt' : 'Punkte'}`,
    text: `Stufe ${s.L.label} · ${s.round} ${s.round === 1 ? 'Runde' : 'Runden'}`,
    onReplay: () => play(s.setup, s.opts),
  });
}

// ---------- Wege zeichnen ----------
const pathAt = (s, i) => s.paths.findIndex((p) => p.includes(i));

function canExtend(s, c, i) {
  const path = s.paths[c];
  const end = path[path.length - 1];
  if (end === undefined || !s.board.adj[end].includes(i)) return false;
  if (path.length > 1 && s.stones[end] === c) return false; // beim Partnerstein ist Schluss
  return (s.stones[i] < 0 || s.stones[i] === c) && pathAt(s, i) < 0;
}

// Finger setzt auf: Weg beginnen, verlängern oder bis hierher zurücksetzen
function pressCell(s, i) {
  const color = s.stones[i] >= 0 ? s.stones[i] : pathAt(s, i);
  if (color >= 0) {
    const at = s.paths[color].indexOf(i);
    s.sel = color;
    if (at >= 0) s.paths[color].length = at + 1;
    else if (canExtend(s, color, i)) s.paths[color].push(i);
    else s.paths[color] = [i];
  } else if (canExtend(s, s.sel, i)) {
    s.paths[s.sel].push(i);
  } else if (!count(s, s.sel)) {
    s.paths[s.sel] = [i]; // Farbe ohne Steine: Weg darf überall beginnen
  }
  afterDraw(s);
}

// Finger zieht weiter. Bei schnellem Wischen werden übersprungene Felder einer geraden Linie ergänzt.
function dragCell(s, i) {
  const path = s.paths[s.sel];
  const { w } = s.board;
  let changed = false;
  while (path.length) {
    const end = path[path.length - 1];
    if (end === i) break;
    const sameRow = Math.floor(end / w) === Math.floor(i / w);
    if (!sameRow && end % w !== i % w) break;
    const next = end + Math.sign(i - end) * (sameRow ? 1 : w);
    if (path.length > 1 && path[path.length - 2] === next) path.pop();
    else if (canExtend(s, s.sel, next)) path.push(next);
    else break;
    changed = true;
  }
  if (changed) afterDraw(s);
}

const colorDone = (s, c) => pathDone(s.board, s.stones, s.paths[c], c, s.L.min);

function afterDraw(s) {
  if ([...Array(s.L.colors).keys()].every((c) => colorDone(s, c))) {
    const prover = 1 - s.caller;
    return endRound(s, prover, `${s.players[prover].name} hat es bewiesen.`, s.paths);
  }
  update(s);
}

function bindDrawing(s) {
  const el = s.ui.board;
  let last = null;
  const cellAt = (e) => {
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]');
    return cell && el.contains(cell) ? Number(cell.dataset.i) : null;
  };
  el.addEventListener('pointerdown', (e) => {
    const i = cellAt(e);
    if (s.phase !== 'prove' || i === null) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    last = i;
    pressCell(s, i);
  });
  el.addEventListener('pointermove', (e) => {
    if (s.phase !== 'prove' || last === null) return;
    const i = cellAt(e);
    if (i === null || i === last) return;
    last = i;
    dragCell(s, i);
  });
  const lift = () => {
    last = null;
    // Ist die Farbe fertig, gleich zur nächsten offenen springen
    if (s.phase !== 'prove' || !colorDone(s, s.sel)) return;
    const next = [...Array(s.L.colors).keys()].find((c) => !colorDone(s, c));
    if (next !== undefined) { s.sel = next; update(s); }
  };
  el.addEventListener('pointerup', lift);
  el.addEventListener('pointercancel', lift);
}

// ---------- Darstellung ----------
const stone = (c, extra = '') => h('span', { class: `link-stone lc${c} ${extra}` }, LETTERS[c]);

function pathLayer(s) {
  const NS = 'http://www.w3.org/2000/svg';
  const { w, h: rows } = s.board;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w * 100} ${rows * 100}`);
  svg.setAttribute('class', 'link-paths');
  s.paths.forEach((path, c) => {
    if (!path.length) return;
    const line = document.createElementNS(NS, path.length > 1 ? 'polyline' : 'circle');
    const point = (i) => [(i % w) * 100 + 50, Math.floor(i / w) * 100 + 50];
    if (path.length > 1) line.setAttribute('points', path.map((i) => point(i).join(',')).join(' '));
    else {
      const [x, y] = point(path[0]);
      line.setAttribute('cx', x);
      line.setAttribute('cy', y);
      line.setAttribute('r', 12);
    }
    line.setAttribute('stroke', COLOR_VALUES[c]);
    svg.append(line);
  });
  return svg;
}

function boardCells(s) {
  // Fehlende Steine an den Wegenden blass einzeichnen, damit der Beweis nachvollziehbar ist
  const ghosts = new Map();
  if (s.phase !== 'place') {
    s.paths.forEach((path, c) => {
      if (!colorDone(s, c)) return;
      [path[0], path[path.length - 1]].forEach((i) => { if (s.stones[i] < 0) ghosts.set(i, c); });
    });
  }
  return s.board.cells.map((used, i) => {
    if (!used) return h('span', { class: 'link-hole' });
    const c = s.stones[i];
    const inner = c >= 0
      ? stone(c, `${s.preset.has(i) ? 'preset' : ''} ${s.mine.includes(i) && s.phase === 'place' ? 'fresh' : ''}`)
      : ghosts.has(i) ? stone(ghosts.get(i), 'ghost') : null;
    const row = Math.floor(i / s.board.w) + 1;
    const col = (i % s.board.w) + 1;
    return h('button', {
      class: 'link-cell', type: 'button', 'data-i': i,
      'aria-label': `Zeile ${row}, Spalte ${col}${c >= 0 ? `: Stein ${LETTERS[c]}` : ''}`,
      // detail 0 = per Tastatur ausgelöst; Finger und Maus zeichnen über pointer-Ereignisse
      onclick: (e) => {
        if (s.phase === 'place') tapPlace(s, i);
        else if (s.phase === 'prove' && e.detail === 0) pressCell(s, i);
      },
    }, inner);
  });
}

function paletteButtons(s) {
  if (s.phase !== 'place' && s.phase !== 'prove') return [];
  const proving = s.phase === 'prove';
  return [...Array(s.L.colors).keys()].map((c) => h('button', {
    class: `link-color lc${c}`,
    type: 'button',
    disabled: !proving && (mover(s).bot || !choosable(s).includes(c)),
    'aria-pressed': String(s.sel === c && (proving || (!mover(s).bot && choosable(s).includes(c)))),
    onclick: () => { s.sel = c; update(s); },
  }, proving ? `${LETTERS[c]} ${colorDone(s, c) ? '✓' : `${s.paths[c].length}/${s.L.min}`}` : `${LETTERS[c]} ×${2 - count(s, c)}`));
}

function statusText(s) {
  if (s.phase === 'over') return s.message;
  if (s.phase === 'wait') return `${s.message} ${s.players[1 - s.caller].name} sucht die Wege …`;
  if (s.phase === 'prove') {
    return `${s.message} ${s.players[1 - s.caller].name}, beweise es: Zeichne für jede Farbe einen Weg mit mindestens ${s.L.min} Feldern.`;
  }
  const p = mover(s);
  if (p.bot) return `🤖 ${p.name} überlegt …`;
  if (!openColors(s).length) return `${p.name}: Alle Steine liegen. Rufe „Unmöglich!“.`;
  const rest = s.need - s.mine.length;
  return `${p.name}, lege ${rest} ${rest === 1 ? 'Stein' : 'Steine'}${rest === 2 ? ' in zwei Farben' : ''}.`;
}

function actionButtons(s) {
  const button = (text, onclick, extra = {}) => h('button', { class: 'btn', type: 'button', onclick, ...extra }, text);
  if (s.phase === 'place') {
    return [button('Unmöglich!', () => callImpossible(s), {
      class: 'btn primary block big',
      disabled: mover(s).bot || s.mine.length > 0 || !placedSinceStart(s),
    })];
  }
  if (s.phase === 'prove') {
    return [
      button('Wege löschen', () => { s.paths = s.paths.map(() => []); update(s); }),
      button('Ich schaffe es nicht', () => giveUp(s)),
    ];
  }
  if (s.phase !== 'over') return [];
  const done = s.players[s.winner].score >= s.target;
  return [button(done ? 'Ergebnis ansehen' : 'Nächste Runde →', () => (done ? matchOver(s) : newRound(s)), { class: 'btn primary block big' })];
}

function update(s) {
  const { ui } = s;
  ui.score.replaceChildren(scoreboard(s.players, (p) => `${p.score} / ${s.target}`));
  ui.status.textContent = statusText(s);
  ui.palette.replaceChildren(...paletteButtons(s));
  ui.board.classList.toggle('drawing', s.phase === 'prove');
  ui.board.replaceChildren(...boardCells(s), pathLayer(s));
  ui.actions.replaceChildren(...actionButtons(s));
}
