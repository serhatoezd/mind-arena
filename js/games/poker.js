import { h, render, setupScreen, collectSecrets, gameHeader, scoreboard, endScreen, rank, shuffle, flipCard } from '../common.js';
import { countdown, flipAll, sfx, sleep } from '../fx.js';

export const meta = {
  id: 'mindpoker',
  icon: '♠︎',
  accent: '#ff4fd8',
  title: 'Mind Poker',
  players: '2–6 Spieler',
  tagline: 'Merk dir 12 Karten, bevor sie verschwinden. Dann kommen 3 offene Karten – wähle aus dem Gedächtnis verdeckt 2 dazu.',
  features: ['Merken', 'Geheime Wahl', 'Punkte sammeln'],
  isNew: true,
};

const SUITS = ['♠', '♥', '♦', '♣'];
const RANK_LABEL = { 11: 'B', 12: 'D', 13: 'K', 14: 'A' };
const HAND_NAMES = ['Höchste Karte', 'Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];
const RANK_NAME = { 11: 'Bube', 12: 'Dame', 13: 'König', 14: 'Ass' };
const rankName = (r) => RANK_NAME[r] || String(r);
// Wie viele Werte der Hand zur Hauptkombination gehören (Paar: 1, Zwei Paare: 2 …); der Rest sind Beikarten
const MAIN_GROUPS = { 1: 1, 2: 2, 3: 1, 6: 2, 7: 1 };

// Erklärt, warum der Sieger gewonnen hat, wenn ein anderer dieselbe Handart hatte
export function tieNote(winner, players) {
  const rivals = players.filter((p) => p !== winner && p.score[0] === winner.score[0]);
  if (!rivals.length) return '';
  const rival = rivals.reduce((b, p) => (compare(p.score, b.score) > 0 ? p : b));
  let i = 1;
  while (i < winner.score.length && winner.score[i] === rival.score[i]) i++;
  if (i >= winner.score.length) return '';
  const w = rankName(winner.score[i]);
  const o = rankName(rival.score[i]);
  const kind = winner.score[0];
  const main = MAIN_GROUPS[kind];
  if (kind === 4 || kind === 8) return ` Entscheidend: höhere Straße (${w} gegen ${o}).`;
  if (main && i <= main) return ` Entscheidend: höheres ${HAND_NAMES[kind]} (${w} gegen ${o}).`;
  return ` Entscheidend: höhere ${main ? 'Beikarte' : 'Karte'} ${w} (${rival.name}: ${o}).`;
}

const GRID_SIZE = 12;
// Mit welcher Wahrscheinlichkeit sich der Computer eine Karte merkt, je nach Merkzeit
const BOT_MEMORY = { 30: 0.45, 20: 0.35, 12: 0.25 };

const RULES = [
  `Jede Runde liegen ${GRID_SIZE} nummerierte Karten offen – nur für begrenzte Zeit. Merk dir, welche Karte wo liegt!`,
  'Dann werden sie verdeckt und 3 Gemeinschaftskarten offen hingelegt, die jeder sehen kann.',
  'Jeder wählt geheim 2 der verdeckten Karten aus dem Gedächtnis. Zwei Spieler dürfen dieselbe Karte wählen.',
  'Deine 2 Karten + die 3 Gemeinschaftskarten ergeben deine Hand (5 Karten).',
  'Beim Aufdecken bekommt die beste Hand 1 Punkt. Bei Gleichstand bekommt jeder der Besten 1 Punkt.',
  'Nach der letzten Runde gewinnt, wer die meisten Punkte hat.',
  `Reihenfolge: ${[...HAND_NAMES].reverse().join(' › ')}.`,
];

const OPTIONS = [
  { id: 'memo', label: 'Merkzeit', default: '20', choices: [
    { value: '30', label: '30 Sekunden – entspannt' },
    { value: '20', label: '20 Sekunden – normal' },
    { value: '12', label: '12 Sekunden – Profi' },
  ] },
  { id: 'rounds', label: 'Runden', default: '6', choices: [
    { value: '4', label: '4 Runden – kurz' },
    { value: '6', label: '6 Runden' },
    { value: '10', label: '10 Runden – lang' },
  ] },
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 6, onStart: play, options: OPTIONS });
}

// ---------- Poker-Logik ----------
function makeDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 2; r <= 14; r++) d.push({ r, s });
  return shuffle(d);
}

export function evaluate(cards) {
  const rs = cards.map((c) => c.r).sort((a, b) => b - a);
  const flush = cards.every((c) => c.s === cards[0].s);
  const uniq = [...new Set(rs)];
  let straight = 0;
  if (uniq.length === 5) {
    if (rs[0] - rs[4] === 4) straight = rs[0];
    else if (rs.join() === '14,5,4,3,2') straight = 5;
  }
  const counts = {};
  rs.forEach((r) => { counts[r] = (counts[r] || 0) + 1; });
  const groups = Object.entries(counts).map(([r, c]) => [c, Number(r)]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const kick = groups.map((g) => g[1]);
  if (straight && flush) return [8, straight];
  if (groups[0][0] === 4) return [7, ...kick];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...kick];
  if (flush) return [5, ...rs];
  if (straight) return [4, straight];
  if (groups[0][0] === 3) return [3, ...kick];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...kick];
  if (groups[0][0] === 2) return [1, ...kick];
  return [0, ...rs];
}

export function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Beste 2 Plätze aus `places`, passend zu den Gemeinschaftskarten
function bestChoice(places, grid, board) {
  let best = null;
  for (let a = 0; a < places.length; a++) {
    for (let b = a + 1; b < places.length; b++) {
      const pair = [places[a], places[b]];
      const score = evaluate([grid[pair[0]], grid[pair[1]], ...board]);
      if (!best || compare(score, best.score) > 0) best = { pair, score };
    }
  }
  return best;
}

// ---------- Darstellung ----------
function pcard(card, cls = '') {
  const red = card.s === '♥' || card.s === '♦';
  return h('div', { class: `pcard ${red ? 'red' : ''} ${cls}`, title: `${RANK_LABEL[card.r] || card.r}${card.s}` },
    h('span', { class: 'r' }, RANK_LABEL[card.r] || card.r),
    h('span', { class: 's' }, card.s));
}
const backCard = (cls = '') => h('div', { class: `pcard back ${cls}` }, h('span', { class: 'r' }, '?'));

// Raster der Merk-Karten; mit `onPick` sind die Plätze antippbar
function memoGrid(s, face, { picked, onPick } = {}) {
  return h('div', { class: 'memo-grid' }, s.grid.map((c, i) => h(onPick ? 'button' : 'div', {
    class: 'memo-cell' + (picked?.has(i) ? ' marked' : ''),
    ...(onPick ? { type: 'button', 'aria-label': `Platz ${i + 1}`, 'aria-pressed': String(picked.has(i)), onclick: () => onPick(i) } : {}),
  }, face(c, i), h('span', { class: 'nr' }, i + 1))));
}
// Mit deal: die Karten werden nacheinander ausgeteilt
const boardCards = (s, deal = false) => {
  const row = h('div', { class: 'card-row' }, s.board.map((c) => pcard(c)));
  if (deal) {
    [...row.children].forEach((card, i) => {
      card.classList.add('dealt');
      card.style.setProperty('--i', i);
      setTimeout(() => { if (card.isConnected) sfx.flip(); }, 150 + i * 450);
    });
  }
  return row;
};
const places = (pair) => `Platz ${pair[0] + 1} + ${pair[1] + 1}`;

// ---------- Spielablauf ----------
function play(players, opts) {
  const s = {
    setup: players,
    opts,
    memo: Number(opts.memo),
    rounds: Number(opts.rounds),
    round: 1,
    players: players.map((p) => ({ ...p, points: 0 })),
  };
  startRound(s);
}

function startRound(s) {
  const deck = makeDeck();
  s.grid = deck.splice(0, GRID_SIZE);
  s.board = deck.splice(0, 3);
  roundIntro(s);
}

const pointsLabel = (p) => `${p.points} Pkt.`;
const standings = (s) => scoreboard(s.players, pointsLabel);

function roundIntro(s) {
  render(
    gameHeader(meta, `Runde ${s.round} von ${s.rounds}`),
    h('div', { class: 'card center' },
      h('h3', {}, `Gleich erscheinen ${GRID_SIZE} Karten`),
      h('p', { class: 'muted' }, `Du hast ${s.memo} Sekunden, um sie dir samt Platznummer zu merken. Danach kommen 3 offene Karten, und du wählst 2 der gemerkten dazu. Alle schauen hin!`),
      h('button', { class: 'btn primary big', onclick: () => memorize(s) }, 'Bereit – zeig die Karten!')),
    h('div', { class: 'card' }, h('h3', {}, 'Punkte'), standings(s)));
}

async function memorize(s) {
  const bar = h('div', { style: { transition: `transform ${s.memo}s linear` } });
  const row = memoGrid(s, (c) => pcard(c));
  const label = h('div', { class: 'label' }, 'MERK DIR DIESE KARTEN');
  let skip;
  const skipped = new Promise((resolve) => { skip = resolve; });
  const skipBtn = h('button', { class: 'btn ghost', style: { marginTop: '12px' }, onclick: () => skip() }, 'Überspringen ⏭');
  render(
    gameHeader(meta, `Runde ${s.round} von ${s.rounds}`),
    h('div', { class: 'card' },
      h('div', { class: 'board-zone' }, label, h('div', { class: 'timer-bar' }, bar), skipBtn, row)));
  sfx.flip();
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }));
  await Promise.race([sleep(s.memo * 1000), skipped]);
  if (!row.isConnected) return; // Spiel wurde inzwischen verlassen
  sfx.curse();
  collect(s);
}

function askChoice(s, player, submit) {
  const picked = new Set();
  const confirm = h('button', { class: 'btn primary block big', disabled: true }, 'Wähle 2 Karten');
  const gridBox = h('div');

  function drawGrid() {
    gridBox.replaceChildren(memoGrid(s, () => backCard(), {
      picked,
      onPick: (i) => {
        if (picked.has(i)) picked.delete(i);
        else if (picked.size < 2) picked.add(i);
        sfx.select();
        drawGrid();
      },
    }));
    updateConfirm();
  }

  function updateConfirm() {
    confirm.disabled = picked.size !== 2;
    confirm.textContent = picked.size === 2 ? 'Verdeckt wählen' : `Wähle ${2 - picked.size} Karte${picked.size === 1 ? '' : 'n'}`;
  }
  confirm.addEventListener('click', () => submit([...picked].sort((a, b) => a - b)));
  drawGrid();

  return h('div', {},
    gameHeader(meta, `Runde ${s.round} von ${s.rounds}`),
    h('div', { class: 'card' },
      h('h3', { class: 'center' }, h('span', { class: 'hl' }, player.name), ', wähle geheim 2 verdeckte Karten'),
      h('div', { class: 'board-zone' }, h('div', { class: 'label' }, 'GEMEINSCHAFTSKARTEN'), boardCards(s, true)),
      gridBox,
      confirm));
}

function botChoice(s) {
  // Der Computer kennt nur die Plätze, die er sich gemerkt hat
  const all = [...s.grid.keys()];
  const known = all.filter(() => Math.random() < BOT_MEMORY[s.memo]);
  const { pair } = bestChoice(known.length >= 2 ? known : shuffle(all).slice(0, 2), s.grid, s.board);
  return [...pair].sort((a, b) => a - b);
}

function collect(s) {
  collectSecrets(meta, s.players, {
    ask: (player, idx, submit) => askChoice(s, player, submit),
    bot: () => botChoice(s),
  }, (choices) => resolve(s, choices));
}

function resolve(s, choices) {
  const optimal = bestChoice([...s.grid.keys()], s.grid, s.board);
  s.players.forEach((p, i) => {
    p.pair = choices[i];
    p.hand = p.pair.map((n) => s.grid[n]);
    p.score = evaluate([...p.hand, ...s.board]);
  });
  const top = s.players.reduce((b, p) => (compare(p.score, b) > 0 ? p.score : b), s.players[0].score);
  const winners = s.players.filter((p) => compare(p.score, top) === 0);
  winners.forEach((w) => { w.points += 1; });
  const handName = HAND_NAMES[top[0]];
  const msg = winners.length > 1
    ? `Gleichstand! ${winners.map((w) => w.name).join(' & ')} (${handName}) bekommen je 1 Punkt.`
    : `${winners[0].name} gewinnt mit ${handName} und bekommt 1 Punkt!${tieNote(winners[0], s.players)}`;
  showdown(s, winners, msg, optimal);
}

function showdown(s, winners, msg, optimal) {
  const { players } = s;
  const boardRow = boardCards(s);
  // Erst nach dem Aufdecken einblenden, damit nichts vorab verraten wird
  const allCards = h('details', { class: 'all-cards hidden' },
    h('summary', {}, `Alle ${GRID_SIZE} Karten ansehen`),
    memoGrid(s, (c) => pcard(c)));
  const rows = players.map((p) => h('div', { class: 'sd-row' },
    h('div', {}, h('div', { style: { fontWeight: 800 } }, p.name), h('div', { class: 'muted', style: { fontSize: '.85rem' } }, places(p.pair))),
    h('div', { class: 'cards' }, p.hand.map((c) => flipCard(pcard(c, 'sm'), '?'))),
    h('div', { class: 'hand-name' }, '…')));
  const banner = h('div', { class: 'result-banner' }, msg);
  const gameOver = s.round >= s.rounds;
  const next = h('button', {
    class: 'btn primary block big hidden',
    onclick: () => {
      if (gameOver) return finish(s);
      s.round++;
      startRound(s);
    },
  }, gameOver ? 'Endergebnis anzeigen' : 'Nächste Runde →');

  render(
    gameHeader(meta, `Runde ${s.round} von ${s.rounds} · Showdown`),
    h('div', { class: 'card' },
      h('div', { class: 'board-zone' }, h('div', { class: 'label' }, 'GEMEINSCHAFTSKARTEN'), boardRow),
      h('div', { class: 'showdown' }, rows),
      banner,
      allCards,
      h('div', { class: 'actions' }, next)),
    h('div', { class: 'card' }, h('h3', {}, 'Punkte'), standings(s)));

  (async () => {
    await countdown('Showdown');
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      await flipAll(rows[i], 200);
      const name = rows[i].querySelector('.hand-name');
      name.textContent = HAND_NAMES[p.score[0]];
      if (!p.bot && compare(optimal.score, p.score) > 0) {
        name.append(h('div', { class: 'muted', style: { fontSize: '.75rem', fontWeight: 600 } }, `beste Wahl: ${HAND_NAMES[optimal.score[0]]} (${places(optimal.pair)})`));
      }
    }
    winners.forEach((w) => rows[players.indexOf(w)].classList.add('win'));
    banner.classList.add('show');
    if (winners.some((w) => !w.bot)) sfx.jackpot();
    else sfx.coin();
    allCards.classList.remove('hidden');
    next.classList.remove('hidden');
  })();
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.points),
    value: pointsLabel,
    onReplay: () => play(s.setup, s.opts),
  });
}
