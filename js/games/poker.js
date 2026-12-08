import { h, render, setupScreen, collectSecrets, gameHeader, scoreboard, endScreen, rank, shuffle, pick, flipCard } from '../common.js';
import { countdown, flipAll, sfx, sleep } from '../fx.js';

export const meta = {
  id: 'poker',
  icon: '🧠',
  accent: '#ff4fd8',
  title: 'Gedächtnis-Poker',
  players: '2–6 Spieler',
  tagline: 'Merk dir die Gemeinschaftskarten, bevor sie verschwinden. Dann wähle geheim 2 von 3 Karten für deine beste Hand.',
  features: ['Merken', 'Geheime Wahl', 'Chips setzen'],
  isNew: true,
};

const SUITS = ['♠', '♥', '♦', '♣'];
const RANK_LABEL = { 11: 'B', 12: 'D', 13: 'K', 14: 'A' };
const HAND_NAMES = ['Höchste Karte', 'Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];
const START_CHIPS = 20;
const ANTE = 1;

const RULES = [
  'Jede Runde werden 3 Gemeinschaftskarten aufgedeckt – nur für ein paar Sekunden. Merk sie dir gut!',
  'Dann werden sie verdeckt. Jeder bekommt geheim 3 eigene Karten und wählt 2 davon aus.',
  'Deine 2 Karten + die 3 Gemeinschaftskarten ergeben deine Poker-Hand (5 Karten).',
  `Jeder zahlt ${ANTE} Chip Einsatz und setzt zusätzlich geheim 1–3 Chips – oder passt.`,
  'Beim Aufdecken gewinnt die beste Hand den ganzen Topf. Bei Gleichstand wird geteilt.',
  'Passen alle, bleibt der Topf für die nächste Runde liegen. Wer keine Chips mehr hat, scheidet aus.',
  `Reihenfolge: ${[...HAND_NAMES].reverse().join(' › ')}.`,
];

const OPTIONS = [
  { id: 'memo', label: 'Merkzeit', default: '5', choices: [
    { value: '8', label: '8 Sekunden – entspannt' },
    { value: '5', label: '5 Sekunden – normal' },
    { value: '3', label: '3 Sekunden – Profi' },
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

const PAIRS = [[0, 1], [0, 2], [1, 2]];
function bestChoice(own, board) {
  let best = null;
  for (const pair of PAIRS) {
    const score = evaluate([own[pair[0]], own[pair[1]], ...board]);
    if (!best || compare(score, best.score) > 0) best = { pair, score };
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

// ---------- Spielablauf ----------
function play(players, opts) {
  const s = {
    setup: players,
    opts,
    memo: Number(opts.memo),
    rounds: Number(opts.rounds),
    round: 1,
    carry: 0,
    players: players.map((p) => ({ ...p, chips: START_CHIPS, out: false })),
  };
  startRound(s);
}

const active = (s) => s.players.filter((p) => !p.out);

function startRound(s) {
  const deck = makeDeck();
  s.board = deck.splice(0, 3);
  s.players.forEach((p) => {
    p.cards = p.out ? null : deck.splice(0, 3);
    if (!p.out) p.chips -= ANTE;
  });
  s.pot = s.carry + active(s).length * ANTE;
  s.carry = 0;
  roundIntro(s);
}

function standings(s) {
  return scoreboard(s.players, (p) => (p.out ? 'raus' : `${p.chips} 🪙`), (p) => (p.out ? 'ausgeschieden' : null));
}

function roundIntro(s) {
  render(
    gameHeader(meta, `Runde ${s.round} von ${s.rounds}`),
    h('div', { class: 'card center' },
      h('h3', {}, '🧠 Gleich erscheinen die Gemeinschaftskarten'),
      h('p', { class: 'muted' }, `Du hast ${s.memo} Sekunden, um sie dir zu merken. Alle schauen hin!`),
      h('div', { class: 'card-row' }, backCard(), backCard(), backCard()),
      h('p', {}, 'Topf: ', h('span', { class: 'coins' }, `${s.pot} 🪙`), s.pot > active(s).length * ANTE ? ' (inkl. liegen gebliebener Chips)' : ''),
      h('button', { class: 'btn primary big', onclick: () => memorize(s) }, 'Bereit – zeig die Karten!')),
    h('div', { class: 'card' }, h('h3', {}, 'Chips'), standings(s)));
}

async function memorize(s) {
  const bar = h('div', { style: { transition: `transform ${s.memo}s linear` } });
  const row = h('div', { class: 'card-row' }, s.board.map((c) => pcard(c)));
  const label = h('div', { class: 'label' }, 'MERK DIR DIESE KARTEN');
  render(
    gameHeader(meta, `Runde ${s.round} von ${s.rounds}`),
    h('div', { class: 'card' },
      h('div', { class: 'board-zone' }, label, row, h('div', { class: 'timer-bar' }, bar))));
  sfx.flip();
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }));
  await sleep(s.memo * 1000);
  sfx.curse();
  row.replaceChildren(...s.board.map(() => backCard()));
  label.textContent = 'VERDECKT – HAST DU SIE DIR GEMERKT?';
  await sleep(900);
  collect(s);
}

function askChoice(s, player, submit) {
  const picked = new Set();
  const maxBet = Math.min(3, player.chips);
  let bet = maxBet >= 1 ? 1 : 0;
  const confirm = h('button', { class: 'btn primary block big', disabled: true }, 'Wähle 2 Karten');
  const ownRow = h('div', { class: 'card-row' });

  function drawOwn() {
    ownRow.replaceChildren(...player.cards.map((c, i) => {
      const el = pcard(c, 'pickable' + (picked.has(i) ? ' picked' : picked.size === 2 ? ' dim' : ''));
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.addEventListener('click', () => {
        if (picked.has(i)) picked.delete(i);
        else if (picked.size < 2) picked.add(i);
        sfx.select();
        drawOwn();
      });
      return el;
    }));
    updateConfirm();
  }

  const betBtns = [];
  const betRow = h('div', { class: 'bet-row' });
  function drawBets() {
    betRow.replaceChildren(
      h('button', { class: 'btn ghost bet-btn' + (bet === 0 ? ' selected' : ''), onclick: () => { bet = 0; drawBets(); updateConfirm(); } }, 'Passen'),
      ...[1, 2, 3].map((b) => h('button', {
        class: 'btn bet-btn' + (bet === b ? ' selected' : ''), disabled: b > maxBet,
        onclick: () => { bet = b; sfx.coin(); drawBets(); updateConfirm(); },
      }, `+${b} 🪙`)));
  }
  function updateConfirm() {
    const ready = picked.size === 2 || bet === 0;
    confirm.disabled = !ready;
    confirm.textContent = bet === 0 ? 'Passen (Einsatz verloren)' : picked.size === 2 ? `Verdeckt wählen & ${bet} 🪙 setzen` : `Wähle ${2 - picked.size} Karte${picked.size === 1 ? '' : 'n'}`;
  }
  confirm.addEventListener('click', () => submit({ pair: bet === 0 ? null : [...picked].sort(), bet, fold: bet === 0 }));
  betBtns.push(betRow);
  drawOwn();
  drawBets();

  return h('div', {},
    gameHeader(meta, `Runde ${s.round} von ${s.rounds}`),
    h('div', { class: 'card' },
      h('h3', { class: 'center' }, h('span', { class: 'hl' }, player.name), ', wähle geheim 2 deiner 3 Karten'),
      h('div', { class: 'board-zone' },
        h('div', { class: 'label' }, 'GEMEINSCHAFTSKARTEN (verdeckt)'),
        h('div', { class: 'card-row' }, s.board.map(() => backCard('sm')))),
      h('p', { class: 'muted center', style: { marginTop: '14px' } }, 'Deine Karten – tippe 2 an:'),
      ownRow,
      h('p', { class: 'muted center' }, 'Du hast ', h('span', { class: 'coins' }, `${player.chips} 🪙`), ` · Topf ${s.pot} 🪙 · Wie viel setzt du?`),
      betRow,
      confirm));
}

function botChoice(p, s) {
  // Der Computer merkt sich manchmal eine Karte falsch
  const remembered = s.board.map((c) => (Math.random() < 0.18 ? { r: 2 + Math.floor(Math.random() * 13), s: pick(SUITS) } : c));
  const best = bestChoice(p.cards, remembered);
  const cat = best.score[0];
  const maxBet = Math.min(3, p.chips);
  let bet;
  if (cat >= 3) bet = 3;
  else if (cat === 2) bet = 2;
  else if (cat === 1) bet = best.score[1] >= 10 ? 2 : 1;
  else bet = Math.random() < 0.45 ? 0 : 1;
  if (Math.random() < 0.1) bet = 3; // Bluff
  bet = Math.min(bet, maxBet);
  return { pair: bet === 0 ? null : best.pair, bet, fold: bet === 0 };
}

function collect(s) {
  const players = active(s);
  collectSecrets(meta, players, {
    ask: (player, idx, submit) => askChoice(s, player, submit),
    bot: (player) => botChoice(player, s),
  }, (choices) => resolve(s, players, choices));
}

function resolve(s, players, choices) {
  players.forEach((p, i) => {
    p.choice = choices[i];
    p.chips -= choices[i].bet;
    s.pot += choices[i].bet;
    if (!choices[i].fold) {
      p.hand = [p.cards[choices[i].pair[0]], p.cards[choices[i].pair[1]]];
      p.score = evaluate([...p.hand, ...s.board]);
      p.optimal = bestChoice(p.cards, s.board).score;
    }
  });
  const contenders = players.filter((p) => !p.choice.fold);
  let winners = [];
  if (contenders.length) {
    const top = contenders.reduce((b, p) => (compare(p.score, b) > 0 ? p.score : b), contenders[0].score);
    winners = contenders.filter((p) => compare(p.score, top) === 0);
  }
  const potWon = s.pot;
  let msg;
  if (!winners.length) {
    s.carry = s.pot;
    msg = `Alle haben gepasst – ${s.pot} 🪙 bleiben für die nächste Runde liegen.`;
  } else {
    const share = Math.floor(s.pot / winners.length);
    winners.forEach((w) => { w.chips += share; });
    s.carry = s.pot - share * winners.length;
    const handName = HAND_NAMES[winners[0].score[0]];
    msg = winners.length > 1
      ? `Geteilter Topf! ${winners.map((w) => w.name).join(' & ')} (${handName}) bekommen je ${share} 🪙.`
      : `${winners[0].name} gewinnt mit ${handName} ${potWon} 🪙!`;
  }
  s.players.forEach((p) => { if (!p.out && p.chips <= 0) p.out = true; });
  showdown(s, players, winners, msg);
}

function showdown(s, players, winners, msg) {
  const boardRow = h('div', { class: 'card-row' }, s.board.map((c) => h('div', { class: 'flip', style: { width: '74px', height: '104px' } },
    h('div', { class: 'flip-inner' },
      h('div', { class: 'flip-front', style: { background: 'none', border: 'none' } }, backCard()),
      h('div', { class: 'flip-back', style: { background: 'none', border: 'none' } }, pcard(c))))));
  const rows = players.map((p) => h('div', { class: 'sd-row' },
    h('div', {}, h('div', { style: { fontWeight: 800 } }, p.name), h('div', { class: 'muted', style: { fontSize: '.85rem' } }, p.choice.fold ? 'gepasst' : `setzt ${p.choice.bet} 🪙`)),
    h('div', { class: 'cards' }, p.choice.fold
      ? [backCard('sm dim'), backCard('sm dim')]
      : p.hand.map((c) => flipCard(pcard(c, 'sm'), '?'))),
    h('div', { class: 'hand-name' }, p.choice.fold ? '—' : '…')));
  const banner = h('div', { class: 'result-banner' }, msg);
  const gameOver = s.round >= s.rounds || active(s).length <= 1;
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
      h('div', { class: 'actions' }, next)),
    h('div', { class: 'card' }, h('h3', {}, 'Chips'), standings(s)));

  (async () => {
    await countdown('Showdown');
    await flipAll(boardRow, 300);
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.choice.fold) continue;
      await flipAll(rows[i], 200);
      const name = rows[i].querySelector('.hand-name');
      name.textContent = HAND_NAMES[p.score[0]];
      if (!p.bot && compare(p.optimal, p.score) > 0) {
        name.append(h('div', { class: 'muted', style: { fontSize: '.75rem', fontWeight: 600 } }, `beste Wahl: ${HAND_NAMES[p.optimal[0]]}`));
      }
    }
    winners.forEach((w) => rows[players.indexOf(w)].classList.add('win'));
    banner.classList.add('show');
    if (!winners.length) sfx.lose();
    else if (winners.some((w) => !w.bot)) sfx.jackpot();
    else sfx.coin();
    next.classList.remove('hidden');
  })();
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.chips),
    value: (p) => `${p.chips} 🪙`,
    sub: (p) => (p.out ? 'ausgeschieden' : null),
    onReplay: () => play(s.setup, s.opts),
  });
}
