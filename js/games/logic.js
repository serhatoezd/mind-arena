import { h, render, setupScreen, gameHeader, endScreen, pick, rank, scoreboard } from '../common.js';
import { sfx, confetti, sleep } from '../fx.js';

export const meta = {
  id: 'logic',
  icon: '🔐',
  accent: '#ffe14d',
  title: 'Code-Knacker',
  players: '1–4 Spieler',
  tagline: 'Knacke den geheimen Farbcode mit reiner Logik – solo auf Highscore-Jagd oder im Wettrennen über mehrere Runden.',
  features: ['3 Stufen', 'Hinweise', 'Highscore'],
};

const COLORS = ['#2ef2d6', '#ff4fd8', '#ffe14d', '#8b5cff', '#ff8a3d', '#7dff6b', '#3da5ff', '#f4f0ff'];
const NAMES = ['Türkis', 'Pink', 'Gelb', 'Lila', 'Orange', 'Grün', 'Blau', 'Weiß'];
const SYMBOLS = ['●', '▲', '■', '◆', '★', '✚', '⬢', '♥'];
const LEVELS = {
  easy: { len: 4, colors: 6, tries: 12, mult: 1, label: 'Leicht' },
  normal: { len: 4, colors: 6, tries: 10, mult: 1.5, label: 'Normal' },
  hard: { len: 5, colors: 8, tries: 12, mult: 2.5, label: 'Schwer' },
};
const BOT_RANDOM = { easy: 0.6, normal: 0.25, hard: 0 };

const RULES = [
  'Der Computer denkt sich einen geheimen Farbcode aus. Farben können mehrfach vorkommen.',
  'Nach jedem Tipp siehst du: ● Gold = richtige Farbe an der richtigen Stelle, ○ Ring = richtige Farbe, falsche Stelle.',
  '💡 Hinweis: Deckt ein Feld des Codes auf, kostet aber einen Versuch. Im Mehrspieler-Modus sehen ihn alle!',
  'Solo: Je weniger Versuche und Hinweise, desto mehr Punkte. Dein Highscore wird gespeichert.',
  'Mehrere Spieler: Ihr ratet abwechselnd denselben Code. Wer ihn knackt, holt die Runde. Wer die meisten Runden holt, gewinnt.',
];

const OPTIONS = [
  { id: 'level', label: 'Schwierigkeit', default: 'normal', choices: [
    { value: 'easy', label: 'Leicht – 4 Felder, 6 Farben, 12 Versuche' },
    { value: 'normal', label: 'Normal – 4 Felder, 6 Farben, 10 Versuche' },
    { value: 'hard', label: 'Schwer – 5 Felder, 8 Farben, 12 Versuche' },
  ] },
  { id: 'bot', label: 'Computer-Stärke', default: 'normal', choices: [
    { value: 'easy', label: 'Leicht' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'rounds', label: 'Runden (Mehrspieler)', default: '3', choices: [
    { value: '1', label: '1 Runde' }, { value: '3', label: '3 Runden' }, { value: '5', label: '5 Runden' },
  ] },
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 1, max: 4, onStart: play, options: OPTIONS });
}

export function feedback(code, guess, colors) {
  let black = 0;
  const cc = Array(colors).fill(0);
  const gc = Array(colors).fill(0);
  for (let i = 0; i < code.length; i++) {
    if (code[i] === guess[i]) black++;
    cc[code[i]]++;
    gc[guess[i]]++;
  }
  let total = 0;
  for (let c = 0; c < colors; c++) total += Math.min(cc[c], gc[c]);
  return { black, white: total - black };
}

const codeCache = {};
function allCodes(len, colors) {
  const key = `${len}-${colors}`;
  if (codeCache[key]) return codeCache[key];
  const list = [];
  const n = colors ** len;
  for (let x = 0; x < n; x++) {
    const code = [];
    let y = x;
    for (let i = 0; i < len; i++) { code.push(y % colors); y = Math.floor(y / colors); }
    list.push(code);
  }
  return (codeCache[key] = list);
}

const randomCode = (L) => Array.from({ length: L.len }, () => Math.floor(Math.random() * L.colors));

function botGuess(s) {
  const L = s.L;
  if (!s.board.length || Math.random() < BOT_RANDOM[s.opts.bot]) {
    const g = randomCode(L);
    s.hints.forEach((pos) => { g[pos] = s.code[pos]; });
    return g;
  }
  const cand = allCodes(L.len, L.colors).filter((c) => s.hints.every((pos) => c[pos] === s.code[pos])
    && s.board.every((row) => {
      const f = feedback(c, row.guess, L.colors);
      return f.black === row.black && f.white === row.white;
    }));
  return cand.length ? pick(cand) : randomCode(L);
}

function peg(color, extra = {}) {
  if (color == null) return h('span', { class: 'peg empty', ...extra });
  return h('span', {
    class: 'peg', title: NAMES[color],
    style: { background: COLORS[color], '--pc': COLORS[color] },
    ...extra,
  }, SYMBOLS[color]);
}

function fbView({ black, white }) {
  return h('div', { class: 'fb', title: `${black} richtig platziert, ${white} richtige Farbe` },
    Array.from({ length: black }, (_, i) => h('span', { class: 'b', style: { animationDelay: `${i * 0.12}s` } })),
    Array.from({ length: white }, (_, i) => h('span', { class: 'w', style: { animationDelay: `${(black + i) * 0.12}s` } })),
    black + white === 0 ? h('span', { class: 'muted', style: { fontSize: '.8rem' } }, 'nichts') : null);
}

function boardView(s) {
  if (!s.board.length) return h('p', { class: 'muted' }, 'Noch keine Tipps.');
  return h('div', { class: 'board' },
    s.board.map((row, i) => h('div', { class: 'board-row' + (i === s.board.length - 1 ? ' new' : '') },
      h('span', { class: 'name' }, `${i + 1}. ${s.players[row.player].name}`),
      h('div', { class: 'pegs' }, row.guess.map((c) => peg(c))),
      fbView(row))).reverse());
}

const legend = () => h('div', { class: 'legend' },
  h('span', {}, h('span', { class: 'fb' }, h('span', { class: 'b' })), 'richtige Farbe & Stelle'),
  h('span', {}, h('span', { class: 'fb' }, h('span', { class: 'w' })), 'richtige Farbe, falsche Stelle'));

function hintView(s) {
  if (!s.hints.length) return null;
  return h('div', { class: 'hint-box' }, '💡 Bekannt: ',
    s.hints.sort((a, b) => a - b).map((pos) => h('span', { style: { marginRight: '10px' } }, `Feld ${pos + 1} = `, peg(s.code[pos], { style: { width: '22px', height: '22px', fontSize: '.6rem', background: COLORS[s.code[pos]], verticalAlign: 'middle' } }))));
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
  s.code = randomCode(s.L);
  s.board = [];
  s.hints = [];
  s.hintsUsed = 0;
  s.players.forEach((p) => { p.tries = 0; });
  s.turn = (s.round - 1) % s.players.length;
  nextTurn(s);
}

function nextTurn(s) {
  if (!s.players.some((p) => p.tries < s.L.tries)) return roundOver(s, null);
  while (s.players[s.turn].tries >= s.L.tries) s.turn = (s.turn + 1) % s.players.length;
  const p = s.players[s.turn];
  if (p.bot) botTurn(s, p);
  else humanTurn(s, p);
}

function subtitle(s, p) {
  const r = s.solo ? `${s.L.label}` : `Runde ${s.round}/${s.totalRounds} · ${s.L.label}`;
  return `${r} · ${s.solo ? '' : `${p.name}: `}Versuch ${p.tries + 1} von ${s.L.tries}`;
}

function humanTurn(s, p) {
  const L = s.L;
  const current = Array(L.len).fill(null);
  s.hints.forEach((pos) => { current[pos] = s.code[pos]; });
  const slots = h('div', { class: 'slots' });
  const submit = h('button', { class: 'btn primary block big', disabled: true, onclick: () => applyGuess(s, [...current]) }, 'Tipp abgeben');
  const canHint = p.tries < L.tries - 1 && s.hints.length < L.len - 1;
  const hintBtn = h('button', {
    class: 'toggle', type: 'button', disabled: !canHint,
    onclick: () => {
      const free = [...Array(L.len).keys()].filter((i) => !s.hints.includes(i));
      s.hints.push(pick(free));
      s.hintsUsed++;
      p.tries++;
      sfx.select();
      humanTurn(s, p);
    },
  }, '💡 Hinweis kaufen (−1 Versuch)');

  function draw() {
    slots.replaceChildren(...current.map((c, i) => peg(c, {
      role: 'button', tabindex: 0, 'aria-label': `Feld ${i + 1}`,
      onclick: () => { if (c != null && !s.hints.includes(i)) { current[i] = null; draw(); } },
    })));
    submit.disabled = current.some((c) => c == null);
  }
  draw();

  render(
    gameHeader(meta, subtitle(s, p)),
    h('div', { class: 'card' },
      h('h3', { class: 'center' }, s.solo ? 'Dein Tipp' : [h('span', { class: 'hl' }, p.name), ', dein Tipp']),
      h('p', { class: 'muted center' }, 'Tippe Farben an, um die Felder zu füllen. Tippe ein Feld an, um es zu leeren.'),
      slots,
      h('div', { class: 'palette' },
        COLORS.slice(0, L.colors).map((col, c) => h('button', {
          class: 'peg peg-btn', style: { background: col, '--pc': col }, 'aria-label': NAMES[c], title: NAMES[c],
          onclick: () => {
            const free = current.findIndex((x) => x == null);
            if (free >= 0) { current[free] = c; sfx.peg(); draw(); }
          },
        }, SYMBOLS[c]))),
      hintView(s),
      h('div', { class: 'actions', style: { justifyContent: 'center' } }, hintBtn),
      h('div', { class: 'actions' }, submit)),
    h('div', { class: 'card' },
      h('h3', {}, 'Bisherige Tipps'),
      legend(),
      boardView(s)));
}

async function botTurn(s, p) {
  render(
    gameHeader(meta, subtitle(s, p)),
    h('div', { class: 'card' },
      h('div', { class: 'thinking' }, `🤖 ${p.name} denkt nach`),
      hintView(s),
      legend(),
      boardView(s)));
  await sleep(1000);
  applyGuess(s, botGuess(s));
}

function applyGuess(s, guess) {
  const p = s.players[s.turn];
  p.tries++;
  const f = feedback(s.code, guess, s.L.colors);
  s.board.push({ player: s.turn, guess, ...f });
  if (f.black) sfx.peg();
  if (f.black === s.L.len) return roundOver(s, p);
  s.turn = (s.turn + 1) % s.players.length;
  nextTurn(s);
}

function soloScore(s, p) {
  const base = (s.L.tries - p.tries + 1) * 10 * s.L.mult;
  return Math.max(10, Math.round(base - s.hintsUsed * 15));
}

function roundOver(s, winner) {
  if (winner) winner.wins++;
  const codeView = h('div', { class: 'slots' }, s.code.map((c) => peg(c)));

  if (s.solo) {
    const p = s.players[0];
    const key = `ma-logic-best-${s.opts.level}`;
    const prev = Number(localStorage.getItem(key) || 0);
    const score = winner ? soloScore(s, p) : 0;
    const record = winner && score > prev;
    if (record) localStorage.setItem(key, String(score));
    return endScreen(meta, {
      title: winner ? (record ? 'Neuer Rekord! 🎉' : 'Code geknackt! 🎉') : 'Der Code bleibt geheim',
      text: winner ? `In ${p.tries} von ${s.L.tries} Versuchen · ${s.hintsUsed} Hinweis(e) · Stufe ${s.L.label}` : 'Alle Versuche sind aufgebraucht.',
      ranking: [{ player: p, place: 1 }],
      value: () => '',
      humanWon: !!winner,
      extra: h('div', {},
        h('p', { class: 'muted' }, 'Die Lösung:'), codeView,
        h('div', { class: 'stat-row' },
          h('div', { class: 'stat' }, h('b', {}, score), 'Punkte'),
          h('div', { class: 'stat' }, h('b', {}, Math.max(score, prev)), `Rekord (${s.L.label})`))),
      onReplay: () => play(s.setup, s.opts),
    });
  }

  if (s.round >= s.totalRounds) {
    return endScreen(meta, {
      ranking: rank(s.players, (p) => p.wins),
      value: (p) => `${p.wins} ${p.wins === 1 ? 'Runde' : 'Runden'}`,
      text: winner ? `Letzter Code geknackt von ${winner.name}.` : 'Den letzten Code hat niemand geknackt.',
      extra: h('div', {}, h('p', { class: 'muted' }, 'Letzte Lösung:'), codeView),
      onReplay: () => play(s.setup, s.opts),
    });
  }

  render(
    gameHeader(meta, `Runde ${s.round} von ${s.totalRounds} beendet`),
    h('div', { class: 'card center' },
      h('h2', { class: 'glow-title' }, winner ? `${winner.name} knackt den Code!` : 'Niemand hat den Code geknackt'),
      h('p', { class: 'muted' }, 'Die Lösung war:'),
      codeView,
      scoreboard(s.players, (p) => `${p.wins} 🏅`),
      h('button', { class: 'btn primary big', onclick: () => { s.round++; startRound(s); } }, 'Nächste Runde →')));
  if (winner && !winner.bot) { confetti(1800); sfx.win(); } else sfx.lose();
}
