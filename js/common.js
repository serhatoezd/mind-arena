// Gemeinsame Bausteine für alle Spiele
import { sfx, confetti } from './fx.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (key === 'class') el.className = value;
    else if (key === 'style' && typeof value === 'object') {
      for (const [prop, v] of Object.entries(value)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, v);
        else el.style[prop] = v;
      }
    }
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else if (value === true) el.setAttribute(key, '');
    else if (value !== false && value != null) el.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function render(...nodes) {
  document.getElementById('app').replaceChildren(...nodes);
  window.scrollTo({ top: 0 });
}

export const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const BOT_NAMES = ['Nova', 'Pixel', 'Glitch', 'Vega', 'Byte', 'Neon'];

export function gameHeader(meta, sub) {
  return h('div', { class: 'game-head' },
    h('div', { class: 'game-title' },
      h('span', { class: 'game-icon' }, meta.icon),
      h('div', {},
        h('h2', {}, meta.title),
        sub ? h('div', { class: 'sub' }, sub) : null)),
    h('a', { href: '#/', class: 'back' }, '← Alle Spiele'));
}

function playerBadge(p) {
  return h('span', { class: 'badge' + (p.bot ? ' bot' : '') }, p.bot ? 'CPU' : 'Mensch');
}

export function playerLabel(p) {
  return h('span', { class: 'who' }, p.name, playerBadge(p));
}

export function scoreboard(players, main, sub, highlight) {
  const best = Math.max(...players.map((p) => Number.parseFloat(main(p)) || 0));
  return h('div', { class: 'scoreboard' },
    players.map((p) => h('div', {
      class: 'score-row' + ((highlight ? highlight(p) : (Number.parseFloat(main(p)) || 0) === best && best > 0) ? ' lead' : ''),
    },
    h('div', {},
      playerLabel(p),
      sub ? h('div', { class: 'sub' }, sub(p)) : null),
    h('div', { class: 'val' }, main(p)))));
}

export function flipCard(back, front = '?') {
  return h('div', { class: 'flip' },
    h('div', { class: 'flip-inner' },
      h('div', { class: 'flip-front' }, front),
      h('div', { class: 'flip-back' }, back)));
}

// Startbildschirm: Spieler (Mensch/Computer), optionale Einstellungen, Regeln
export function setupScreen({ meta, rules, min, max, onStart, note, options = [] }) {
  let botCount = 0;
  const nextBotName = () => BOT_NAMES[botCount++ % BOT_NAMES.length];
  let humanCount = 0;
  const nextHumanName = () => `Spieler ${++humanCount}`;

  const players = [{ name: nextHumanName(), bot: false }];
  if (min >= 2) players.push({ name: nextBotName(), bot: true });
  const settings = Object.fromEntries(options.map((o) => [o.id, o.default]));

  const list = h('div', { class: 'player-list' });
  const error = h('p', { class: 'error' });
  const addBtn = h('button', {
    class: 'btn ghost',
    onclick: () => { players.push({ name: nextHumanName(), bot: false }); draw(); },
  }, '+ Spieler hinzufügen');

  function draw() {
    list.replaceChildren(...players.map((p, i) => h('div', { class: 'player-row' },
      h('span', { class: 'avatar' + (p.bot ? ' bot' : '') }, p.bot ? '🤖' : i + 1),
      h('input', {
        type: 'text', value: p.name, maxlength: 16, 'aria-label': `Name von Spieler ${i + 1}`,
        oninput: (e) => { p.name = e.target.value; },
      }),
      h('select', {
        'aria-label': 'Spielertyp',
        onchange: (e) => {
          p.bot = e.target.value === 'bot';
          p.name = p.bot ? nextBotName() : nextHumanName();
          draw();
        },
      },
      h('option', { value: 'human', selected: !p.bot }, 'Mensch'),
      h('option', { value: 'bot', selected: p.bot }, 'Computer')),
      h('button', {
        class: 'icon-btn', title: 'Entfernen', 'aria-label': 'Spieler entfernen',
        disabled: players.length <= min,
        onclick: () => { players.splice(i, 1); draw(); },
      }, '✕'))));
    addBtn.disabled = players.length >= max;
    // Computer-Stärke nur zeigen, wenn mindestens ein Computer mitspielt
    optionRows.forEach(({ o, row }) => { row.style.display = o.id === 'bot' && !players.some((p) => p.bot) ? 'none' : ''; });
  }
  const optionRows = options.map((o) => ({
    o,
    row: h('label', { class: 'opt' },
      h('span', {}, o.label),
      h('select', { onchange: (e) => { settings[o.id] = e.target.value; } },
        o.choices.map((c) => h('option', { value: c.value, selected: c.value === o.default }, c.label)))),
  }));
  draw();

  function start() {
    if (players.length < min) return (error.textContent = `Mindestens ${min} Spieler nötig.`);
    if (!players.some((p) => !p.bot)) return (error.textContent = 'Mindestens ein Mensch muss mitspielen.');
    const cleaned = players.map((p, i) => ({ name: p.name.trim() || `Spieler ${i + 1}`, bot: p.bot }));
    onStart(cleaned, { ...settings });
  }

  render(
    gameHeader(meta, meta.players),
    h('div', { class: 'setup-layout' },
      h('div', { class: 'card' },
        h('h3', {}, 'Wer spielt mit?'),
        h('p', { class: 'muted' }, 'Mehrere Menschen spielen abwechselnd am selben Gerät. Geheime Züge werden verdeckt eingegeben.'),
        list, addBtn,
        options.length ? h('div', { class: 'options' }, optionRows.map(({ row }) => row)) : null,
        error,
        h('button', { class: 'btn primary block big', onclick: start }, '▶ Spiel starten')),
      h('div', { class: 'card' },
        h('p', { class: 'lead-text' }, meta.tagline),
        note ? h('p', { class: 'muted' }, note) : null,
        h('details', { class: 'rules', open: true },
          h('summary', {}, 'Regeln'),
          h('ul', {}, rules.map((r) => h('li', {}, r)))))));
}

export function handoff(meta, player, onReady) {
  render(
    gameHeader(meta),
    h('div', { class: 'card handoff' },
      h('div', { class: 'handoff-emoji' }, '🙈'),
      h('h2', {}, 'Gib das Gerät an ', h('span', { class: 'hl' }, player.name)),
      h('p', { class: 'muted' }, 'Alle anderen schauen bitte weg.'),
      h('button', { class: 'btn primary big', onclick: onReady }, `Ich bin ${player.name} – los`)));
}

// Sammelt von allen Spielern eine geheime Entscheidung (Computer entscheiden sofort)
export function collectSecrets(meta, players, { ask, bot }, onDone) {
  const needHandoff = players.filter((p) => !p.bot).length > 1;
  const values = new Array(players.length);
  let i = 0;

  function next() {
    while (i < players.length && players[i].bot) {
      values[i] = bot(players[i], i);
      i++;
    }
    if (i >= players.length) return onDone(values);
    const idx = i;
    const player = players[idx];
    const showAsk = () => render(ask(player, idx, (value) => {
      values[idx] = value;
      i++;
      next();
    }));
    if (needHandoff) handoff(meta, player, showAsk);
    else showAsk();
  }
  next();
}

export function rank(players, scoreFn) {
  const sorted = [...players].sort((a, b) => scoreFn(b) - scoreFn(a));
  let place = 0;
  let prev = null;
  return sorted.map((p, i) => {
    const s = scoreFn(p);
    if (s !== prev) { place = i + 1; prev = s; }
    return { player: p, place };
  });
}

export function endScreen(meta, { title, text, ranking, value, sub, onReplay, extra, humanWon }) {
  const winners = ranking.filter((r) => r.place === 1).map((r) => r.player);
  const medal = (place) => (place === 1 ? '🥇' : place === 2 ? '🥈' : place === 3 ? '🥉' : `${place}.`);
  const won = humanWon ?? winners.some((w) => !w.bot);
  render(
    gameHeader(meta, 'Spiel beendet'),
    h('div', { class: 'card end' },
      h('div', { class: 'podium' },
        h('div', { class: 'trophy' }, won ? '🏆' : '🤖'),
        h('h1', { class: 'glow-title' }, title || (winners.length > 1
          ? `Gleichstand: ${winners.map((w) => w.name).join(' & ')}`
          : `${winners[0].name} gewinnt!`)),
        text ? h('p', { class: 'muted' }, text) : null,
        extra || null),
      ranking.length > 1 ? h('div', { class: 'scoreboard' },
        ranking.map(({ player, place }) => h('div', { class: 'score-row' + (place === 1 ? ' lead' : '') },
          h('div', {},
            h('span', { class: 'who' }, medal(place), ' ', player.name, playerBadge(player)),
            sub ? h('div', { class: 'sub' }, sub(player)) : null),
          h('div', { class: 'val' }, value(player))))) : null,
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: onReplay }, '↻ Nochmal spielen'),
        h('a', { class: 'btn ghost', href: '#/' }, 'Anderes Spiel'))));
  if (won) { confetti(); sfx.win(); } else sfx.lose();
}
