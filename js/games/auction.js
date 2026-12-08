import { h, setupScreen, collectSecrets, gameHeader, scoreboard, endScreen, rank, shuffle, render, randInt } from '../common.js';

export const meta = {
  id: 'auction',
  icon: '💰',
  title: 'Teufels-Auktion',
  players: '2–6 Spieler',
  tagline: 'Biete geheim um Schätze – und weiche den Flüchen aus. Wer sein Geld klug einteilt, gewinnt.',
};

const START_COINS = 100;
const ROUNDS = 8;
const TREASURES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15];
const CURSES = [-4, -6, -8];

const RULES = [
  `Jeder startet mit ${START_COINS} Münzen. Es werden ${ROUNDS} Gegenstände versteigert.`,
  'Alle bieten gleichzeitig und geheim. Gebote werden danach aufgedeckt.',
  'Schatz (+): Das höchste Gebot gewinnt und zahlt. Bieten mehrere gleich viel, geht der Schatz an niemanden und keiner zahlt.',
  'Fluch (−): Alle zahlen ihr Gebot. Wer am wenigsten geboten hat, bekommt den Fluch (bei Gleichstand alle).',
  'Am Ende gewinnt, wer die meisten Punkte hat. Bei Gleichstand entscheiden die übrigen Münzen.',
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 6, onStart: play });
}

function makeDeck() {
  const treasures = shuffle(TREASURES).slice(0, ROUNDS - 2);
  const curses = shuffle(CURSES).slice(0, 2);
  return shuffle([...treasures, ...curses]);
}

function play(players) {
  const s = {
    setup: players,
    players: players.map((p) => ({ ...p, coins: START_COINS, points: 0, items: [] })),
    deck: makeDeck(),
    round: 1,
    last: null,
  };
  roundIntro(s);
}

const isCurse = (v) => v < 0;
const fmt = (v) => (v > 0 ? `+${v}` : `−${Math.abs(v)}`);

function itemCard(value) {
  return h('div', { class: 'item-card' + (isCurse(value) ? ' curse' : '') },
    h('div', { class: 'emoji' }, isCurse(value) ? '💀' : '💎'),
    h('div', { class: 'muted' }, isCurse(value) ? 'Fluch' : 'Schatz'),
    h('div', { class: 'value' + (isCurse(value) ? ' accent' : ' gold') }, `${fmt(value)} Punkte`));
}

function standings(s) {
  return scoreboard(s.players,
    (p) => `${p.points} Pkt`,
    (p) => h('span', {}, h('span', { class: 'coins' }, `${p.coins} 🪙`), p.items.length ? ` · Gegenstände: ${p.items.map(fmt).join(', ')}` : ''));
}

function roundIntro(s) {
  const value = s.deck[s.round - 1];
  render(
    gameHeader(meta, `Runde ${s.round} von ${ROUNDS}`),
    s.last ? lastRound(s) : null,
    h('div', { class: 'card' },
      h('h3', {}, 'Jetzt wird versteigert'),
      itemCard(value),
      h('p', { class: 'muted', style: { textAlign: 'center' } },
        isCurse(value) ? 'Alle zahlen ihr Gebot – das niedrigste Gebot bekommt den Fluch.' : 'Höchstes Gebot gewinnt – Gleichstand heißt: niemand bekommt ihn.'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary block', onclick: () => collect(s) }, 'Gebote abgeben'))),
    h('div', { class: 'card', style: { marginTop: '16px' } },
      h('h3', {}, 'Stand'),
      standings(s)));
}

function askBid(s, player, submit) {
  const value = s.deck[s.round - 1];
  const number = h('input', { type: 'number', min: 0, max: player.coins, value: 0, inputmode: 'numeric', 'aria-label': 'Gebot' });
  const range = h('input', { type: 'range', min: 0, max: player.coins, value: 0, 'aria-label': 'Gebot Schieberegler' });
  const error = h('p', { class: 'error' });
  range.addEventListener('input', () => { number.value = range.value; });
  number.addEventListener('input', () => { range.value = number.value; });

  const confirm = () => {
    const bid = Number(number.value);
    if (!Number.isInteger(bid) || bid < 0 || bid > player.coins) {
      error.textContent = `Bitte eine ganze Zahl zwischen 0 und ${player.coins} eingeben.`;
      return;
    }
    submit(bid);
  };

  return h('div', {},
    gameHeader(meta, `Runde ${s.round} von ${ROUNDS}`),
    h('div', { class: 'card' },
      h('h3', {}, `${player.name}, dein geheimes Gebot`),
      itemCard(value),
      h('p', {}, 'Du hast ', h('span', { class: 'coins' }, `${player.coins} 🪙`), ` und ${player.points} Punkte.`),
      h('div', { class: 'bid-input' }, range, number),
      error,
      h('button', { class: 'btn primary block', onclick: confirm }, 'Gebot verdeckt abgeben')));
}

function botBid(p, s) {
  const value = s.deck[s.round - 1];
  const roundsLeft = ROUNDS - s.round + 1;
  if (isCurse(value)) {
    // Ein wenig bieten, um dem Fluch auszuweichen
    return Math.min(p.coins, randInt(0, Math.round(p.coins * 0.12)));
  }
  const budget = p.coins / roundsLeft;
  const factor = value / 7; // durchschnittlicher Schatzwert ~7
  const bid = Math.round(budget * factor * (0.6 + Math.random() * 0.9));
  return Math.max(0, Math.min(p.coins, bid));
}

function collect(s) {
  collectSecrets(meta, s.players, {
    ask: (player, idx, submit) => askBid(s, player, submit),
    bot: (player) => botBid(player, s),
  }, (bids) => resolve(s, bids));
}

function resolve(s, bids) {
  const value = s.deck[s.round - 1];
  let receivers = [];
  let message;

  if (isCurse(value)) {
    s.players.forEach((p, i) => { p.coins -= bids[i]; });
    const min = Math.min(...bids);
    receivers = s.players.map((_, i) => i).filter((i) => bids[i] === min);
    receivers.forEach((i) => { s.players[i].points += value; s.players[i].items.push(value); });
    message = `💀 ${receivers.map((i) => s.players[i].name).join(' & ')} ${receivers.length > 1 ? 'bekommen' : 'bekommt'} den Fluch (${fmt(value)}). Alle haben ihr Gebot bezahlt.`;
  } else {
    const max = Math.max(...bids);
    const top = s.players.map((_, i) => i).filter((i) => bids[i] === max);
    if (max === 0) {
      message = 'Niemand hat geboten – der Schatz verfällt.';
    } else if (top.length > 1) {
      message = `Gleichstand bei ${max} Münzen – der Schatz geht an niemanden, keiner zahlt.`;
    } else {
      const w = s.players[top[0]];
      w.coins -= max;
      w.points += value;
      w.items.push(value);
      receivers = top;
      message = `💎 ${w.name} ersteigert den Schatz (${fmt(value)}) für ${max} Münzen.`;
    }
  }

  s.last = { round: s.round, value, bids: [...bids], receivers, message };
  reveal(s);
}

function lastRound(s) {
  const { round, value, bids, receivers, message } = s.last;
  return h('div', { class: 'card', style: { marginBottom: '16px' } },
    h('h3', {}, `Aufgedeckt – Runde ${round} (${isCurse(value) ? 'Fluch' : 'Schatz'} ${fmt(value)})`),
    h('div', { class: 'reveal-grid' },
      s.players.map((p, i) => h('div', { class: 'reveal' + (receivers.includes(i) ? (isCurse(value) ? ' clash' : ' win') : '') },
        h('div', { class: 'muted' }, p.name),
        h('div', { class: 'num' }, bids[i]),
        h('div', { class: 'muted' }, 'Münzen')))),
    h('div', { class: 'result-banner' }, message));
}

function reveal(s) {
  const isLast = s.round >= ROUNDS;
  render(
    gameHeader(meta, `Runde ${s.round} von ${ROUNDS}`),
    lastRound(s),
    h('div', { class: 'card' }, h('h3', {}, 'Stand'), standings(s)),
    h('div', { class: 'actions' },
      h('button', {
        class: 'btn primary block',
        onclick: () => {
          if (isLast) return finish(s);
          s.round++;
          roundIntro(s);
        },
      }, isLast ? 'Endergebnis anzeigen' : 'Nächster Gegenstand')));
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.points * 1000 + p.coins),
    value: (p) => `${p.points} Pkt`,
    sub: (p) => `${p.coins} Münzen übrig`,
    onReplay: () => play(s.setup),
  });
}
