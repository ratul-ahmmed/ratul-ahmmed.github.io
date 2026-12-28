'use strict';

// Everything about the videos in one place. Add a video here and a matching <article> in index.html.
const FILMS = {
  showreel: { name: 'Showreel', wash: '#ececef', silent: true, text: 'The best moments from all four videos, one after the other.' },
  granola: { name: 'Granola', wash: '#e9f2c4', text: 'A meeting notes app, told through real people, their calls and their notes. Unofficial concept, not made for or approved by Granola.' },
  tripadvisor: { name: 'Tripadvisor', wash: '#d9f6dd', text: 'Four days in Kyoto, planned from one typed sentence. Big type, real photographs and the product’s own screens.' },
  lovable: { name: 'Lovable', wash: '#f8dcf0', text: 'One prompt becomes a working app: a dashboard, a shop, a booking page and a tidy inbox.' },
  briefly: { name: 'Briefly AI', wash: '#cbe3d5', text: 'An assistant that reads the long document and hands you the short one. Few words, soft light and a lot of space.' },
};
const ORDER = Object.keys(FILMS), REEL = 'showreel';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const mix = (a, b, t) => a + (b - a) * t;
const grow = (a, b, t) => a * Math.pow(b / a, t);          // size changes that feel even to the eye
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; // starts and ends at rest
const soft = t => t * t * (3 - 2 * t);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- the one and only fade: a still of what was showing clears over what comes next ---------- */
function still(box, v) {
  const c = document.createElement('canvas');
  c.className = 'still';
  if (v.readyState >= 2) { c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0) }
  else c.style.backgroundImage = `url(${v.poster})`;
  v.parentElement === box ? v.after(c) : box.append(c);
  return c;
}
async function clear(c) {
  c.offsetWidth;
  c.classList.add('out');
  await wait(calm ? 0 : 850);
  c.remove();
}
const seekTo = (v, s) => new Promise(done => { v.addEventListener('seeked', done, { once: true }); setTimeout(done, 600); v.currentTime = s });

/* ---------- every video exists twice: full size, and a light copy (-light.mp4) for slow connections ---------- */
const net = navigator.connection;
let light = !!net && (net.saveData || /2g|3g/.test(net.effectiveType || ''));
const fileOf = id => `media/${id}${light && FILMS[id] ? '-light' : ''}.mp4`;
function noStalls(v) { // two seconds of waiting, at once or in pieces: go on with the light copy, from the same picture
  let timer = 0, since = 0, lost = 0;
  const calmDown = () => { clearTimeout(timer); if (since) lost += performance.now() - since; since = 0 };
  v.addEventListener('waiting', () => { calmDown(); since = performance.now(); timer = setTimeout(() => lighten(v), Math.max(150, 2000 - lost)) });
  for (const n of ['playing', 'pause']) v.addEventListener(n, calmDown);
  v.addEventListener('emptied', () => { calmDown(); lost = 0 });
}
function restOthers(v) { // what nobody is watching stops loading, so this one gets the whole connection
  for (const o of clips) if (o !== v && o.src && (dlg.open || !inView.has(o))) { o.removeAttribute('src'); o.load() }
}
function lighten(v) {
  const now = v.getAttribute('src') || '', id = now.replace(/^media\/|(-light)?\.mp4$/g, '');
  if (v.paused || v.readyState > 2 || !FILMS[id] || now.includes('-light')) return;
  light = true;
  restOthers(v);
  const t = v.currentTime, c = still(v.parentElement, v);
  v.src = fileOf(id);
  v.currentTime = t;
  v.play().catch(() => {});
  v.addEventListener('playing', () => clear(c), { once: true });
}

/* ---------- the videos on the page: whole and uncut, silent, starting when they come into view ---------- */
const clips = $$('video[data-src]'), dlg = $('.player');
function go(v) {
  if (calm || dlg.open) return;
  if (!v.loop && v.duration && v.currentTime > v.duration - .1) return again(v);
  load(v);
  v.play().catch(() => {});
}
async function again(v) { // from the end back to the beginning
  const c = still(v.parentElement, v);
  await seekTo(v, 0);
  if (!dlg.open) v.play().catch(() => {});
  clear(c);
}
function load(v) {
  if (v.src) return;
  v.src = fileOf(v.dataset.src);
  if (calm) v.currentTime = +v.dataset.still || 0;
}
for (const v of clips) {
  v.muted = v.playsInline = true;
  v.preload = 'auto';
  v.poster = `media/${v.dataset.src.replace('-loop', '')}.jpg`;
  v.onended = () => again(v);
  noStalls(v);
}
const inView = new Set();
function watch(margin, fn) {
  const o = new IntersectionObserver(list => { for (const e of list) fn(e.target, e.isIntersecting) }, { rootMargin: margin });
  for (const v of clips) o.observe(v);
}
watch('100% 0px', (v, on) => on && load(v));
watch('-15% 0px', (v, on) => { if (on) { inView.add(v); load(v); go(v) } });
watch('0px', (v, on) => { if (!on) { inView.delete(v); v.pause() } });
// a browser may pause silent videos to save power: pick them up again
setInterval(() => { if (!document.hidden) for (const v of inView) if (v.paused && !v.ended && !v.seeking) go(v) }, 1500);

/* ---------- the page colour follows the scroll ---------- */
const zones = $$('[data-tint]').map(el => ({ el, rgb: el.dataset.tint.match(/\w\w/g).map(h => parseInt(h, 16)) }));
const face = $('.face');
let pageColour = '', glide = scrollY;

function measure() { for (const z of zones) { z.top = z.el.offsetTop; z.end = z.top + z.el.offsetHeight } }
new ResizeObserver(measure).observe(document.body);
addEventListener('resize', measure);
measure();

function colourAt(c) { // c: the middle of the screen, measured on the page
  const H = innerHeight;
  for (let i = 0; i < zones.length - 1; i++) {
    const a = zones[i], b = zones[i + 1], from = a.end + Math.min(H * .25, (b.top - a.end) * .4), to = Math.max(b.top, from + H * .34);
    if (c < from) return a.rgb;
    if (c < to) { const t = soft((c - from) / (to - from)); return a.rgb.map((v, k) => Math.round(mix(v, b.rgb[k], t))) }
  }
  return zones[zones.length - 1].rgb;
}

function drawPage(k) { // k: how much of the way to go in this frame, 1 = arrive now
  glide += (scrollY - glide) * k;
  if (Math.abs(scrollY - glide) < .3) glide = scrollY;
  const colour = `rgb(${colourAt(glide + innerHeight / 2)})`;
  if (colour !== pageColour) root.style.backgroundColor = face.style.borderColor = pageColour = colour;
}
if (calm) { drawPage(1); addEventListener('scroll', () => drawPage(1), { passive: true }) }
else {
  let before = performance.now();
  drawPage(1);
  requestAnimationFrame(function frame(now) {
    drawPage(1 - Math.exp(-Math.min(.05, (now - before) / 1000) * 9)); before = now;
    requestAnimationFrame(frame);
  });
}
/* ---------- show an element as if it filled rectangle r ---------- */
// base: where the element really sits. Only transform and clip-path change, so it stays smooth.
function place(el, base, r, radius) {
  const s = Math.max(r.w / base.w, r.h / base.h);
  const ix = (base.w - r.w / s) / 2, iy = (base.h - r.h / s) / 2;
  el.style.transform = `translate(${r.x + r.w / 2 - base.x - base.w / 2}px, ${r.y + r.h / 2 - base.y - base.h / 2}px) scale(${s})`;
  el.style.clipPath = `inset(${iy}px ${ix}px round ${radius / s}px)`;
}
function between(a, b, t) {
  const w = grow(a.w, b.w, t), h = grow(a.h, b.h, t);
  // the centre follows the size, so both arrive together
  const k = Math.abs(b.w - a.w) > 1 ? (w - a.w) / (b.w - a.w) : t;
  return { w, h, x: mix(a.x + a.w / 2, b.x + b.w / 2, k) - w / 2, y: mix(a.y + a.h / 2, b.y + b.h / 2, k) - h / 2 };
}
const rectOf = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } };

/* ---------- opening: the showreel fills the screen, then settles into the Work section ---------- */
const hero = $('.hero'), pin = $('.pin'), stage = $('.stage'), over = $('.over'), intro = $('.intro'), shade = $('.shade'), bar = $('.bar');
let seen = 0, last = 0, reelRect = { x: 0, y: 0, w: 1, h: 1 };

// where the showreel ends up: as large as the screen allows, always whole, with its caption below it
function finalRect() {
  const W = pin.offsetWidth, H = pin.offsetHeight, wide = W > H * .8;
  const w = wide ? Math.min(W - 48, (H - 24 - 132) * 16 / 9) : W, h = w * 9 / 16;
  return { x: (W - w) / 2, y: wide ? (H - h - 108) / 2 : (H - h - 170) / 2, w, h };
}

function drawHero(now) {
  requestAnimationFrame(drawHero);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (scrollY > hero.offsetHeight + 50) { bar.classList.remove('aside', 'onfilm'); return }

  const goal = clamp(scrollY / (hero.offsetHeight - pin.offsetHeight));
  seen += (goal - seen) * (1 - Math.exp(-dt * 8));
  if (Math.abs(goal - seen) < .0004) seen = goal;

  const t = ease(clamp(seen / .8)), full = finalRect();
  Object.assign(stage.style, { left: full.x + 'px', top: full.y + 'px', width: full.w + 'px', height: full.h + 'px' });
  Object.assign(over.style, { top: full.y + full.h + 20 + 'px', left: Math.max(full.x, 20) + 'px', right: Math.max(full.x, 20) + 'px' });
  reelRect = between({ x: 0, y: 0, w: pin.offsetWidth, h: pin.offsetHeight }, full, t);
  place(stage, full, reelRect, 0);
  stage.inert = t < 1; // a background first, something to click once it has settled

  // the headline leaves first, and takes its shade with it
  const gone = soft(clamp(seen / .3));
  root.classList.toggle('moving', seen > 0);
  intro.style.opacity = seen > 0 ? 1 - gone : '';
  intro.style.transform = `translateY(${-gone * pin.offsetHeight * .1}px)`;
  shade.style.opacity = 1 - gone;

  const c = soft(clamp((seen - .76) / .18));
  over.style.opacity = c;
  over.style.visibility = c > .02 ? 'visible' : 'hidden';
  bar.classList.toggle('onfilm', scrollY < hero.offsetHeight * .5);
  bar.classList.toggle('aside', seen > .12 && scrollY < hero.offsetHeight - 80); // never on top of the settled video
}

Promise.race([document.fonts.ready, wait(1500)]).then(() => {
  root.classList.add('ready');
  bar.classList.add('onfilm');
  if (calm) return addEventListener('scroll', () => bar.classList.toggle('onfilm', scrollY < innerHeight - 60), { passive: true });
  last = performance.now();
  drawHero(last);
});

/* ---------- the menu steps aside while you scroll down, and returns when you scroll up ---------- */
let was = 0;
addEventListener('scroll', () => {
  if (Math.abs(scrollY - was) < 6) return;
  bar.classList.toggle('away', scrollY > was && scrollY > innerHeight * .5);
  was = scrollY;
}, { passive: true });

/* ---------- player: the video opens from where it sits on the page ---------- */
const mover = $('.mover'), full = $('.full'), seek = $('#seek');
let film = '', busy = false;
noStalls(full);
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const sourceOf = id => id === REEL ? stage : $(`.shot[data-film=${id}]`);

function run(from, to, ms) {
  const base = rectOf($('.frame'));
  Object.assign(mover.style, { left: base.x + 'px', top: base.y + 'px', width: base.w + 'px', height: base.h + 'px' });
  if (calm) { place(mover, base, to, 0); return Promise.resolve() }
  return new Promise(done => {
    const t0 = performance.now();
    place(mover, base, from, 0);
    requestAnimationFrame(function step(now) {
      const t = clamp((now - t0) / ms);
      place(mover, base, between(from, to, ease(t)), 0);
      t < 1 ? requestAnimationFrame(step) : done();
    });
  });
}

function sourceRect(id) { // the visible part of the video on the page
  if (id === REEL && !calm) return { ...reelRect, y: reelRect.y + rectOf(pin).y };
  return rectOf(sourceOf(id));
}

// while a video is open, its place on the page stays empty, so there is only ever one of it
const lift = id => { for (const k of ORDER) sourceOf(k).style.opacity = k === id ? 0 : '' };

let soundTurn = 0;
function sound(to, ms) { // the sound swells and fades, it never cuts
  const turn = ++soundTurn, from = full.volume, t0 = performance.now();
  return new Promise(done => (function step() {
    if (turn !== soundTurn) return done();
    const t = clamp((performance.now() - t0) / ms);
    full.volume = mix(from, to, t);
    t < 1 ? requestAnimationFrame(step) : done();
  })());
}

function label(id) { // names and texts around the video
  const f = FILMS[id], nxt = ORDER[(ORDER.indexOf(id) + 1) % ORDER.length];
  $('.top h2').textContent = f.name;
  $('.about-film').textContent = f.text;
  $('.next').textContent = 'Next: ' + FILMS[nxt].name;
  $('.next').dataset.next = nxt;
  dlg.style.setProperty('--wash', f.wash);
  $('.snd').hidden = !!f.silent; // the showreel has no sound
}

function show(id, from) { // play a video from its beginning; "from" is the picture showing until then
  film = id;
  const old = still(mover, from);
  full.poster = `media/${id}.jpg`;
  full.src = fileOf(id);
  full.load();
  full.play().catch(() => {}); // asked for within the click itself, or an iPhone plays it without sound
  soundTurn++; full.volume = 0;
  history.replaceState(null, '', '#project-' + id);
  const start = () => {
    if (id !== film || !dlg.open) return old.remove();
    full.play().catch(() => { full.muted = true; full.play().catch(() => {}) });
    sound(1, 850);
    clear(old);
  };
  full.addEventListener('canplay', start, { once: true });
}

async function openFilm(id) {
  if (busy || dlg.open) return;
  busy = true;
  const from = sourceRect(id), v = $('video', sourceOf(id));
  load(v);
  label(id);
  dlg.showModal();
  for (const c of clips) c.pause();
  show(id, v);
  if (light) restOthers(v);
  const flight = run(from, rectOf($('.frame')), 1150);
  lift(id);
  root.style.overflow = 'hidden';
  dlg.classList.add('shown');
  await flight;
  busy = false;
}

async function closeFilm() {
  if (busy) return;
  busy = true;
  sound(0, 900);
  root.style.overflow = '';
  // go back to the video we ended on, not the one we started with
  const src = sourceOf(film), v = $('video', src);
  const r = sourceRect(film);
  if (r.y > innerHeight * .7 || r.y + r.h < innerHeight * .3 || (film === REEL && !calm && seen < 1)) {
    scrollTo({ top: film === REEL ? (calm ? 0 : hero.offsetHeight - pin.offsetHeight) : rectOf(src).y + scrollY - (innerHeight - src.offsetHeight) / 2, behavior: 'instant' });
    if (film === REEL && !calm) { seen = 1; reelRect = finalRect() }
  }
  load(v);
  lift(film);
  drawPage(1); // the page already has the right colour when the player clears
  dlg.classList.remove('shown');
  await run(rectOf($('.frame')), sourceRect(film), 1150);
  // the page picks up at the very same picture, so nothing changes when the player goes
  full.pause();
  if (full.readyState >= 2) await seekTo(v, full.currentTime);
  lift('');
  dlg.close();
  $$('.still', mover).forEach(c => c.remove());
  full.removeAttribute('src'); full.load();
  history.replaceState(null, '', location.pathname + location.search);
  src.classList.add('quiet'); // the keyboard is back at this video, without a frame around it
  src.addEventListener('blur', () => src.classList.remove('quiet'), { once: true });
  src.focus({ preventScroll: true });
  busy = false;
  for (const c of inView) go(c);
}

async function nextFilm() {
  if (busy) return;
  busy = true;
  const id = $('.next').dataset.next;
  dlg.classList.add('turning');
  await sound(0, calm ? 0 : 550);
  lift(id);
  label(id);
  show(id, full);
  dlg.classList.remove('turning');
  busy = false;
}
const toggle = () => full.paused ? full.play() : full.pause();
$$('[data-film]').forEach(b => b.addEventListener('click', () => openFilm(b.dataset.film)));
$('.close').onclick = closeFilm;
$('.next').onclick = nextFilm;
$('.pp').onclick = full.onclick = toggle;
$('.snd').onclick = () => { full.muted = !full.muted };
$('.fs').onclick = () => full.requestFullscreen?.() ?? full.webkitEnterFullscreen?.();
dlg.addEventListener('cancel', e => { e.preventDefault(); closeFilm() });
dlg.addEventListener('keydown', e => {
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle() }
  if (e.target !== seek && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) full.currentTime += e.key === 'ArrowRight' ? 5 : -5;
});
seek.oninput = () => { if (full.duration) full.currentTime = seek.value / 1000 * full.duration };
full.onplay = full.onpause = () => { $('.pp').textContent = full.paused ? 'Play' : 'Pause' };
full.onvolumechange = () => { $('.snd').textContent = full.muted ? 'Unmute' : 'Mute' };
full.ontimeupdate = full.onloadedmetadata = () => {
  const d = full.duration || 0;
  seek.value = d ? full.currentTime / d * 1000 : 0;
  seek.style.setProperty('--at', seek.value / 10 + '%');
  $('.time').textContent = `${clock(full.currentTime)} of ${clock(Math.round(d))}`;
};
addEventListener('resize', () => {
  if (!dlg.open || busy) return;
  const r = rectOf($('.frame'));
  Object.assign(mover.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  place(mover, r, r, 0);
});

// a shared link such as #project-lovable goes to that video
const asked = location.hash.replace('#project-', '');
if (FILMS[asked]) addEventListener('load', () => (asked === REEL ? $('#work') : sourceOf(asked)).scrollIntoView({ block: 'center', behavior: 'instant' }));

/* ---------- contact: copy buttons for people without a mail app ---------- */
async function copy(button, text) {
  const before = button.dataset.label ??= button.textContent;
  let done = true;
  try { await navigator.clipboard.writeText(text) }
  catch {
    const t = Object.assign(document.createElement('textarea'), { value: text });
    t.style.cssText = 'position:fixed;opacity:0';
    document.body.append(t); t.select(); done = document.execCommand('copy'); t.remove(); button.focus({ preventScroll: true });
  }
  button.textContent = done ? 'Copied' : 'Please copy by hand';
  setTimeout(() => { button.textContent = before }, 2400);
}
const address = $('.address').textContent;
$('.copy').onclick = e => copy(e.currentTarget, address);

/* ---------- contact: the project brief becomes an email in the visitor's own mail app ---------- */
const brief = $('.brief');
function briefText() {
  return [...new FormData(brief)].filter(([, v]) => v.trim()).map(([k, v]) => k === 'Project' ? `\nAbout the project\n${v.trim()}\n` : `${k}: ${v.trim()}`).join('\n').trim();
}
brief.onsubmit = e => {
  e.preventDefault();
  const d = new FormData(brief), who = d.get('Company').trim() || d.get('Name').trim();
  location.href = `mailto:${address}?subject=${encodeURIComponent(`${d.get('Needs')} for ${who}`)}&body=${encodeURIComponent(briefText())}`;
  $('.after').textContent = 'No email app opened? Copy the brief and send it from your own email.';
  $('.copy-brief').hidden = false;
};
$('.copy-brief').onclick = e => copy(e.currentTarget, `To: ${address}\n\n${briefText()}`);
