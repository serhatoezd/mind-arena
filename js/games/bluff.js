import { h, render, setupScreen, collectSecrets, gameHeader, scoreboard, endScreen, rank, pick } from '../common.js';

export const meta = {
  id: 'bluff',
  icon: '🃏',
  title: 'Zahlen-Bluff',
  players: '2–6 Spieler',
  tagline: 'Die höchste Zahl gewinnt – aber nur, wenn niemand sonst dieselbe Zahl gelegt hat.',
};

const CARDS = [1, 2, 3, 4, 5, 6, 7, 8];

const RULES = [
  `Jeder bekommt die Karten ${CARDS[0]} bis ${CARDS[CARDS.length - 1]}. Es gibt ${CARDS.length} Runden.`,
  'In jeder Runde legt jeder geheim eine Karte. Jede Karte kann nur einmal benutzt werden.',
  'Die höchste Zahl, die nur ein einziger Spieler gelegt hat, gewinnt die Runde.',
  'Der Gewinner bekommt so viele Punkte, wie auf seiner Karte steht.',
  'Legen mehrere die gleiche Zahl, fallen sie alle raus. Hat niemand eine einzigartige Zahl, bekommt keiner Punkte.',
  'Nach der letzten Runde gewinnt, wer die meisten Punkte hat.',
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 6, onStart: play });
}

function play(players) {
  const state = {
    round: 1,
    players: players.map((p) => ({ ...p, hand: [...CARDS], score: 0 })),
    last: null,
    setup: players,
  };
  roundIntro(state);
}

function handView(p) {
  return h('span', { class: 'hand', style: { justifyContent: 'flex-start', margin: '6px 0 0', gap: '4px' } },
    CARDS.map((c) => h('span', { class: 'num-card small' + (p.hand.includes(c) ? '' : ' used') }, c)));
}

function roundIntro(s) {
  render(
    gameHeader(meta, `Runde ${s.round} von ${CARDS.length}`),
    s.last ? lastRound(s) : null,
    h('div', { class: 'card' },
      h('h3', {}, 'Punktestand'),
      h('p', { class: 'muted' }, 'Ausgegraute Karten wurden schon gespielt.'),
      scoreboard(s.players, (p) => `${p.score} Pkt`, handView),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary block', onclick: () => collect(s) },
          `Runde ${s.round}: Karten wählen`))));
}

function askCard(s, player, submit) {
  let chosen = null;
  const confirm = h('button', { class: 'btn primary block', disabled: true, onclick: () => submit(chosen) }, 'Karte verdeckt legen');
  const hand = h('div', { class: 'hand' },
    player.hand.map((c) => h('button', {
      class: 'num-card',
      onclick: (e) => {
        chosen = c;
        hand.querySelectorAll('.num-card').forEach((b) => b.classList.remove('selected'));
        e.currentTarget.classList.add('selected');
        confirm.disabled = false;
        confirm.textContent = `Karte ${c} verdeckt legen`;
      },
    }, c)));
  return h('div', {},
    gameHeader(meta, `Runde ${s.round} von ${CARDS.length}`),
    h('div', { class: 'card' },
      h('h3', {}, `${player.name}, wähle geheim eine Karte`),
      h('p', { class: 'muted' }, `Du hast ${player.score} Punkte.`),
      hand,
      confirm));
}

function botPick(p, s) {
  const hand = [...p.hand].sort((a, b) => a - b);
  const r = Math.random();
  // Einfache Strategie: manchmal die höchste Karte, manchmal eine kleine "Wegwerfkarte", sonst zufällig
  if (r < 0.3) return hand[hand.length - 1];
  if (r < 0.5 && hand.length > 2) return hand[0];
  if (r < 0.7 && hand.length > 1) return hand[hand.length - 2];
  return pick(hand);
}

function collect(s) {
  collectSecrets(meta, s.players, {
    ask: (player, idx, submit) => askCard(s, player, submit),
    bot: (player) => botPick(player, s),
  }, (values) => resolve(s, values));
}

function resolve(s, values) {
  const counts = {};
  values.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  const uniques = values.filter((v) => counts[v] === 1);
  const best = uniques.length ? Math.max(...uniques) : null;
  const winnerIdx = best == null ? -1 : values.indexOf(best);

  s.players.forEach((p, i) => { p.hand = p.hand.filter((c) => c !== values[i]); });
  if (winnerIdx >= 0) s.players[winnerIdx].score += best;

  s.last = { round: s.round, values: [...values], counts, winnerIdx, best };
  reveal(s);
}

function lastRound(s) {
  const { values, counts, winnerIdx, best, round } = s.last;
  return h('div', { class: 'card', style: { marginBottom: '16px' } },
    h('h3', {}, `Aufgedeckt – Runde ${round}`),
    h('div', { class: 'reveal-grid' },
      s.players.map((p, i) => h('div', {
        class: 'reveal' + (i === winnerIdx ? ' win' : counts[values[i]] > 1 ? ' clash' : ''),
      },
      h('div', { class: 'muted' }, p.name),
      h('div', { class: 'num' }, values[i])))),
    h('div', { class: 'result-banner' },
      winnerIdx >= 0
        ? h('span', {}, '🏅 ', h('strong', {}, s.players[winnerIdx].name), ` gewinnt mit der ${best} und bekommt `, h('span', { class: 'gold' }, `${best} Punkte`), '.')
        : 'Keine einzigartige Zahl – niemand bekommt Punkte.'));
}

function reveal(s) {
  const isLast = s.round >= CARDS.length;
  render(
    gameHeader(meta, `Runde ${s.round} von ${CARDS.length}`),
    lastRound(s),
    h('div', { class: 'actions' },
      h('button', {
        class: 'btn primary block',
        onclick: () => {
          if (isLast) return finish(s);
          s.round++;
          roundIntro(s);
        },
      }, isLast ? 'Endergebnis anzeigen' : 'Weiter zur nächsten Runde')));
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.score),
    value: (p) => `${p.score} Pkt`,
    onReplay: () => play(s.setup),
  });
}
