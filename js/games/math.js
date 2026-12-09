import { h, render, setupScreen, gameHeader, endScreen, pick, rank, scoreboard } from '../common.js';
import { sfx, confetti, sleep } from '../fx.js';

export const meta = {
  id: 'mindmath',
  icon: '🧮',
  accent: '#ffe14d',
  title: 'Mind Math',
  players: '1–4 Spieler',
  tagline: 'Finde die geheime Rechnung. Jeder Tipp verrät dir, welche Zeichen stimmen.',
  features: ['Rechnen', 'Logik', '3 Stufen'],
  isNew: true,
};

const LEVELS = {
  easy: { len: 6, ops: ['+', '−'], tries: 6, mult: 1, label: 'Leicht' },
  normal: { len: 8, ops: ['+', '−', '×', '÷'], tries: 6, mult: 2, label: 'Normal' },
  hard: { len: 10, ops: ['+', '−', '×', '÷'], tries: 6, mult: 3, label: 'Schwer', sample: 20000 },
};
const MAX_HINTS = 2;
// Anteil der Züge, in denen der Computer die bisherigen Tipps ignoriert
const BOT_RANDOM = { easy: 0.6, normal: 0.25, hard: 0 };
const MARK_TEXT = { hit: 'richtig', near: 'kommt vor, aber woanders', miss: 'kommt nicht (öfter) vor' };

const RULES = [
  'Gesucht ist eine geheime Rechnung, zum Beispiel 12+35=47. Jedes Feld ist eine Ziffer, ein Rechenzeichen oder das Gleichheitszeichen, 12+35=47 hat also 8 Felder.',
  'Die gesuchte Rechnung stimmt immer, Punkt vor Strich gilt. Deine Tipps dürfen auch falsch gerechnet sein, um Zeichen auszuprobieren.',
  'Die Reihenfolge zählt: 35+12=47 ist nicht dasselbe wie 12+35=47.',
  'Grün = richtiges Zeichen an der richtigen Stelle. Gold = kommt vor, aber woanders. Grau = kommt nicht (öfter) vor.',
  'Doppelte Zeichen, Beispiel: Gesucht 7+2=9, getippt 2+2=4. Die zweite 2 wird grün, die erste grau, denn es gibt nur eine 2.',
  'Schwierigkeit: Leicht hat 6 Felder und nur + und −. Normal hat 8 Felder und auch × und ÷. Schwer hat 10 Felder und mindestens 2 Rechenzeichen.',
  '💡 Hinweis: Verrät etwas über deine Rechnung (z. B. ob das Ergebnis gerade ist), aber keine Stelle. Er kostet einen Versuch, höchstens 2 pro Runde.',
  'Solo: Je weniger Versuche und Hinweise, desto mehr Punkte. Dein Rekord wird gespeichert.',
  'Mehrere Spieler: Jeder bekommt eine eigene Rechnung, ihr ratet abwechselnd. Wer seine mit den wenigsten Versuchen findet, holt die Runde – bei Gleichstand alle Besten.',
];

const OPTIONS = [
  { id: 'level', label: 'Schwierigkeit', default: 'easy', choices: [
    { value: 'easy', label: 'Leicht' },
    { value: 'normal', label: 'Normal' },
    { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'bot', label: 'Computer-Stärke', default: 'normal', choices: [
    { value: 'easy', label: 'Leicht' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'rounds', label: 'Runden', default: '3', choices: [
    { value: '1', label: '1 Runde' }, { value: '3', label: '3 Runden' }, { value: '5', label: '5 Runden' },
  ] },
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 1, max: 4, onStart: play, options: OPTIONS });
}

// ---------- Rechen-Logik ----------
// Wert eines Terms mit Punkt vor Strich; null bei ungültiger Schreibweise
export function evaluate(term) {
  if (!/^(0|[1-9]\d*)([+−×÷](0|[1-9]\d*))*$/.test(term)) return null;
  const parts = term.split(/([+−×÷])/);
  let sum = 0;
  let sign = 1;
  let product = Number(parts[0]);
  for (let i = 1; i < parts.length; i += 2) {
    const op = parts[i];
    const n = Number(parts[i + 1]);
    if (op === '×') product *= n;
    else if (op === '÷') {
      if (n === 0) return null;
      product /= n;
    } else {
      sum += sign * product;
      sign = op === '+' ? 1 : -1;
      product = n;
    }
  }
  return sum + sign * product;
}

export function feedback(code, guess) {
  const marks = Array(code.length).fill('miss');
  const open = {};
  for (let i = 0; i < code.length; i++) {
    if (guess[i] === code[i]) marks[i] = 'hit';
    else open[code[i]] = (open[code[i]] || 0) + 1;
  }
  for (let i = 0; i < code.length; i++) {
    if (marks[i] !== 'hit' && open[guess[i]] > 0) {
      marks[i] = 'near';
      open[guess[i]]--;
    }
  }
  return marks;
}

// Bei 10 Zeichen gibt es zu viele Rechnungen zum Aufzählen, daher eine große Zufallsauswahl
function sampleEquations(L) {
  const found = new Set();
  const number = () => 1 + Math.floor(Math.random() * (Math.random() < 0.5 ? 9 : 99));
  while (found.size < L.sample) {
    let term = String(number());
    const count = Math.random() < 0.6 ? 2 : 3;
    for (let i = 0; i < count; i++) term += pick(L.ops) + number();
    const value = evaluate(term);
    if (Number.isInteger(value) && value >= 0 && `${term}=${value}`.length === L.len) found.add(`${term}=${value}`);
  }
  return [...found];
}

// Mögliche Geheim-Rechnungen einer Stufe (ohne die Zahl 0 im Term)
const cache = {};
function allEquations(L) {
  if (cache[L.len]) return cache[L.len];
  if (L.sample) return (cache[L.len] = sampleEquations(L));
  const list = [];
  const build = (term, size, hasOp) => {
    if (term.length === size) {
      if (!hasOp) return;
      const value = evaluate(term);
      if (!Number.isInteger(value) || value < 0) return;
      const eq = `${term}=${value}`;
      if (eq.length === L.len) list.push(eq);
      return;
    }
    // nächste Zahl (1–3 Stellen), davor bei Bedarf ein Rechenzeichen
    for (const op of term ? L.ops : ['']) {
      const room = size - term.length - op.length;
      for (let digits = 1; digits <= Math.min(3, room); digits++) {
        for (let n = 10 ** (digits - 1); n < 10 ** digits; n++) build(term + op + n, size, hasOp || op !== '');
      }
    }
  };
  for (let size = 3; size <= L.len - 2; size++) build('', size, false);
  return (cache[L.len] = list);
}

const matches = (candidate, row) => feedback(candidate, row.guess).join() === row.marks.join();

function botGuess(s, p) {
  const all = allEquations(s.L);
  const fits = (c) => p.hints.every((hint) => hint.test(c));
  const careless = !p.board.length || Math.random() < BOT_RANDOM[s.opts.bot];
  const candidates = all.filter((c) => fits(c) && (careless || p.board.every((row) => matches(c, row))));
  return pick(candidates);
}

// ---------- Hinweise ----------
const OP_NAMES = { '+': 'Plus (+)', '−': 'Minus (−)', '×': 'Mal (×)', '÷': 'Geteilt (÷)' };
const result = (eq) => Number(eq.split('=')[1]);
const numbers = (eq) => eq.split('=')[0].split(/[+−×÷]/).map(Number);
const hasDouble = (eq) => {
  const digits = eq.replace(/\D/g, '');
  return new Set(digits).size < digits.length;
};

// Jede Art liefert zur Rechnung eine wahre Aussage; keine verrät, was in welchem Feld steht
const HINT_KINDS = {
  parity: (code) => {
    const rest = result(code) % 2;
    return { text: `Das Ergebnis ist ${rest ? 'ungerade' : 'gerade'}.`, test: (eq) => result(eq) % 2 === rest };
  },
  size: (code) => {
    const border = code.length >= 10 ? 100 : 10;
    const small = result(code) < border;
    return { text: `Das Ergebnis ist ${small ? `kleiner als ${border}` : `mindestens ${border}`}.`, test: (eq) => (result(eq) < border) === small };
  },
  operator: (code) => {
    const op = pick(code.match(/[+−×÷]/g));
    return { text: `In der Rechnung kommt ${OP_NAMES[op]} vor.`, test: (eq) => eq.includes(op) };
  },
  double: (code) => {
    const yes = hasDouble(code);
    return { text: yes ? 'Mindestens eine Ziffer kommt mehrfach vor.' : 'Keine Ziffer kommt doppelt vor.', test: (eq) => hasDouble(eq) === yes };
  },
  order: (code) => {
    const compare = (eq) => Math.sign(numbers(eq)[0] - numbers(eq)[1]);
    const sign = compare(code);
    const word = sign > 0 ? 'größer als die' : sign < 0 ? 'kleiner als die' : 'genauso groß wie die';
    return { text: `Die erste Zahl ist ${word} zweite.`, test: (eq) => compare(eq) === sign };
  },
};

// Zufälliger Hinweis einer Art, die der Spieler noch nicht hatte
export function makeHint(code, used = []) {
  const kind = pick(Object.keys(HINT_KINDS).filter((k) => !used.some((u) => u.kind === k)));
  return { kind, ...HINT_KINDS[kind](code) };
}

// ---------- Darstellung ----------
function tile(char, mark, extra = {}) {
  return h(extra.onclick ? 'button' : 'span', {
    class: `eq-tile ${mark || ''}`,
    ...(extra.onclick ? { type: 'button' } : {}),
    ...(mark && MARK_TEXT[mark] ? { title: `${char}: ${MARK_TEXT[mark]}` } : {}),
    ...extra,
  }, char);
}

const eqRow = (chars, marks = [], extra = () => ({})) => h('div', { class: 'eq-row', style: { '--len': chars.length } },
  chars.map((c, i) => tile(c ?? '', marks[i], extra(c, i))));

function boardView(p) {
  if (!p.board.length) return h('p', { class: 'muted center' }, 'Noch keine Tipps.');
  return h('div', { class: 'eq-board' }, p.board.map((row) => eqRow([...row.guess], row.marks)).reverse());
}

const legend = () => h('div', { class: 'legend' },
  Object.entries(MARK_TEXT).map(([mark, text]) => h('span', {}, h('span', { class: `eq-dot ${mark}` }), text)));

function hintView(p) {
  if (!p.hints.length) return null;
  return h('div', { class: 'hint-box' }, p.hints.map((hint) => h('div', {}, `💡 ${hint.text}`)));
}

// Beste bisher bekannte Markierung je Zeichen, zum Einfärben der Tasten
function keyMarks(p) {
  const order = { miss: 1, near: 2, hit: 3 };
  const best = {};
  p.board.forEach((row) => [...row.guess].forEach((c, i) => {
    if (!best[c] || order[row.marks[i]] > order[best[c]]) best[c] = row.marks[i];
  }));
  return best;
}

// ---------- Ablauf ----------
function play(players, opts) {
  const s = {
    setup: players,
    opts,
    L: LEVELS[opts.level],
    solo: players.length === 1,
    totalRounds: players.length === 1 ? 1 : Number(opts.rounds),
    round: 1,
    players: players.map((p) => ({ ...p, wins: 0 })),
  };
  startRound(s);
}

function startRound(s) {
  const used = new Set();
  s.players.forEach((p) => {
    do p.code = pick(allEquations(s.L)); while (used.has(p.code));
    used.add(p.code);
    p.board = [];
    p.hints = [];
    p.tries = 0;
    p.solved = false;
  });
  s.turn = (s.round - 1) % s.players.length;
  nextTurn(s);
}

// Wenigste Versuche, mit denen schon jemand seine Rechnung gefunden hat
const bestTries = (s) => Math.min(Infinity, ...s.players.filter((p) => p.solved).map((p) => p.tries));
// Wie viele Versuche in dieser Runde noch zählen
const limit = (s) => Math.min(s.L.tries, bestTries(s));

// Weiterspielen darf, wer den Besten noch erreichen kann – so haben alle gleich viele Chancen
function nextTurn(s) {
  const canPlay = (p) => !p.solved && p.tries < limit(s);
  if (!s.players.some(canPlay)) return roundOver(s);
  while (!canPlay(s.players[s.turn])) s.turn = (s.turn + 1) % s.players.length;
  const p = s.players[s.turn];
  if (p.bot) botTurn(s, p);
  else humanTurn(s, p);
}

function subtitle(s, p) {
  const r = s.solo ? s.L.label : `Runde ${s.round}/${s.totalRounds} · ${s.L.label}`;
  return `${r} · ${s.solo ? '' : `${p.name}: `}Versuch ${p.tries + 1} von ${s.L.tries}`;
}

// Verbrauchte und übrige Versuche als Punktreihe mit Text
function triesView(s, p) {
  const left = s.L.tries - p.tries;
  return h('div', { class: 'tries' },
    h('div', { class: 'tries-dots', 'aria-hidden': 'true' },
      Array.from({ length: s.L.tries }, (_, i) => h('span', { class: i < p.tries ? 'used' : '' }))),
    h('strong', {}, left === 1 ? 'Letzter Versuch!' : `Noch ${left} Versuche`));
}

function humanTurn(s, p) {
  const L = s.L;
  const current = Array(L.len).fill(null);
  const input = h('div');
  const submit = h('button', { class: 'btn primary block big', type: 'button', onclick: () => send() }, 'Tipp abgeben');

  function draw() {
    input.replaceChildren(eqRow(current, [], (c, i) => ({
      'aria-label': `Feld ${i + 1}${c ? `: ${c}` : ''}`,
      onclick: () => { current[i] = null; draw(); },
    })));
    submit.disabled = current.includes(null);
  }
  function type(char) {
    const free = current.indexOf(null);
    if (free < 0) return;
    current[free] = char;
   
    sfx.peg();
    draw();
  }
  function erase() {
    for (let i = L.len - 1; i >= 0; i--) {
      if (current[i] !== null) { current[i] = null; break; }
    }
   
    draw();
  }
  function send() {
    if (current.includes(null)) return;
    document.removeEventListener('keydown', onKey);
    applyGuess(s, current.join(''));
  }
  // Auch mit der Tastatur spielbar
  function onKey(e) {
    if (!input.isConnected) return document.removeEventListener('keydown', onKey);
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const char = { '-': '−', '*': '×', x: '×', '/': '÷', ':': '÷' }[e.key] || e.key;
    if (/^\d$/.test(char) || char === '=' || L.ops.includes(char)) type(char);
    else if (e.key === 'Backspace') erase();
    else if (e.key === 'Enter') send();
    else return;
    e.preventDefault();
  }

  const marks = keyMarks(p);
  const key = (char) => h('button', { class: `eq-key ${marks[char] || ''}`, type: 'button', onclick: () => type(char) }, char);
  const keypad = h('div', { class: 'eq-keys' },
    h('div', {}, [...'1234567890'].map(key)),
    h('div', {}, [...L.ops, '='].map(key),
      h('button', { class: 'eq-key wide', type: 'button', 'aria-label': 'Löschen', onclick: erase }, '⌫')));

  const hintsLeft = MAX_HINTS - p.hints.length;
  const canHint = p.tries < limit(s) - 1 && hintsLeft > 0;
  // Der Knopf sagt auch, warum gerade kein Hinweis möglich ist
  let hintLabel = `💡 Hinweis holen – noch ${hintsLeft} von ${MAX_HINTS} (−1 Versuch)`;
  if (!hintsLeft) hintLabel = `💡 Keine Hinweise mehr (0 von ${MAX_HINTS})`;
  else if (!canHint) hintLabel = '💡 Kein Hinweis mehr beim letzten Versuch';
  const hintBtn = h('button', {
    class: 'toggle', type: 'button', disabled: !canHint,
    onclick: () => {
      p.hints.push(makeHint(p.code, p.hints));
      p.tries++;
      sfx.select();
      document.removeEventListener('keydown', onKey);
      humanTurn(s, p);
    },
  }, hintLabel);

  draw();
  render(
    gameHeader(meta, subtitle(s, p)),
    h('div', { class: 'card' },
      h('h3', { class: 'center' }, s.solo ? 'Dein Tipp' : [h('span', { class: 'hl' }, p.name), ', dein Tipp']),
      triesView(s, p),
      input, keypad,
      h('div', { class: 'center', style: { marginTop: '16px' } }, hintBtn, hintView(p)),
      h('div', { class: 'actions' }, submit)),
    h('div', { class: 'card' },
      h('h3', {}, 'Deine bisherigen Tipps'),
      legend(),
      boardView(p)));
  document.addEventListener('keydown', onKey);
}

async function botTurn(s, p) {
  const thinking = h('div', { class: 'thinking' }, `🤖 ${p.name} rechnet`);
  render(
    gameHeader(meta, subtitle(s, p)),
    h('div', { class: 'card' }, thinking, hintView(p), legend(), boardView(p)));
  await sleep(1200);
  if (!thinking.isConnected) return; // Spiel wurde inzwischen verlassen
  applyGuess(s, botGuess(s, p));
}

function applyGuess(s, guess) {
  const p = s.players[s.turn];
  p.tries++;
  p.board.push({ guess, marks: feedback(p.code, guess) });
  // Nur die exakt gleiche Rechnung zählt: 35+12=47 ist nicht 12+35=47
  p.solved = guess === p.code;
  sfx.flip();
  s.turn = (s.turn + 1) % s.players.length;
  // Teilen sich mehrere Menschen das Gerät, sieht jeder erst kurz sein Ergebnis
  if (!p.bot && s.players.filter((o) => !o.bot).length > 1) return showResult(s, p);
  nextTurn(s);
}

async function showResult(s, p) {
  const note = h('p', { class: 'muted center' }, p.solved ? 'Gefunden! 🎉' : 'Merk dir die Farben – gleich ist der Nächste dran.');
  render(
    gameHeader(meta, `Runde ${s.round}/${s.totalRounds} · ${p.name}`),
    h('div', { class: 'card' }, note, legend(), boardView(p)));
  await sleep(3000);
  if (note.isConnected) nextTurn(s);
}

function soloScore(s, p) {
  const base = (s.L.tries - p.tries + 1) * 10 * s.L.mult;
  return Math.max(10, Math.round(base - p.hints.length * 15));
}

function roundOver(s) {
  const winners = s.players.filter((p) => p.solved && p.tries === bestTries(s));
  winners.forEach((p) => { p.wins++; });
  const names = winners.map((p) => p.name).join(' & ');
  const solutionOf = (p) => eqRow([...p.code], Array(p.code.length).fill('hit'));
  const solutions = h('div', {}, s.players.map((p) => h('div', {},
    h('div', { class: 'muted eq-name' }, p.name), solutionOf(p))));

  if (s.solo) {
    const p = s.players[0];
    const key = `ma-math-best-${s.opts.level}`;
    const prev = Number(localStorage.getItem(key) || 0);
    const winner = p.solved;
    const score = winner ? soloScore(s, p) : 0;
    const record = winner && score > prev;
    if (record) localStorage.setItem(key, String(score));
    return endScreen(meta, {
      title: winner ? (record ? 'Neuer Rekord! 🎉' : 'Gefunden! 🎉') : 'Die Rechnung bleibt geheim',
      text: winner ? `In ${p.tries} von ${s.L.tries} Versuchen · ${p.hints.length} Hinweis(e) · Stufe ${s.L.label}` : 'Alle Versuche sind aufgebraucht.',
      ranking: [{ player: p, place: 1 }],
      value: () => '',
      humanWon: winner,
      extra: h('div', {},
        h('p', { class: 'muted' }, 'Die Lösung:'), solutionOf(p),
        h('div', { class: 'stat-row' },
          h('div', { class: 'stat' }, h('b', {}, score), 'Punkte'),
          h('div', { class: 'stat' }, h('b', {}, Math.max(score, prev)), `Rekord (${s.L.label})`))),
      onReplay: () => play(s.setup, s.opts),
    });
  }

  if (s.round >= s.totalRounds) {
    return endScreen(meta, {
      ranking: rank(s.players, (p) => p.wins),
      // Ohne eine einzige gewonnene Runde gibt es keinen Sieger und kein Konfetti
      ...(s.players.every((p) => !p.wins) ? { title: 'Unentschieden – keiner hat eine Runde geholt', humanWon: false } : {}),
      value: (p) => `${p.wins} ${p.wins === 1 ? 'Runde' : 'Runden'}`,
      text: winners.length ? `Letzte Runde an ${names}.` : 'In der letzten Runde hat niemand seine Rechnung gefunden.',
      extra: h('div', {}, h('p', { class: 'muted' }, 'Letzte Lösungen:'), solutions),
      onReplay: () => play(s.setup, s.opts),
    });
  }

  render(
    gameHeader(meta, `Runde ${s.round} von ${s.totalRounds} beendet`),
    h('div', { class: 'card center' },
      h('h2', { class: 'glow-title' }, winners.length ? `Runde an ${names}!` : 'Niemand hat seine Rechnung gefunden'),
      h('p', { class: 'muted' }, 'Die Lösungen waren:'),
      solutions,
      scoreboard(s.players, (p) => `${p.wins} 🏅`),
      h('button', { class: 'btn primary big', onclick: () => { s.round++; startRound(s); } }, 'Nächste Runde →')));
  if (winners.some((w) => !w.bot)) { confetti(1800); sfx.win(); } else sfx.lose();
}
