import { h, setupScreen, collectSecrets, gameHeader, scoreboard, endScreen, rank, shuffle, render, randInt, flipCard } from '../common.js';
import { countdown, flipAll, sfx } from '../fx.js';

export const meta = {
  id: 'auction',
  icon: '💎',
  accent: '#8b5cff',
  title: 'Neon-Auktion',
  players: '2–6 Spieler',
  tagline: 'Biete geheim um Schätze, Schilde und den Dieb – und weiche den Flüchen aus. Wer sein Geld klug einteilt, gewinnt.',
  features: ['Dieb', 'Schild', 'Vorschau'],
};

const START_COINS = 100;
const ROUNDS = 9;
const COINS_PER_POINT = 25;

const TYPES = {
  treasure: { emoji: '💎', kind: 'SCHATZ', accent: '#2ef2d6', desc: 'Höchstes Gebot gewinnt. Gleichstand: niemand bekommt ihn.' },
  curse: { emoji: '💀', kind: 'FLUCH', accent: '#ff5470', desc: 'Alle zahlen ihr Gebot. Das niedrigste Gebot bekommt den Fluch.' },
  shield: { emoji: '🛡️', kind: 'SCHILD', accent: '#ffe14d', desc: 'Wehrt den nächsten Fluch ab, der dich treffen würde.' },
  thief: { emoji: '🦹', kind: 'DIEB', accent: '#ff4fd8', desc: 'Klaut den wertvollsten Schatz eines Mitspielers.' },
};

const RULES = [
  `Jeder startet mit ${START_COINS} Münzen. ${ROUNDS} Gegenstände werden versteigert – den nächsten siehst du schon vorher.`,
  'Alle bieten gleichzeitig und geheim. Dann werden die Gebote aufgedeckt.',
  '💎 Schatz, 🛡️ Schild, 🦹 Dieb: Das höchste Gebot gewinnt und zahlt. Bieten mehrere gleich hoch, bekommt niemand etwas und keiner zahlt.',
  '💀 Fluch: Alle zahlen ihr Gebot. Wer am wenigsten geboten hat, bekommt den Fluch (bei Gleichstand alle).',
  '🛡️ Schild: Blockt automatisch den nächsten Fluch, der dich treffen würde.',
  '🦹 Dieb: Du klaust den wertvollsten Schatz, den ein Mitspieler besitzt.',
  `Am Ende zählen deine Punkte plus 1 Bonuspunkt pro ${COINS_PER_POINT} übrige Münzen.`,
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 6, onStart: play });
}

function makeDeck() {
  const treasures = shuffle([3, 4, 5, 6, 7, 8, 9, 10, 12, 15]).slice(0, 5).map((v) => ({ type: 'treasure', value: v }));
  const curses = shuffle([-4, -6, -8]).slice(0, 2).map((v) => ({ type: 'curse', value: v }));
  const deck = shuffle([...treasures, ...curses, { type: 'shield', value: 0 }]);
  // Der Dieb kommt frühestens in Runde 4, damit es etwas zu klauen gibt
  deck.splice(randInt(3, deck.length), 0, { type: 'thief', value: 0 });
  return deck;
}

function play(players) {
  const s = {
    setup: players,
    players: players.map((p) => ({ ...p, coins: START_COINS, points: 0, items: [], shields: 0 })),
    deck: makeDeck(),
    round: 1,
    lastMsg: null,
  };
  roundIntro(s);
}

const fmt = (v) => (v > 0 ? `+${v}` : `−${Math.abs(v)}`);
const current = (s) => s.deck[s.round - 1];
const bonus = (p) => Math.floor(p.coins / COINS_PER_POINT);

function itemTitle(item) {
  if (item.type === 'treasure' || item.type === 'curse') return `${fmt(item.value)} Punkte`;
  return TYPES[item.type].kind === 'SCHILD' ? 'Schutzschild' : 'Meisterdieb';
}

function itemCard(item) {
  const t = TYPES[item.type];
  return h('div', { class: 'item-card', style: { '--accent': t.accent } },
    h('div', { class: 'emoji' }, t.emoji),
    h('div', { class: 'kind' }, t.kind),
    h('div', { class: 'value' }, itemTitle(item)),
    h('div', { class: 'desc' }, t.desc));
}

function previewView(s) {
  const nxt = s.deck[s.round];
  if (!nxt) return h('div', { class: 'preview' }, '🏁 Letzter Gegenstand!');
  return h('div', { class: 'preview' }, 'Als Nächstes: ', h('span', { class: 'chip', style: { color: TYPES[nxt.type].accent, borderColor: TYPES[nxt.type].accent } },
    `${TYPES[nxt.type].emoji} ${TYPES[nxt.type].kind} ${nxt.type === 'treasure' || nxt.type === 'curse' ? fmt(nxt.value) : ''}`));
}

function standings(s) {
  return scoreboard(s.players,
    (p) => `${p.points} Pkt`,
    (p) => h('span', {},
      h('span', { class: 'coins' }, `${p.coins} 🪙`),
      p.shields ? ` · ${'🛡️'.repeat(p.shields)}` : '',
      p.items.length ? ` · ${p.items.map(fmt).join(' ')}` : ''));
}

function roundIntro(s) {
  render(
    gameHeader(meta, `Runde ${s.round} von ${ROUNDS}`),
    h('div', { class: 'card' },
      itemCard(current(s)),
      previewView(s),
      s.lastMsg ? h('p', { class: 'muted center' }, 'Letzte Runde: ', s.lastMsg) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary block big', onclick: () => collect(s) }, 'Gebote abgeben'))),
    h('div', { class: 'card' }, h('h3', {}, 'Stand'), standings(s)));
}

function askBid(s, player, submit) {
  const number = h('input', { type: 'number', min: 0, max: player.coins, value: 0, inputmode: 'numeric', 'aria-label': 'Gebot' });
  const range = h('input', { type: 'range', min: 0, max: player.coins, value: 0, 'aria-label': 'Gebot Schieberegler' });
  const error = h('p', { class: 'error' });
  range.addEventListener('input', () => { number.value = range.value; });
  number.addEventListener('input', () => { range.value = number.value; });
  const quick = h('div', { class: 'bet-row' },
    [0, 5, 10, 20, 35].filter((v) => v <= player.coins).map((v) => h('button', {
      class: 'btn ghost bet-btn', type: 'button',
      onclick: () => { number.value = v; range.value = v; sfx.coin(); },
    }, v)));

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
      h('h3', { class: 'center' }, h('span', { class: 'hl' }, player.name), ', dein geheimes Gebot'),
      itemCard(current(s)),
      previewView(s),
      h('p', { class: 'center' }, 'Du hast ', h('span', { class: 'coins' }, `${player.coins} 🪙`), ` · ${player.points} Punkte`, player.shields ? ' · 🛡️ Schild aktiv' : ''),
      quick,
      h('div', { class: 'bid-input' }, range, number),
      error,
      h('button', { class: 'btn primary block big', onclick: confirm }, 'Gebot verdeckt abgeben')));
}

function botBid(p, s) {
  const item = current(s);
  const roundsLeft = ROUNDS - s.round + 1;
  const budget = p.coins / roundsLeft;
  const noise = () => 0.6 + Math.random() * 0.9;
  let bid;
  if (item.type === 'curse') {
    bid = p.shields ? randInt(0, 2) : randInt(0, Math.round(p.coins * 0.14));
  } else if (item.type === 'shield') {
    const cursesLeft = s.deck.slice(s.round).filter((i) => i.type === 'curse').length;
    bid = cursesLeft ? budget * 0.7 * noise() : randInt(0, 3);
  } else if (item.type === 'thief') {
    const loot = Math.max(0, ...s.players.filter((o) => o !== p).flatMap((o) => o.items.filter((v) => v > 0)));
    bid = budget * (loot / 7) * noise();
  } else {
    bid = budget * (item.value / 7) * noise();
  }
  return Math.max(0, Math.min(p.coins, Math.round(bid)));
}

function collect(s) {
  collectSecrets(meta, s.players, {
    ask: (player, idx, submit) => askBid(s, player, submit),
    bot: (player) => botBid(player, s),
  }, (bids) => resolve(s, bids));
}

function resolve(s, bids) {
  const item = current(s);
  const ids = s.players.map((_, i) => i);
  let good = [];
  let bad = [];
  let msg;

  if (item.type === 'curse') {
    s.players.forEach((p, i) => { p.coins -= bids[i]; });
    const min = Math.min(...bids);
    const hit = ids.filter((i) => bids[i] === min);
    const blocked = [];
    hit.forEach((i) => {
      const p = s.players[i];
      if (p.shields) { p.shields--; blocked.push(p.name); }
      else { p.points += item.value; p.items.push(item.value); bad.push(i); }
    });
    const parts = [];
    if (bad.length) parts.push(`💀 ${bad.map((i) => s.players[i].name).join(' & ')} ${bad.length > 1 ? 'kassieren' : 'kassiert'} den Fluch (${fmt(item.value)}).`);
    if (blocked.length) parts.push(`🛡️ ${blocked.join(' & ')} ${blocked.length > 1 ? 'blocken' : 'blockt'} ihn mit dem Schild!`);
    msg = `${parts.join(' ')} Alle haben bezahlt.`;
  } else {
    const max = Math.max(...bids);
    const top = ids.filter((i) => bids[i] === max);
    if (max === 0) msg = 'Niemand hat geboten – der Gegenstand verfällt.';
    else if (top.length > 1) msg = `Gleichstand bei ${max} 🪙 – niemand bekommt ihn, keiner zahlt.`;
    else {
      const w = s.players[top[0]];
      w.coins -= max;
      good = top;
      if (item.type === 'treasure') {
        w.points += item.value;
        w.items.push(item.value);
        msg = `💎 ${w.name} ersteigert den Schatz (${fmt(item.value)}) für ${max} 🪙.`;
      } else if (item.type === 'shield') {
        w.shields++;
        msg = `🛡️ ${w.name} sichert sich das Schild für ${max} 🪙.`;
      } else {
        let victim = null;
        let loot = 0;
        s.players.forEach((o) => {
          if (o === w) return;
          o.items.forEach((v) => { if (v > loot) { loot = v; victim = o; } });
        });
        if (victim) {
          victim.items.splice(victim.items.indexOf(loot), 1);
          victim.points -= loot;
          w.items.push(loot);
          w.points += loot;
          bad = [s.players.indexOf(victim)];
          msg = `🦹 ${w.name} zahlt ${max} 🪙 und klaut ${victim.name} den Schatz ${fmt(loot)}!`;
        } else {
          msg = `🦹 ${w.name} zahlt ${max} 🪙 – aber es gibt nichts zu klauen.`;
        }
      }
    }
  }

  s.lastMsg = msg;
  reveal(s, bids, { good, bad, msg });
}

function reveal(s, bids, { good, bad, msg }) {
  const item = current(s);
  const isLast = s.round >= ROUNDS;
  const slots = s.players.map((p, i) => h('div', { class: 'reveal-slot' },
    h('div', { class: 'reveal-name' }, p.name),
    flipCard([h('div', { class: 'num' }, bids[i]), h('span', { class: 'small' }, 'Münzen')])));
  const grid = h('div', { class: 'reveal-grid' }, slots);
  const banner = h('div', { class: 'result-banner' }, msg);
  const stand = h('div', { class: 'card hidden' }, h('h3', {}, 'Stand'), standings(s));
  const next = h('button', {
    class: 'btn primary block big hidden',
    onclick: () => {
      if (isLast) return finish(s);
      s.round++;
      roundIntro(s);
    },
  }, isLast ? 'Endergebnis anzeigen' : 'Nächster Gegenstand →');

  render(
    gameHeader(meta, `Runde ${s.round} von ${ROUNDS} · ${TYPES[item.type].kind}`),
    h('div', { class: 'card' }, h('h3', { class: 'center' }, `${TYPES[item.type].emoji} Gebote aufdecken`), grid, banner, h('div', { class: 'actions' }, next)),
    stand);

  (async () => {
    await countdown('Gebote werden aufgedeckt');
    await flipAll(grid, 320);
    good.forEach((i) => slots[i].classList.add('win'));
    bad.forEach((i) => slots[i].classList.add('bad'));
    banner.classList.add('show');
    if (bad.length && item.type === 'curse') sfx.curse();
    else if (good.length) sfx.coin();
    else sfx.lose();
    stand.classList.remove('hidden');
    next.classList.remove('hidden');
  })();
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => (p.points + bonus(p)) * 1000 + p.coins),
    value: (p) => `${p.points + bonus(p)} Pkt`,
    sub: (p) => `${p.points} Punkte + ${bonus(p)} Bonus (${p.coins} 🪙 übrig)`,
    onReplay: () => play(s.setup),
  });
}
