// Effekte: Sound (Web Audio, ohne Dateien), Countdown, Karten aufdecken, Konfetti

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let audio = null;
let muted = localStorage.getItem('ma-muted') === '1';
export const isMuted = () => muted;
export function setMuted(value) {
  muted = value;
  localStorage.setItem('ma-muted', value ? '1' : '0');
}

function ctx() {
  if (!audio) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    audio = new C();
  }
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

function tone(freq, dur = 0.12, { type = 'sine', vol = 0.12, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

export const sfx = {
  click: () => tone(720, 0.05, { type: 'square', vol: 0.04 }),
  select: () => tone(980, 0.08, { type: 'triangle', vol: 0.1 }),
  tick: () => tone(440, 0.12, { type: 'square', vol: 0.07 }),
  go: () => tone(880, 0.3, { type: 'square', vol: 0.09, slide: 1.5 }),
  flip: () => tone(280, 0.14, { type: 'triangle', vol: 0.12, slide: 2.2 }),
  peg: () => tone(1200, 0.06, { type: 'sine', vol: 0.08 }),
  coin: () => { tone(988, 0.08, { type: 'square', vol: 0.06 }); tone(1319, 0.22, { type: 'square', vol: 0.06, delay: 0.08 }); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.13, delay: i * 0.11 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.28, { type: 'sawtooth', vol: 0.05, delay: i * 0.17 })),
  jackpot: () => [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.12, { type: 'square', vol: 0.06, delay: i * 0.07 })),
  curse: () => tone(180, 0.5, { type: 'sawtooth', vol: 0.07, slide: 0.5 }),
};

// Großer 3-2-1-Countdown über der Seite
export async function countdown(label = 'Aufdecken in') {
  if (reduceMotion()) return;
  const overlay = document.createElement('div');
  overlay.className = 'countdown';
  const lab = document.createElement('div');
  lab.className = 'countdown-label';
  lab.textContent = label;
  const num = document.createElement('div');
  num.className = 'countdown-num';
  overlay.append(lab, num);
  document.body.append(overlay);
  for (const n of [3, 2, 1]) {
    num.textContent = n;
    num.classList.remove('pop');
    void num.offsetWidth;
    num.classList.add('pop');
    sfx.tick();
    await sleep(600);
  }
  sfx.go();
  overlay.classList.add('out');
  await sleep(200);
  overlay.remove();
}

// Deckt alle .flip-Karten in einem Container nacheinander auf
export async function flipAll(container, stagger = 380, onFlip) {
  const cards = [...container.querySelectorAll('.flip')];
  for (let i = 0; i < cards.length; i++) {
    cards[i].classList.add('flipped');
    sfx.flip();
    if (onFlip) onFlip(cards[i], i);
    await sleep(reduceMotion() ? 60 : stagger);
  }
  await sleep(reduceMotion() ? 0 : 350);
}

export function confetti(duration = 2800) {
  if (reduceMotion()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti';
  document.body.append(canvas);
  const c = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const resize = () => {
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
  };
  resize();
  const colors = ['#2ef2d6', '#ff4fd8', '#ffe14d', '#8b5cff', '#7dff6b'];
  const parts = Array.from({ length: 170 }, () => ({
    x: Math.random() * canvas.width,
    y: -Math.random() * canvas.height * 0.5,
    w: (6 + Math.random() * 6) * dpr,
    h: (8 + Math.random() * 10) * dpr,
    vx: (Math.random() - 0.5) * 4 * dpr,
    vy: (2 + Math.random() * 4) * dpr,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  function frame(now) {
    const t = now - start;
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.globalAlpha = t > duration - 600 ? Math.max(0, (duration - t) / 600) : 1;
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05 * dpr;
      p.r += p.vr;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.fillStyle = p.color;
      c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      c.restore();
    }
    if (t < duration) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
