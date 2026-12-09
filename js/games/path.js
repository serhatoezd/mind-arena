import { h, render, setupScreen, gameHeader, endScreen, rank, scoreboard } from '../common.js';
import { sfx, sleep } from '../fx.js';

export const meta = {
  id: 'mindpath',
  icon: '👣',
  accent: '#5aa9e6',
  title: 'Mind Path',
  players: '1–4 Spieler',
  tagline: 'Ein Weg leuchtet kurz auf – tippe ihn aus dem Gedächtnis nach. Er wird jedes Mal länger.',
  features: ['Merken', '3 Stufen', 'Rekord'],
  isNew: true,
};

// step: Millisekunden je aufleuchtendem Feld (anfangs), extra: zusätzliche Felder im Weg
const LEVELS = {
  easy: { label: 'Leicht', step: 560, extra: 0 },
  normal: { label: 'Mittel', step: 450, extra: 1 },
  hard: { label: 'Schwer', step: 350, extra: 2 },
};
// Alle drei Runden kommt die nächste Phase: größeres Feld und ab Phase 3 neue Schrittarten
const ROUNDS_PER_PHASE = 3;
const PHASES = [
  { size: 5, move: 'straight', news: 'Los geht es.' },
  { size: 6, move: 'straight', news: 'Neu: Das Feld ist größer.' },
  { size: 7, move: 'diagonal', news: 'Neu: Größeres Feld, und der Weg darf auch schräg gehen.' },
  { size: 8, move: 'jump', news: 'Neu: Größeres Feld, und der Weg springt. Merk dir die Reihenfolge.' },
];
const LIVES = 3;
// So viel Schwierigkeit über dem Anfang schafft der Computer nur noch jedes zweite Mal
const BOT_SKILL = { easy: 1, normal: 3, hard: 5 };

const RULES = [
  'Ein Weg leuchtet Feld für Feld auf und verschwindet dann. Nur das erste Feld bleibt sichtbar.',
  'Tippe den Weg in der richtigen Reihenfolge nach.',
  `Jeder hat ${LIVES} Leben. Ein falsches Feld kostet eines.`,
  'Es wird immer schwerer: Die Wege werden länger und schneller. Ab Runde 4 wächst das Feld auf 6×6, ab Runde 7 auf 7×7 (auch schräg), ab Runde 10 auf 8×8 (mit Sprüngen).',
  'Schwierigkeit: Leicht hat den normalen Weg im ruhigen Tempo. Mittel hat einen Weg mit einem Feld mehr, und er leuchtet schneller auf. Schwer hat zwei Felder mehr und leuchtet sehr schnell auf.',
  'Solo: Wie viele Runden schaffst du? Dein Rekord wird gespeichert.',
  'Mehrere Spieler: Ihr seid abwechselnd dran, jeder mit einem eigenen Weg gleicher Länge. Wer als Letzter noch Leben hat, gewinnt.',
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
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 1, max: 4, onStart: play, options: OPTIONS });
}

// ---------- Weg ----------
const distance = (a, b, size) => {
  const rows = Math.abs(Math.floor(a / size) - Math.floor(b / size));
  const cols = Math.abs((a % size) - (b % size));
  return { straight: rows + cols, any: Math.max(rows, cols) };
};

// Welche Felder dürfen auf das Ende des Wegs folgen?
function nextSteps(path, size, move) {
  const end = path[path.length - 1];
  return Array.from({ length: size * size }, (_, i) => i).filter((i) => {
    if (path.includes(i)) return false;
    if (move === 'jump') return distance(i, end, size).any > 1;
    if (move === 'diagonal') return distance(i, end, size).any === 1;
    // gerade: der Weg berührt sich selbst nie, damit er gut zu erkennen ist
    return distance(i, end, size).straight === 1 && path.filter((o) => distance(i, o, size).straight === 1).length === 1;
  });
}

export function makePath(size, length, move) {
  let best = [];
  for (let attempt = 0; attempt < 3000 && best.length < length; attempt++) {
    const path = [Math.floor(Math.random() * size * size)];
    while (path.length < length) {
      const next = nextSteps(path, size, move);
      if (!next.length) break;
      path.push(next[Math.floor(Math.random() * next.length)]);
    }
    if (path.length > best.length) best = path;
  }
  return best;
}

// ---------- Ablauf ----------
function play(players, opts) {
  const L = LEVELS[opts.level];
  nextRound({
    setup: players,
    opts,
    L,
    solo: players.length === 1,
    round: 0,
    players: players.map((p) => ({ ...p, lives: LIVES, solved: 0 })),
    queue: [],
  });
}

const alive = (s) => s.players.filter((p) => p.lives > 0);
const phaseIndex = (round) => Math.min(PHASES.length - 1, Math.floor((round - 1) / ROUNDS_PER_PHASE));
// Sprünge sind viel schwerer zu merken, deshalb beginnt dort die Länge wieder etwas kürzer
function lengthNow(s) {
  const jumping = PHASES[phaseIndex(s.round)].move === 'jump';
  const base = jumping ? 5 + Math.floor((s.round - 10) / 2) : 4 + Math.ceil(s.round * 0.6);
  return Math.min(base + s.L.extra, jumping ? 12 : 13);
}

// Erst wenn alle ihre Runde gespielt haben, wird entschieden – so ist es fair
function isOver(s) {
  const left = alive(s);
  if (!left.some((p) => !p.bot)) return true;
  return !s.solo && left.length < 2;
}

function nextRound(s) {
  if (s.round && isOver(s)) return gameOver(s);
  s.round++;
  s.queue = alive(s);
  nextTurn(s);
}

function nextTurn(s) {
  const p = s.queue.shift();
  if (!p) return nextRound(s);
  turn(s, p);
}

function hearts(p) {
  return '❤️'.repeat(p.lives) + '🖤'.repeat(LIVES - p.lives);
}

function turn(s, p) {
  const phase = PHASES[phaseIndex(s.round)];
  const { size } = phase;
  const step = Math.max(260, s.L.step - s.round * 20);
  const path = makePath(size, lengthNow(s), phase.move);
  const newPhase = s.round === 1 || phaseIndex(s.round) !== phaseIndex(s.round - 1);
  const ui = {
    status: h('p', { class: 'path-status', 'aria-live': 'polite' }),
    board: h('div', { class: 'path-board', style: { '--size': size } }),
    actions: h('div', { class: 'actions path-actions' }),
    score: h('div'),
  };
  let pos = 0;
  let accepting = false;

  const cells = Array.from({ length: size * size }, (_, i) => h('button', {
    class: 'path-cell',
    type: 'button',
    'aria-label': `Zeile ${Math.floor(i / size) + 1}, Spalte ${(i % size) + 1}`,
    onclick: () => tap(i),
  }));
  ui.board.append(...cells);

  const mark = (i, kind, text = '') => {
    cells[i].className = `path-cell ${kind}`;
    cells[i].textContent = text;
  };
  const drawScore = () => ui.score.replaceChildren(scoreboard(s.players,
    (o) => (o.bot && !o.lives ? '–' : hearts(o)),
    (o) => `Geschafft: ${o.solved} ${o.solved === 1 ? 'Runde' : 'Runden'}`,
    (o) => o === p));
  const button = (text, onclick) => {
    ui.actions.replaceChildren(h('button', { class: 'btn primary block big', type: 'button', onclick }, text));
  };

  async function show() {
    ui.actions.replaceChildren();
    ui.status.textContent = p.bot ? `🤖 ${p.name} merkt sich den Weg …` : 'Merk dir den Weg …';
    await sleep(500);
    for (let k = 0; k < path.length; k++) {
      if (!ui.board.isConnected) return; // Spiel wurde inzwischen verlassen
      mark(path[k], 'lit', String(k + 1));
      sfx.peg();
      await sleep(step);
    }
    await sleep(900);
    if (!ui.board.isConnected) return;
    path.forEach((i) => mark(i, ''));
    mark(path[0], 'lit', '1');
    pos = 1;
    if (p.bot) return botAnswer();
    accepting = true;
    ui.status.textContent = 'Jetzt tippe den Weg weiter.';
  }

  async function botAnswer() {
    const over = path.length - 5 + phaseIndex(s.round) * 0.5 - BOT_SKILL[s.opts.bot];
    const success = Math.random() < 1 / (1 + Math.exp(over * 0.9));
    const stop = success ? path.length : 1 + Math.floor(Math.random() * (path.length - 1));
    while (pos < stop) {
      await sleep(260);
      if (!ui.board.isConnected) return;
      mark(path[pos], 'ok', String(pos + 1));
      pos++;
    }
    if (success) return solved();
    await sleep(260);
    if (!ui.board.isConnected) return;
    const wrong = cells.findIndex((_, i) => !path.includes(i));
    failed(wrong);
  }

  function tap(i) {
    if (!accepting || path.slice(0, pos).includes(i)) return;
    if (i !== path[pos]) return failed(i);
    mark(i, 'ok', String(pos + 1));
    sfx.peg();
    pos++;
    if (pos === path.length) solved();
  }

  async function solved() {
    accepting = false;
    p.solved++;
    drawScore();
    ui.status.textContent = `Richtig! ${path.length} Felder geschafft.`;
    sfx.select();
    await sleep(1400);
    if (ui.board.isConnected) nextTurn(s);
  }

  function failed(wrong) {
    accepting = false;
    p.lives--;
    if (wrong !== undefined) mark(wrong, 'bad', '✕');
    path.forEach((i, k) => { if (k >= pos) mark(i, 'lit', String(k + 1)); });
    drawScore();
    sfx.lose();
    ui.status.textContent = p.lives
      ? `Daneben. So ging der Weg. ${p.name} hat noch ${p.lives} Leben.`
      : `Keine Leben mehr für ${p.name}.`;
    button('Weiter →', () => nextTurn(s));
  }

  drawScore();
  render(
    gameHeader(meta, `${s.L.label} · Runde ${s.round} · ${path.length} Felder`),
    h('div', { class: 'card path-card' },
      h('h3', { class: 'center' }, s.solo ? 'Dein Weg' : [h('span', { class: 'hl' }, p.name), ' ist dran']),
      ui.status, ui.board, ui.actions),
    h('div', { class: 'card' }, ui.score));

  // Solo geht es flüssig weiter, außer wenn eine neue Phase beginnt; sonst bestätigt jeder, dass er hinschaut
  if (p.bot || (s.solo && !newPhase)) show();
  else {
    ui.status.textContent = newPhase ? phase.news : 'Bereit? Schau genau hin.';
    button('▶ Weg zeigen', show);
  }
}

function gameOver(s) {
  if (s.solo) {
    const p = s.players[0];
    const key = `ma-path-rounds-${s.opts.level}`;
    const prev = Number(localStorage.getItem(key) || 0);
    const record = p.solved > prev;
    if (record) localStorage.setItem(key, String(p.solved));
    return endScreen(meta, {
      title: record ? 'Neuer Rekord! 🎉' : 'Alle Leben verbraucht',
      text: `Stufe ${s.L.label}`,
      ranking: [{ player: p, place: 1 }],
      value: () => '',
      humanWon: record,
      extra: h('div', { class: 'stat-row' },
        h('div', { class: 'stat' }, h('b', {}, p.solved), 'Runden geschafft'),
        h('div', { class: 'stat' }, h('b', {}, Math.max(p.solved, prev)), `Rekord (${s.L.label})`)),
      onReplay: () => play(s.setup, s.opts),
    });
  }
  // Wer noch Leben hat, steht vorn; danach zählen die geschafften Runden
  endScreen(meta, {
    ranking: rank(s.players, (p) => (p.lives > 0 ? 1000 : 0) + p.solved),
    value: (p) => `${p.solved} ${p.solved === 1 ? 'Runde' : 'Runden'}`,
    text: `Stufe ${s.L.label} · ${s.round} Runden`,
    onReplay: () => play(s.setup, s.opts),
  });
}
