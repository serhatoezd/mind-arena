import { h, render, setupScreen, gameHeader, endScreen, pick } from '../common.js';

export const meta = {
  id: 'logic',
  icon: '🔐',
  title: 'Code-Knacker',
  players: '1–4 Spieler',
  tagline: 'Knacke den geheimen Farbcode durch reine Logik – allein oder im Wettlauf gegen andere.',
};

const COLORS = ['#e0283c', '#f28c28', '#f2c14e', '#3ccf8e', '#3d8bfd', '#b44bdb'];
const COLOR_NAMES = ['Rot', 'Orange', 'Gelb', 'Grün', 'Blau', 'Lila'];
const LEN = 4;
const MAX_TRIES = 10;

const RULES = [
  `Der Computer denkt sich einen geheimen Code aus ${LEN} Farben aus. Farben können mehrfach vorkommen.`,
  'Gib einen Tipp ab. Du erfährst, wie gut er war:',
  '● Goldener Punkt = richtige Farbe an der richtigen Stelle.',
  '○ Weißer Ring = richtige Farbe, aber an der falschen Stelle.',
  `Allein: Knacke den Code in höchstens ${MAX_TRIES} Versuchen.`,
  'Mehrere Spieler: Ihr ratet abwechselnd denselben Code und seht alle Tipps. Wer ihn zuerst knackt, gewinnt.',
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 1, max: 4, onStart: play });
}

const randomCode = () => Array.from({ length: LEN }, () => Math.floor(Math.random() * COLORS.length));

export function feedback(code, guess) {
  let black = 0;
  const cCount = Array(COLORS.length).fill(0);
  const gCount = Array(COLORS.length).fill(0);
  for (let i = 0; i < LEN; i++) {
    if (code[i] === guess[i]) black++;
    cCount[code[i]]++;
    gCount[guess[i]]++;
  }
  let total = 0;
  for (let c = 0; c < COLORS.length; c++) total += Math.min(cCount[c], gCount[c]);
  return { black, white: total - black };
}

let ALL_CODES = null;
function allCodes() {
  if (ALL_CODES) return ALL_CODES;
  ALL_CODES = [];
  const n = COLORS.length ** LEN;
  for (let x = 0; x < n; x++) {
    const code = [];
    let y = x;
    for (let i = 0; i < LEN; i++) { code.push(y % COLORS.length); y = Math.floor(y / COLORS.length); }
    ALL_CODES.push(code);
  }
  return ALL_CODES;
}

// Computer: wählt meist einen Code, der zu allen bisherigen Hinweisen passt
function botGuess(board) {
  if (board.length === 0 || Math.random() < 0.2) return randomCode();
  const candidates = allCodes().filter((c) => board.every((row) => {
    const f = feedback(c, row.guess);
    return f.black === row.black && f.white === row.white;
  }));
  return candidates.length ? pick(candidates) : randomCode();
}

function peg(color, extra = {}) {
  return h('span', {
    class: 'peg' + (color == null ? ' empty' : ''),
    style: color == null ? {} : { background: COLORS[color] },
    title: color == null ? 'leer' : COLOR_NAMES[color],
    ...extra,
  });
}

function fbView({ black, white }) {
  return h('div', { class: 'fb', title: `${black} richtig platziert, ${white} richtige Farbe` },
    Array.from({ length: black }, () => h('span', { class: 'b' })),
    Array.from({ length: white }, () => h('span', { class: 'w' })),
    black + white === 0 ? h('span', { class: 'muted', style: { width: 'auto', height: 'auto', fontSize: '.8rem' } }, 'nichts') : null);
}

function boardView(s) {
  if (!s.board.length) return h('p', { class: 'muted' }, 'Noch keine Tipps.');
  return h('div', { class: 'board' },
    s.board.map((row, i) => h('div', { class: 'board-row' },
      h('span', { class: 'name' }, `${i + 1}. ${s.players[row.player].name}`),
      h('div', { class: 'pegs' }, row.guess.map((c) => peg(c))),
      fbView(row))));
}

const legend = () => h('div', { class: 'legend' },
  h('span', {}, h('span', { class: 'fb' }, h('span', { class: 'b' })), 'richtige Farbe, richtige Stelle'),
  h('span', {}, h('span', { class: 'fb' }, h('span', { class: 'w' })), 'richtige Farbe, falsche Stelle'));

function play(players) {
  const s = {
    setup: players,
    players: players.map((p) => ({ ...p, tries: 0 })),
    code: randomCode(),
    board: [],
    turn: 0,
  };
  nextTurn(s);
}

function nextTurn(s) {
  const active = s.players.filter((p) => p.tries < MAX_TRIES);
  if (!active.length) return finish(s, null);
  while (s.players[s.turn].tries >= MAX_TRIES) s.turn = (s.turn + 1) % s.players.length;
  const p = s.players[s.turn];
  if (p.bot) botTurn(s, p);
  else humanTurn(s, p);
}

function subtitle(s, p) {
  return s.players.length > 1
    ? `${p.name} ist dran · Versuch ${p.tries + 1} von ${MAX_TRIES}`
    : `Versuch ${p.tries + 1} von ${MAX_TRIES}`;
}

function humanTurn(s, p) {
  const current = [];
  const slots = h('div', { class: 'slots' });
  const submit = h('button', { class: 'btn primary block', disabled: true, onclick: () => applyGuess(s, [...current]) }, 'Tipp abgeben');

  function drawSlots() {
    slots.replaceChildren(...Array.from({ length: LEN }, (_, i) => peg(current[i] ?? null, {
      role: 'button', tabindex: 0, 'aria-label': `Feld ${i + 1}`,
      onclick: () => { if (current[i] != null) { current.splice(i, 1); drawSlots(); } },
    })));
    submit.disabled = current.length !== LEN;
  }
  drawSlots();

  render(
    gameHeader(meta, subtitle(s, p)),
    h('div', { class: 'card' },
      h('h3', {}, s.players.length > 1 ? `${p.name}, dein Tipp` : 'Dein Tipp'),
      h('p', { class: 'muted' }, 'Tippe Farben an, um die Felder zu füllen. Tippe ein Feld an, um es zu leeren.'),
      slots,
      h('div', { class: 'palette' },
        COLORS.map((_, c) => h('button', {
          class: 'peg peg-btn', style: { background: COLORS[c] }, 'aria-label': COLOR_NAMES[c], title: COLOR_NAMES[c],
          onclick: () => { if (current.length < LEN) { current.push(c); drawSlots(); } },
        }))),
      h('div', { class: 'actions' }, submit)),
    h('div', { class: 'card', style: { marginTop: '16px' } },
      h('h3', {}, 'Bisherige Tipps'),
      legend(),
      boardView(s)));
}

function botTurn(s, p) {
  render(
    gameHeader(meta, subtitle(s, p)),
    h('div', { class: 'card' },
      h('div', { class: 'thinking' }, `🤔 ${p.name} denkt nach …`),
      legend(),
      boardView(s)));
  setTimeout(() => applyGuess(s, botGuess(s.board)), 900);
}

function applyGuess(s, guess) {
  const p = s.players[s.turn];
  p.tries++;
  const f = feedback(s.code, guess);
  s.board.push({ player: s.turn, guess, ...f });
  if (f.black === LEN) return finish(s, p);
  s.turn = (s.turn + 1) % s.players.length;
  nextTurn(s);
}

function finish(s, winner) {
  const codeView = h('div', { class: 'slots' }, s.code.map((c) => peg(c)));
  const solo = s.players.length === 1;
  let title;
  let text;
  if (winner) {
    title = solo ? 'Code geknackt! 🎉' : `${winner.name} knackt den Code!`;
    text = solo
      ? `Du hast ${winner.tries} von ${MAX_TRIES} Versuchen gebraucht.`
      : `Nach insgesamt ${s.board.length} Tipps. ${winner.name} brauchte ${winner.tries} eigene Versuche.`;
  } else {
    title = 'Der Code bleibt geheim 😈';
    text = 'Alle Versuche sind aufgebraucht.';
  }
  endScreen(meta, {
    title,
    text,
    ranking: winner
      ? [{ player: winner, place: 1 }, ...s.players.filter((p) => p !== winner).map((p) => ({ player: p, place: 2 }))]
      : s.players.map((p) => ({ player: p, place: 1 })),
    value: (p) => (p === winner ? 'geknackt' : `${p.tries} Versuche`),
    onReplay: () => play(s.setup),
  });
  // Lösung unter der Überschrift anzeigen
  const podium = document.querySelector('.podium');
  if (podium) podium.append(h('p', { class: 'muted' }, 'Die Lösung war:'), codeView);
}
