import { h, render, setupScreen, collectSecrets, gameHeader, scoreboard, endScreen, rank, pick, randInt, flipCard } from '../common.js';
import { countdown, flipAll, sfx } from '../fx.js';

export const meta = {
  id: 'bluff',
  icon: '🃏',
  accent: '#2ef2d6',
  title: 'Zahlen-Bluff',
  players: '2–6 Spieler',
  tagline: 'Die höchste einzigartige Zahl holt sich den Topf. Aber Vorsicht vor dem Underdog …',
  features: ['Jackpot', 'Underdog', 'Doppel-Joker'],
};

const CARDS = [1, 2, 3, 4, 5, 6, 7, 8];

const RULES = [
  'Jeder hat die Karten 1 bis 8. Es gibt 8 Runden, jede Karte kann nur einmal gelegt werden.',
  'Jede Runde kommen 1–4 Bonuspunkte in den Topf. Dann legen alle geheim eine Karte.',
  'Die höchste Zahl, die nur ein einziger Spieler gelegt hat, gewinnt: Kartenwert + kompletter Topf.',
  'Gleiche Zahlen heben sich auf. Gewinnt niemand, bleibt der Topf liegen und wächst zum 🔥 Jackpot.',
  '🐭 Underdog: Gewinnt eine 8 und genau ein Spieler hat die 1 gelegt, schnappt sich die 1 den ganzen Gewinn.',
  '⚡ Doppel-Joker: Einmal pro Spiel verdoppelst du deinen Gewinn einer Runde. Er ist auch weg, wenn du verlierst.',
  'Nach 8 Runden gewinnt, wer die meisten Punkte hat.',
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 6, onStart: play });
}

function play(players) {
  const s = {
    setup: players,
    round: 1,
    pot: 0,
    bonus: 0,
    lastMsg: null,
    players: players.map((p) => ({ ...p, hand: [...CARDS], score: 0, joker: true })),
  };
  startRound(s);
}

function startRound(s) {
  s.bonus = randInt(1, 4);
  s.pot += s.bonus;
  roundIntro(s);
}

function miniHand(p) {
  return h('span', { class: 'mini-hand' },
    CARDS.map((c) => h('span', { class: 'mini-card' + (p.hand.includes(c) ? '' : ' used') }, c)));
}

function potView(s) {
  const jackpot = s.pot > s.bonus;
  return h('div', { class: 'pot' + (jackpot ? ' jackpot' : '') },
    h('div', { class: 'pot-label' }, jackpot ? '🔥 JACKPOT' : 'TOPF'),
    h('div', { class: 'pot-value' }, s.pot),
    h('div', { class: 'muted' }, jackpot ? `+${s.bonus} neu – der Topf wächst!` : `Bonuspunkte für den Rundensieger`));
}

function roundIntro(s) {
  render(
    gameHeader(meta, `Runde ${s.round} von ${CARDS.length}`),
    h('div', { class: 'card' },
      potView(s),
      s.lastMsg ? h('p', { class: 'muted center' }, 'Letzte Runde: ', s.lastMsg) : null,
      scoreboard(s.players, (p) => `${p.score} Pkt`,
        (p) => h('span', {}, miniHand(p), ' ', p.joker ? h('span', { class: 'chip' }, '⚡ Joker') : null)),
      h('button', { class: 'btn primary block big', onclick: () => collect(s) }, `Runde ${s.round}: Karten wählen`)));
}

function askCard(s, player, submit) {
  let chosen = null;
  let joker = false;
  const confirm = h('button', { class: 'btn primary block big', disabled: true, onclick: () => submit({ card: chosen, joker }) }, 'Karte verdeckt legen');
  const hand = h('div', { class: 'hand' },
    player.hand.map((c) => h('button', {
      class: 'num-card',
      onclick: (e) => {
        chosen = c;
        sfx.select();
        hand.querySelectorAll('.num-card').forEach((b) => b.classList.remove('selected'));
        e.currentTarget.classList.add('selected');
        confirm.disabled = false;
        confirm.textContent = `Karte ${c} verdeckt legen${joker ? ' ⚡' : ''}`;
      },
    }, c)));
  const jokerBtn = player.joker ? h('button', {
    class: 'toggle', 'aria-pressed': 'false', type: 'button',
    onclick: (e) => {
      joker = !joker;
      e.currentTarget.setAttribute('aria-pressed', String(joker));
      e.currentTarget.textContent = joker ? '⚡ Doppel-Joker aktiv (x2)' : '⚡ Doppel-Joker einsetzen';
      sfx.select();
      if (chosen != null) confirm.textContent = `Karte ${chosen} verdeckt legen${joker ? ' ⚡' : ''}`;
    },
  }, '⚡ Doppel-Joker einsetzen') : h('p', { class: 'muted center' }, 'Dein Doppel-Joker ist verbraucht.');

  return h('div', {},
    gameHeader(meta, `Runde ${s.round} von ${CARDS.length}`),
    h('div', { class: 'card' },
      h('h3', { class: 'center' }, h('span', { class: 'hl' }, player.name), ', wähle geheim eine Karte'),
      h('p', { class: 'muted center' }, `Im Topf: ${s.pot} · Deine Punkte: ${player.score}`),
      hand,
      h('div', { class: 'center', style: { marginBottom: '14px' } }, jokerBtn),
      confirm));
}

function botPick(p, s) {
  const hand = [...p.hand].sort((a, b) => a - b);
  const high = hand[hand.length - 1];
  let card;
  const r = Math.random();
  if (s.pot >= 6 && r < 0.55) card = high;
  else if (hand.includes(1) && hand.includes(8) === false && r < 0.15) card = 1;
  else if (r < 0.3) card = high;
  else if (r < 0.5 && hand.length > 2) card = hand[0];
  else if (r < 0.7 && hand.length > 1) card = hand[hand.length - 2];
  else card = pick(hand);
  const lastRound = s.round === CARDS.length;
  const joker = p.joker && (lastRound || (card >= 6 && (s.pot >= 6 || Math.random() < 0.2)));
  return { card, joker };
}

function collect(s) {
  collectSecrets(meta, s.players, {
    ask: (player, idx, submit) => askCard(s, player, submit),
    bot: (player) => botPick(player, s),
  }, (choices) => resolve(s, choices));
}

function resolve(s, choices) {
  const values = choices.map((c) => c.card);
  const counts = {};
  values.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  const uniques = values.filter((v) => counts[v] === 1);
  const best = uniques.length ? Math.max(...uniques) : null;
  let winnerIdx = best == null ? -1 : values.indexOf(best);
  let underdog = false;
  if (best === 8 && counts[1] === 1) {
    winnerIdx = values.indexOf(1);
    underdog = true;
  }
  const potWon = s.pot;
  let gain = 0;
  let doubled = false;
  if (winnerIdx >= 0) {
    gain = best + s.pot;
    doubled = choices[winnerIdx].joker;
    if (doubled) gain *= 2;
    s.players[winnerIdx].score += gain;
    s.pot = 0;
  }
  s.players.forEach((p, i) => {
    p.hand = p.hand.filter((c) => c !== values[i]);
    if (choices[i].joker) p.joker = false;
  });

  let msg;
  if (winnerIdx < 0) msg = `Keine einzigartige Zahl – der Topf (${potWon}) bleibt liegen!`;
  else if (underdog) msg = `🐭 UNDERDOG! ${s.players[winnerIdx].name} schnappt mit der 1 der 8 den Sieg weg: +${gain} Punkte${doubled ? ' (verdoppelt!)' : ''}.`;
  else msg = `${s.players[winnerIdx].name} gewinnt mit der ${best}: ${best} + Topf ${potWon}${doubled ? ' × 2 ⚡' : ''} = +${gain} Punkte.`;
  s.lastMsg = msg;
  reveal(s, choices, { counts, winnerIdx, msg, potWon, underdog });
}

function reveal(s, choices, { counts, winnerIdx, msg, potWon, underdog }) {
  const isLast = s.round >= CARDS.length;
  const slots = s.players.map((p, i) => h('div', { class: 'reveal-slot' },
    h('div', { class: 'reveal-name' }, p.name),
    flipCard([
      h('div', { class: 'num' }, choices[i].card),
      choices[i].joker ? h('span', { class: 'chip' }, '⚡ x2') : h('span', { class: 'small' }, ' '),
    ])));
  const grid = h('div', { class: 'reveal-grid' }, slots);
  const banner = h('div', { class: 'result-banner' }, msg);
  const next = h('button', {
    class: 'btn primary block big hidden',
    onclick: () => {
      if (isLast) return finish(s);
      s.round++;
      startRound(s);
    },
  }, isLast ? 'Endergebnis anzeigen' : 'Nächste Runde →');

  render(
    gameHeader(meta, `Runde ${s.round} von ${CARDS.length} · Topf ${potWon}`),
    h('div', { class: 'card' }, h('h3', { class: 'center' }, 'Aufdecken!'), grid, banner, h('div', { class: 'actions' }, next)));

  (async () => {
    await countdown('Karten werden aufgedeckt');
    await flipAll(grid);
    slots.forEach((slot, i) => {
      if (i === winnerIdx) slot.classList.add('win');
      else if (counts[choices[i].card] > 1) slot.classList.add('clash');
    });
    banner.classList.add('show');
    if (winnerIdx < 0) sfx.lose();
    else if (underdog || potWon >= 6) sfx.jackpot();
    else sfx.coin();
    next.classList.remove('hidden');
  })();
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.score),
    value: (p) => `${p.score} Pkt`,
    onReplay: () => play(s.setup),
  });
}
