import { h, render } from './common.js';
import * as bluff from './games/bluff.js';
import * as logic from './games/logic.js';
import * as auction from './games/auction.js';

const games = [bluff, logic, auction];

function home() {
  render(
    h('section', { class: 'hero' },
      h('div', { class: 'eyebrow' }, 'Strategie · Bluff · Logik'),
      h('h1', {}, 'Willkommen in der ', h('span', { class: 'accent' }, 'Mind Arena')),
      h('p', {}, 'Denkspiele im Stil von Reality-Gameshows. Spiel allein gegen den Computer oder mit Freunden abwechselnd am selben Gerät.')),
    h('section', { class: 'grid' },
      games.map(({ meta }) => h('article', { class: 'card game-card' },
        h('div', { class: 'icon' }, meta.icon),
        h('h3', {}, meta.title),
        h('span', { class: 'tag' }, meta.players),
        h('p', {}, meta.tagline),
        h('a', { class: 'btn primary', href: `#/${meta.id}` }, 'Spielen')))));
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

window.addEventListener('hashchange', route);
route();
