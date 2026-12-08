import { h, render } from './common.js';
import { sfx, isMuted, setMuted } from './fx.js';
import * as poker from './games/poker.js';
import * as math from './games/math.js';
import * as link from './games/link.js';
import * as path from './games/path.js';
import * as speed from './games/speed.js';

// Zahlen-Bluff, Auktion und Code-Knacker (js/games/) sind ausgeblendet, bis sie überarbeitet sind
const games = [poker, math, link, path, speed];

function home() {
  render(
    h('section', { class: 'hero' },
      h('div', { class: 'eyebrow' }, 'Merken · Kombinieren · Gewinnen'),
      h('h1', {}, 'Betritt die ', h('span', { class: 'glow-title' }, 'MIND ARENA')),
      h('p', {}, 'Denkspiele für Gedächtnis, Rechnen und Logik. Spiel allein gegen den Computer oder mit Freunden abwechselnd am selben Gerät.')),
    h('section', { class: 'grid' },
      games.map(({ meta }) => h('article', { class: 'card game-card', style: { '--accent': meta.accent } },
        meta.isNew ? h('span', { class: 'chip pink new-badge' }, 'NEU') : null,
        h('div', { class: 'icon' }, meta.icon),
        h('h3', {}, meta.title),
        h('span', { class: 'tag' }, meta.players),
        h('p', {}, meta.tagline),
        h('div', { class: 'chips-row' }, (meta.features || []).map((f) => h('span', { class: 'chip cyan' }, f))),
        h('a', { class: 'btn primary', href: `#/${meta.id}` }, '▶ Spielen')))));
}

function route() {
  const id = location.hash.replace(/^#\/?/, '').split('/')[0];
  const game = games.find((g) => g.meta.id === id);
  document.querySelectorAll('.nav a').forEach((a) => {
    a.classList.toggle('active', a.getAttribute('href') === `#/${id}`);
  });
  if (game) game.start();
  else home();
}

const soundBtn = document.getElementById('sound-toggle');
const drawSound = () => { soundBtn.textContent = isMuted() ? '🔇' : '🔊'; };
soundBtn.addEventListener('click', () => { setMuted(!isMuted()); drawSound(); sfx.select(); });
drawSound();

document.addEventListener('click', (e) => {
  if (e.target.closest('.btn')) sfx.click();
});

window.addEventListener('hashchange', route);
route();
