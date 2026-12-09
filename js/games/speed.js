import { h, render, setupScreen, endScreen, rank, randInt, shuffle, pick } from '../common.js';
import { sfx, sleep } from '../fx.js';

export const meta = {
  id: 'mindspeed',
  icon: '⚡',
  accent: '#f2c14e',
  title: 'Mind Speed',
  players: '2 Spieler',
  tagline: 'Eine Aufgabe, zwei Spieler: Wer zuerst richtig tippt, bekommt den Punkt.',
  features: ['Duell', 'Tempo', '3 Stufen'],
  isNew: true,
};

// start: Schwierigkeit in der ersten Runde, choices: Antworten zur Auswahl
const LEVELS = {
  easy: { label: 'Leicht', start: 0, choices: 3 },
  normal: { label: 'Mittel', start: 1, choices: 3 },
  hard: { label: 'Schwer', start: 2, choices: 4 },
};
const ROUNDS_PER_STEP = 3;
const MAX_STEP = 4;
// ms: Bedenkzeit des Computers, right: Anteil richtiger Antworten
const BOTS = {
  easy: { ms: 9000, right: 0.75 },
  normal: { ms: 6500, right: 0.85 },
  hard: { ms: 4500, right: 0.94 },
};
const COLORS = [['ROT', '#f06a6a'], ['BLAU', '#5aa9e6'], ['GRÜN', '#3ccf8e'], ['GELB', '#f2c14e'], ['LILA', '#a78bfa']];

const RULES = [
  'Eine Aufgabe erscheint für beide gleichzeitig. Wer zuerst richtig tippt, bekommt den Punkt.',
  'Wer falsch tippt, muss bei dieser Aufgabe aussetzen.',
  'Aufgaben: Rechnen mit Punkt vor Strich, fehlende Zahl finden, Rechnungen vergleichen, Zahl oder Wort finden das nicht passt, volle Formen zählen, Zahlenreihe fortsetzen und Farbe oder Wort erkennen (genau lesen!).',
  'Alle 3 Runden wird es schwerer.',
  'Schwierigkeit: Leicht beginnt mit einfachen Aufgaben und 3 Antworten. Mittel beginnt mit schwereren Aufgaben, ebenfalls mit 3 Antworten. Schwer beginnt noch schwerer und hat 4 Antworten.',
  'Zu zweit: Legt das Handy zwischen euch. Die obere Hälfte steht für den Gegenüber richtig herum.',
];

const OPTIONS = [
  { id: 'level', label: 'Schwierigkeit', default: 'easy', choices: [
    { value: 'easy', label: 'Leicht' }, { value: 'normal', label: 'Mittel' }, { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'bot', label: 'Computer-Stärke', default: 'normal', choices: [
    { value: 'easy', label: 'Leicht' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Schwer' },
  ] },
  { id: 'target', label: 'Punkte zum Sieg', default: '7', choices: [
    { value: '5', label: '5 Punkte' }, { value: '7', label: '7 Punkte' }, { value: '10', label: '10 Punkte' },
  ] },
];

export function start() {
  setupScreen({ meta, rules: RULES, min: 2, max: 2, onStart: play, options: OPTIONS });
}

// ---------- Aufgaben ----------
// Richtige Antwort plus ähnliche falsche Zahlen, gemischt
function near(right, count, spread) {
  const set = new Set([right]);
  while (set.size < count) {
    const v = right + randInt(-spread, spread);
    if (v >= 0) set.add(v);
  }
  return shuffle([...set]);
}

let lastShape = '';

export const TASKS = {
  // Punkt vor Strich: immer mindestens zwei Rechenschritte
  calc(step, count) {
    const a = randInt(3, 7 + step);
    const b = randInt(3, 9 + step);
    const c = randInt(4, 12 + step * 6);
    const d = randInt(2, 5 + step);
    const forms = [
      [`${a} × ${b} + ${c}`, a * b + c],
      [`${c} + ${a} × ${b}`, c + a * b],
    ];
    if (step >= 1) forms.push([`${a} × ${b} − ${Math.min(c, a * b)}`, a * b - Math.min(c, a * b)], [`(${c} + ${a}) × ${d}`, (c + a) * d]);
    if (step >= 3) forms.push([`${a} × ${b} + ${c % 9 + 2} × ${d}`, a * b + (c % 9 + 2) * d]);
    if (step >= 1) {
      const q = randInt(2, 6);
      const r = randInt(3, 9 + step);
      forms.push([`${q * r} ÷ ${q} + ${c}`, r + c], [`${c} + ${q * r} ÷ ${q}`, c + r]);
    }
    if (step >= 2 && a * b + c > d) forms.push([`${c} + ${a} × ${b} − ${d}`, c + a * b - d]);
    const [text, right] = pick(forms);
    return { title: 'Rechne', text, options: near(right, count, 6), right };
  },
  // Welche Zahl fehlt?
  missing(step, count) {
    const a = randInt(3, 8 + step);
    const x = randInt(3, 9 + step);
    const c = randInt(4, 15 + step * 5);
    const minus = step >= 2 && Math.random() < 0.5 && a * x > c;
    const forms = [
      minus ? `${a} × ? − ${c} = ${a * x - c}` : `${a} × ? + ${c} = ${a * x + c}`,
      `? + ${a} × ${c % 5 + 2} = ${x + a * (c % 5 + 2)}`,
      `${c} + ? × ${a} = ${c + x * a}`,
    ];
    const text = pick(forms);
    return { title: 'Welche Zahl fehlt?', text, options: near(x, count, 3), right: x };
  },
  // Mehrere ähnliche Rechnungen: welche ist am größten bzw. kleinsten?
  compare(step, count) {
    const biggest = Math.random() < 0.5;
    const target = randInt(24, 50 + step * 12);
    const found = new Map();
    while (found.size < count) {
      const a = randInt(3, 9 + step);
      // Zufällige Abweichungen sorgen dafür, dass immer genug verschiedene Ergebnisse möglich sind
      const b = Math.max(2, Math.round(target / a) + randInt(-1, 1));
      const c = step ? randInt(-6, 6) : 0;
      const value = a * b + c;
      const text = c ? `${a}×${b}${c > 0 ? '+' : '−'}${Math.abs(c)}` : `${a}×${b}`;
      if (![...found.values()].includes(value)) found.set(text, value);
    }
    const wanted = (biggest ? Math.max : Math.min)(...found.values());
    return {
      title: biggest ? 'Was ergibt am meisten?' : 'Was ergibt am wenigsten?',
      text: '', options: [...found.keys()], right: [...found].find(([, v]) => v === wanted)[0],
    };
  },
  // Welche Zahl passt nicht zu den anderen?
  odd(step, count) {
    const kinds = ['parity', 'multiple'];
    if (step >= 2) kinds.push('square');
    const kind = pick(kinds);
    const same = new Set();
    let outlier;
    if (kind === 'parity') {
      const even = Math.random() < 0.5;
      while (same.size < count - 1) same.add(randInt(2, 30 + step * 15) * 2 + (even ? 0 : 1));
      do { outlier = randInt(2, 30 + step * 15) * 2 + (even ? 1 : 0); } while (same.has(outlier));
      return { title: even ? 'Welche Zahl ist ungerade?' : 'Welche Zahl ist gerade?', text: '', options: shuffle([...same, outlier]), right: outlier };
    }
    if (kind === 'multiple') {
      const k = randInt(3, 6 + step);
      while (same.size < count - 1) same.add(k * randInt(2, 9 + step * 3));
      do { outlier = k * randInt(2, 9 + step * 3) + randInt(1, k - 1); } while (same.has(outlier));
      return { title: `Welche Zahl gehört nicht zur ${k}er-Reihe?`, text: '', options: shuffle([...same, outlier]), right: outlier };
    }
    while (same.size < count - 1) same.add(randInt(3, 12 + step) ** 2);
    do { outlier = randInt(10, 150); } while (same.has(outlier) || Number.isInteger(Math.sqrt(outlier)));
    return { title: 'Welche Zahl ist keine Quadratzahl?', text: '', options: shuffle([...same, outlier]), right: outlier };
  },
  // Nur die vollen Formen zählen, dazwischen sehen viele Zeichen ähnlich aus
  circles(step, count) {
    const sets = [
      ['●', 'Kreise', ['○', '◉', '■', '◆']],
      ['■', 'Quadrate', ['□', '▣', '●', '◆']],
      ['◆', 'Rauten', ['◇', '◈', '■', '●']],
      ['▲', 'Dreiecke', ['▽', '■', '●', '◆']],
    ];
    // Nie zweimal dieselbe Form hintereinander
    const [shape, name, decoys] = pick(sets.filter((x) => x[0] !== lastShape));
    lastShape = shape;
    const others = decoys.slice(0, 2 + Math.min(2, step));
    const total = 18 + step * 5;
    const right = randInt(6, 9 + step * 2);
    const list = shuffle([...Array(right).fill(shape), ...Array.from({ length: total - right }, () => pick(others))]);
    return { title: `Wie viele volle ${name} ${shape}?`, text: list.join(' '), small: true, options: near(right, count, 2), right };
  },
  series(step, count) {
    const from = randInt(2, 12 + step * 4);
    const d = randInt(3, 6 + step * 2);
    const e = randInt(2, 5);
    const build = (next) => {
      const list = [from];
      for (let i = 0; i < 5; i++) list.push(next(list[i], i, list));
      return list;
    };
    const patterns = [
      () => build((n) => n + d),
      () => build((n, i) => n + d + i * e), // der Abstand wächst
    ];
    if (step >= 1) {
      patterns.push(
        () => build((n, i) => (i % 2 ? n - e : n + d + e)), // abwechselnd vor und zurück
        () => build((n) => n * 2 - Math.min(e, from - 1)),
      );
    }
    if (step >= 2) patterns.push(() => build((n, i, list) => n + (i ? list[i - 1] : d))); // Summe der beiden davor
    const list = pick(patterns)();
    const right = list.pop();
    return { title: 'Wie geht es weiter?', text: `${list.join(', ')}, ?`, options: near(right, count, 5), right };
  },
  // Welches Wort gehört nicht zu den anderen?
  words(step, count) {
    const groups = [
      ['Hund', 'Katze', 'Pferd', 'Kuh', 'Schaf', 'Hase', 'Fuchs', 'Maus'],
      ['Apfel', 'Birne', 'Kirsche', 'Pflaume', 'Banane', 'Traube', 'Melone'],
      ['Tisch', 'Stuhl', 'Sofa', 'Schrank', 'Bett', 'Regal', 'Lampe'],
      ['Auto', 'Bus', 'Zug', 'Fahrrad', 'Schiff', 'Flugzeug', 'Roller'],
      ['Hand', 'Fuß', 'Kopf', 'Arm', 'Bein', 'Nase', 'Knie'],
      ['Rose', 'Tulpe', 'Nelke', 'Lilie', 'Veilchen', 'Sonnenblume'],
      ['Gabel', 'Messer', 'Löffel', 'Teller', 'Tasse', 'Topf'],
      ['Mars', 'Venus', 'Erde', 'Jupiter', 'Saturn', 'Merkur'],
    ];
    const [main, other] = shuffle(groups);
    const right = pick(other);
    return { title: 'Welches Wort passt nicht?', text: '', options: shuffle([...shuffle(main).slice(0, count - 1), right]), right };
  },
  // Mal zählt die Schriftfarbe, mal das Wort – und die Knöpfe sind absichtlich irreführend gefärbt
  color(step, count) {
    const used = shuffle(COLORS).slice(0, count);
    const [word, ink] = used;
    const askWord = step >= 1 && Math.random() < 0.4;
    const options = shuffle(used.map((c) => c[0]));
    const inks = shuffle(used.map((c) => c[1]));
    return {
      title: askWord ? 'Welches WORT steht da?' : 'Welche FARBE hat die Schrift?',
      text: word[0], color: ink[1], options, optionColors: inks, right: askWord ? word[0] : ink[0],
    };
  },
};

// ---------- Ablauf ----------
function play(players, opts) {
  const s = {
    setup: players,
    opts,
    L: LEVELS[opts.level],
    target: Number(opts.target),
    players: players.map((p) => ({ ...p, score: 0 })),
    round: 0,
    task: null,
    last: null,
  };
  // Teilen sich zwei Menschen das Handy, sitzt der zweite gegenüber
  s.duel = s.players.every((p) => !p.bot);
  s.order = s.players[0].bot ? [1, 0] : [0, 1]; // der Mensch sitzt immer unten

  const [bottom, top] = s.order;
  s.ui = {
    pads: [],
    middle: h('div', { class: 'speed-middle', 'aria-live': 'polite' }),
  };
  s.ui.pads[top] = h('div', { class: `speed-pad ${s.duel ? 'flipped' : ''}` });
  s.ui.pads[bottom] = h('div', { class: 'speed-pad' });
  const arena = h('div', { class: 'card speed-arena' }, s.ui.pads[top], s.ui.middle, s.ui.pads[bottom]);
  render(arena);
  arena.scrollIntoView({ block: 'end' });
  nextRound(s);
}

const stepNow = (s) => Math.min(MAX_STEP, s.L.start + Math.floor((s.round - 1) / ROUNDS_PER_STEP));

async function nextRound(s) {
  s.round++;
  s.task = null;
  s.locked = [false, false];
  s.open = false;
  const round = s.round;
  draw(s, s.last ? `${s.last} Gleich geht es weiter …` : 'Macht euch bereit …');
  await sleep(s.last ? 1700 : 1200);
  if (!s.ui.middle.isConnected || s.round !== round) return; // Spiel wurde inzwischen verlassen
  // Nie zweimal dieselbe Aufgabenart hintereinander
  s.kind = pick(Object.keys(TASKS).filter((k) => k !== s.kind));
  s.task = TASKS[s.kind](stepNow(s), s.L.choices);
  s.open = true;
  draw(s);
  sfx.tick();
  s.players.forEach((p, i) => { if (p.bot) botAnswer(s, i); });
}

async function botAnswer(s, i) {
  const bot = BOTS[s.opts.bot];
  const round = s.round;
  await sleep(bot.ms * (0.75 + Math.random() * 0.5) + stepNow(s) * 200);
  if (!s.ui.middle.isConnected || s.round !== round || !s.open) return;
  const { right, options } = s.task;
  answer(s, i, Math.random() < bot.right ? right : pick(options.filter((o) => o !== right)));
}

function answer(s, i, value) {
  if (!s.open || s.locked[i]) return;
  const { right } = s.task;
  if (value === right) {
    const p = s.players[i];
    p.score++;
    s.open = false;
    sfx.select();
    if (p.score >= s.target) return finish(s);
    s.last = `Punkt für ${p.name}! Richtig war ${right}.`;
    return nextRound(s);
  }
  s.locked[i] = true;
  sfx.lose();
  if (s.locked.every(Boolean)) {
    s.open = false;
    s.last = `Beide daneben. Richtig war ${right}.`;
    return nextRound(s);
  }
  draw(s);
}

function finish(s) {
  endScreen(meta, {
    ranking: rank(s.players, (p) => p.score),
    value: (p) => `${p.score} ${p.score === 1 ? 'Punkt' : 'Punkte'}`,
    text: `Stufe ${s.L.label} · ${s.round} Runden`,
    onReplay: () => play(s.setup, s.opts),
  });
}

// ---------- Darstellung ----------
// Formen selbst zeichnen: Schriftzeichen wären je nach Gerät unterschiedlich groß
const SHAPE_CLASS = {
  '●': 'full', '○': 'ring', '◉': 'target', '■': 'square', '◆': 'diamond',
  '□': 'ringsq', '▣': 'sqtarget', '◇': 'ringdia', '◈': 'diatarget', '▲': 'tri', '▽': 'tridown',
};
const shapes = (text) => h('div', { class: 'speed-shapes', role: 'img', 'aria-label': text },
  text.split(' ').map((c) => h('span', { class: SHAPE_CLASS[c] })));

const question = (task) => [
  h('div', { class: 'speed-title' }, task.title),
  task.small ? shapes(task.text)
    : task.text ? h('div', { class: 'speed-text', style: task.color ? { color: task.color } : {} }, task.text) : null,
];

function draw(s, note) {
  s.players.forEach((p, i) => {
    const head = h('div', { class: 'speed-score' },
      h('strong', {}, p.name),
      h('span', {}, `${p.score} / ${s.target}`),
      s.locked[i] ? h('span', { class: 'speed-locked' }, 'falsch, aussetzen') : null);
    const answers = !p.bot && s.task ? h('div', { class: 'speed-answers' },
      s.task.options.map((value, k) => h('button', {
        class: 'speed-answer',
        style: s.task.optionColors ? { color: s.task.optionColors[k] } : {},
        type: 'button',
        disabled: !s.open || s.locked[i],
        // Schon beim Berühren zählen, damit beide gleichzeitig eine faire Chance haben
        onpointerdown: (e) => { e.preventDefault(); answer(s, i, value); },
        onclick: (e) => { if (e.detail === 0) answer(s, i, value); },
      }, value))) : null;
    // Im Duell liest jeder die Aufgabe auf seiner Seite
    const own = s.duel ? h('div', { class: 'speed-question' }, s.task ? question(s.task) : note) : null;
    s.ui.pads[i].replaceChildren(...[head, own, answers].filter(Boolean));
  });
  const shared = !s.duel && (s.task ? question(s.task) : h('div', { class: 'speed-title' }, note));
  s.ui.middle.replaceChildren(...[
    shared,
    h('div', { class: 'speed-foot' },
      h('span', {}, s.task ? `Runde ${s.round} · Tempo ${stepNow(s) - s.L.start + 1}` : `Runde ${s.round}`),
      h('a', { href: '#/' }, 'Beenden')),
  ].flat().filter(Boolean));
}
