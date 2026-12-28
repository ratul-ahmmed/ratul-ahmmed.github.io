'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const wait = ms => new Promise(r => setTimeout(r, ms));

// links from the first version of this site (#project-lovable) still lead to the right video
const old = location.hash.match(/^#project-(granola|tripadvisor|lovable|briefly)$/);
if (old) location.replace(old[1] + '.html');

/* ---------- menu ---------- */
const bar = $('.bar'), menu = $('.menu'), hero = $('.hero');
const openMenu = on => { bar.classList.toggle('open', on); menu.setAttribute('aria-expanded', on) };
menu.onclick = () => openMenu(!bar.classList.contains('open'));
$$('nav a', bar).forEach(a => a.addEventListener('click', () => openMenu(false)));
addEventListener('keydown', e => { if (e.key === 'Escape' && bar.classList.contains('open')) { openMenu(false); menu.focus() } });
document.addEventListener('pointerdown', e => { if (!bar.contains(e.target)) openMenu(false) });

// it steps aside while you scroll down and returns when you scroll up
let was = scrollY;
function onScroll() {
  bar.classList.toggle('scrolled', scrollY > 20);
  bar.classList.toggle('onhero', !!hero && scrollY < hero.offsetHeight - 60); // white letters over the showreel
  if (Math.abs(scrollY - was) < 6) return;
  bar.classList.toggle('away', scrollY > was && scrollY > 160);
  was = scrollY;
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* ---------- opening: the name clears away softly while you scroll ---------- */
if (hero && !calm) {
  const title = $('.title');
  let gone = 0, last = 0, running = false;
  const step = now => {
    const goal = clamp(scrollY / (hero.offsetHeight * .8)), dt = Math.min(.05, (now - last) / 1000 || .016);
    last = now;
    gone += (goal - gone) * (1 - Math.exp(-dt * 9));
    if (Math.abs(goal - gone) < .0005) gone = goal;
    // only position, size and opacity change: the graphics card does that without repainting anything
    for (const el of $$('.back', hero)) el.style.transform = `scale(${1 + gone * .08})`;
    title.style.transform = `translateY(${gone * 130}px) scale(${1 - gone * .1})`;
    title.style.opacity = clamp(1 - gone * 2.3);
    running = gone !== goal;
    if (running) requestAnimationFrame(step);
  };
  const begin = () => { if (!running) { running = true; last = performance.now(); requestAnimationFrame(step) } };
  addEventListener('scroll', begin, { passive: true });
  begin();
}
Promise.race([document.fonts.ready, wait(1500)]).then(() => root.classList.add('ready'));

/* ---------- things arrive softly, once ---------- */
const arrive = new IntersectionObserver(list => {
  for (const e of list) if (e.isIntersecting) { e.target.classList.add('here'); arrive.unobserve(e.target) }
}, { rootMargin: '0px 0px -8% 0px' });
for (const el of $$('.reveal')) {
  el.style.setProperty('--i', $$(':scope > .reveal', el.parentElement).indexOf(el) % 4);
  arrive.observe(el);
}

/* ---------- the one and only fade: a still of what was showing clears over what comes next ---------- */
function still(v) {
  const c = document.createElement('canvas');
  c.className = `still ${v.className}`;
  c.style.height = v.offsetHeight + 'px';
  c.style.borderRadius = getComputedStyle(v).borderRadius;
  if (v.readyState >= 2) { c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0) }
  else c.style.backgroundImage = `url(${v.poster})`;
  v.after(c);
  return c;
}
async function clear(c) {
  c.offsetWidth;
  c.classList.add('out');
  await wait(calm ? 0 : 850);
  c.remove();
}
const seekTo = (v, s) => new Promise(done => { v.addEventListener('seeked', done, { once: true }); setTimeout(done, 600); v.currentTime = s });
async function again(v) { // from the end back to the beginning
  const c = still(v);
  await seekTo(v, 0);
  v.play().catch(() => {});
  clear(c);
}

/* ---------- every video exists twice: full size, and a light copy (-light.mp4) for small pictures and slow connections ---------- */
const net = navigator.connection;
let light = !!net && (net.saveData || /2g|3g/.test(net.effectiveType || ''));
const fileOf = (id, small) => `media/${id}${light || small ? '-light' : ''}.mp4`;
const clips = $$('video[data-src]'), inView = new Set();

function noStalls(v, id) { // two seconds of waiting, at once or in pieces: go on with the light copy, from the same picture
  let timer = 0, since = 0, lost = 0, first = 0;
  const calmDown = () => { clearTimeout(timer); if (since) lost += performance.now() - since; since = 0 };
  v.addEventListener('waiting', () => { calmDown(); since = performance.now(); timer = setTimeout(() => lighten(v, id), Math.max(150, 2000 - lost)) });
  for (const n of ['playing', 'pause']) v.addEventListener(n, calmDown);
  v.addEventListener('emptied', () => { calmDown(); lost = 0 });
  // not ready to play two seconds after loading began: the connection is slow, so begin with the light copy
  v.addEventListener('loadstart', () => { clearTimeout(first); first = setTimeout(() => document.hidden || lighten(v, id), 2000) });
  v.addEventListener('canplay', () => clearTimeout(first));
}
function lighten(v, id) {
  if (v.paused || v.readyState > 2 || !v.src || v.src.includes('-light')) return;
  light = true;
  restOthers(v);
  const t = v.currentTime, c = still(v);
  v.src = fileOf(id);
  v.currentTime = t;
  v.play().catch(() => {});
  v.addEventListener('playing', () => clear(c), { once: true });
}
function restOthers(v) { // what nobody is watching stops loading, so this one gets the whole connection
  for (const o of clips) if (o !== v && o.src && !inView.has(o)) { o.removeAttribute('src'); o.load() }
}

/* ---------- silent videos on the page: they start when they come into view ---------- */
const playing = () => players.some(p => p.sound && !p.v.paused);
function load(v) {
  if (v.src || calm) return;
  v.preload = 'auto';
  v.src = fileOf(v.dataset.src, !!v.closest('.card')); // the cards are small, the light copy is sharp enough there
  if (v.dataset.from) v.currentTime = +v.dataset.from; // the same frame as its still picture, so nothing jumps
}
function go(v) {
  if (calm) return;
  load(v);
  v.play().catch(() => {});
}
for (const v of clips) {
  v.muted = v.playsInline = true;
  if (!v.loop) v.onended = () => inView.has(v) && again(v);
  noStalls(v, v.dataset.src);
}
function watch(margin, list, fn) {
  const o = new IntersectionObserver(es => { for (const e of es) fn(e.target, e.isIntersecting) }, { rootMargin: margin });
  for (const el of list) o.observe(el);
}
// the next videos load early, but only once those on screen have enough
const next = new Set();
const early = () => {
  if (playing() || ![...inView].every(v => v.readyState > 3)) return;
  const v = [...next].find(v => !v.src);
  if (v) load(v);
};
// one after the other, never several in the same instant: that keeps the scrolling smooth
const line = [];
let moving = false;
function soon(v) {
  if (!line.includes(v)) line.push(v);
  if (!moving) { moving = true; turnOf() }
}
function turnOf() {
  const v = line.shift();
  if (!v) return moving = false;
  if (inView.has(v)) go(v);
  setTimeout(turnOf, 220);
}

/* ---------- player: the showreel on the first page, and each video on its own page ---------- */
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const players = $$('.player').map(box => {
  const v = $('video', box), id = box.dataset.film, seek = $('.seek', box), tap = $('.tap', box), pp = $('.pp', box), snd = $('.snd', box);
  const p = { box, v, sound: false, away: false };
  const silent = id === 'showreel'; // the showreel has no sound
  snd.hidden = silent;
  noStalls(v, id);

  let turn = 0;
  function swell(to, ms) { // the sound swells up, it never cuts in
    const mine = ++turn, from = v.volume, t0 = performance.now();
    (function step() {
      if (mine !== turn) return;
      const t = clamp((performance.now() - t0) / ms);
      v.volume = from + (to - from) * t;
      if (t < 1) requestAnimationFrame(step);
    })();
  }
  function fromStart() { // asked for by the visitor: from the beginning and with sound
    const c = still(v);
    box.classList.remove('idle');
    tap.hidden = true;
    p.sound = true;
    v.muted = false;
    if (v.src) v.currentTime = 0; else v.src = fileOf(id);
    v.volume = 0;
    const started = v.play(); // within the click itself, or an iPhone plays it without sound
    const ready = () => { swell(1, 850); clear(c) };
    v.addEventListener(v.seeking ? 'seeked' : 'playing', ready, { once: true });
    started?.catch(() => { v.removeEventListener('playing', ready); swell(1, 1); clear(c) });
    if (light || !(net && net.downlink >= 10)) restOthers(v);
  }
  const toggle = () => {
    if (box.classList.contains('idle') || !tap.hidden) return fromStart();
    v.paused ? v.play().catch(() => {}) : v.pause();
  };

  $('.start', box)?.addEventListener('click', () => { fromStart(); pp.focus({ preventScroll: true }) });
  tap.onclick = () => { fromStart(); pp.focus({ preventScroll: true }) };
  v.onclick = toggle;
  pp.onclick = () => v.paused ? (tap.hidden ? v.play().catch(() => {}) : fromStart()) : v.pause();
  snd.onclick = () => { if (!tap.hidden) return fromStart(); v.muted = !v.muted };
  $('.fs', box).onclick = () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    box.requestFullscreen ? box.requestFullscreen().catch(() => {}) : v.webkitEnterFullscreen?.();
  };
  document.addEventListener('fullscreenchange', () => { $('.fs', box).textContent = document.fullscreenElement === box ? 'Close' : 'Full screen' });

  const state = () => {
    box.classList.toggle('paused', v.paused);
    pp.textContent = v.paused ? 'Play' : 'Pause';
    snd.textContent = v.muted ? 'Unmute' : 'Mute';
  };
  v.onplay = v.onpause = v.onvolumechange = state;
  v.ontimeupdate = v.onloadedmetadata = () => {
    const d = v.duration || 0;
    seek.value = d ? v.currentTime / d * 1000 : 0;
    seek.style.setProperty('--at', seek.value / 10 + '%');
    seek.setAttribute('aria-valuetext', `${clock(v.currentTime)} of ${clock(Math.round(d))}`);
    $('.time', box).textContent = `${clock(v.currentTime)} of ${clock(Math.round(d))}`;
  };
  v.onended = () => { if (!tap.hidden) again(v) }; // the silent preview goes round, a video with sound stops at its end
  seek.oninput = () => { if (v.duration) v.currentTime = seek.value / 1000 * v.duration };
  seek.onkeydown = e => {
    const by = { ArrowRight: 5, ArrowLeft: -5 }[e.key];
    if (by) { e.preventDefault(); v.currentTime = clamp(v.currentTime + by, 0, v.duration || 0) }
  };

  // the controls leave the picture alone when the mouse rests
  let rest = 0;
  box.addEventListener('pointermove', () => {
    box.classList.remove('resting');
    clearTimeout(rest);
    rest = setTimeout(() => box.classList.add('resting'), 2200);
  });

  if (!box.classList.contains('idle')) { // on its own page the video starts by itself, silent
    tap.textContent = 'Play with sound';
    tap.hidden = false;
    v.muted = true;
    if (calm) v.poster = `media/cover-${id}.jpg`;
    else { v.src = fileOf(id); v.play().catch(() => {}) }
    state();
  }
  // out of sight it waits, and goes on when you come back
  watch('0px', [v], (_, on) => {
    if (!on && !v.paused) { p.away = true; v.pause() }
    else if (on && p.away) { p.away = false; v.play().catch(() => {}) }
  });
  return p;
});

watch('100% 0px', clips, (v, on) => on ? next.add(v) : next.delete(v));
watch('-8% 0px', clips, (v, on) => { if (on) { inView.add(v); soon(v) } });
watch('0px', clips, (v, on) => { if (!on) { inView.delete(v); v.pause() } });
// a browser may pause silent videos to save power: pick them up again
setInterval(() => { early(); if (!document.hidden) for (const v of inView) if (v.paused && !v.seeking) v.ended ? again(v) : soon(v) }, 700);

/* ---------- a pink dot follows the mouse ---------- */
if (!calm && matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const dot = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'dot' }));
  let x = 0, y = 0, tx = 0, ty = 0, last = 0, running = false;
  const step = now => {
    const k = 1 - Math.exp(-Math.min(.05, (now - last) / 1000) * 16);
    last = now;
    x += (tx - x) * k; y += (ty - y) * k;
    dot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    running = Math.abs(tx - x) + Math.abs(ty - y) > .2;
    if (running) requestAnimationFrame(step);
  };
  addEventListener('pointermove', e => {
    tx = e.clientX; ty = e.clientY;
    if (!dot.classList.contains('on')) { x = tx; y = ty; dot.classList.add('on') }
    dot.classList.toggle('over', !!e.target.closest?.('a, button, summary, input, select, textarea, label'));
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(step) }
  }, { passive: true });
  root.addEventListener('pointerleave', () => dot.classList.remove('on'));
}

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

/* ---------- contact: the project brief becomes an email in the visitor's own mail app ---------- */
const brief = $('.brief');
if (brief) {
  const address = $('.address').textContent;
  $('.copy').onclick = e => copy(e.currentTarget, address);
  const text = () => [...new FormData(brief)].filter(([, v]) => v.trim()).map(([k, v]) => k === 'Project' ? `\nAbout the project\n${v.trim()}\n` : `${k}: ${v.trim()}`).join('\n').trim();
  brief.onsubmit = e => {
    e.preventDefault();
    const d = new FormData(brief), who = d.get('Company').trim() || d.get('Name').trim();
    location.href = `mailto:${address}?subject=${encodeURIComponent(`${d.get('Needs')} for ${who}`)}&body=${encodeURIComponent(text())}`;
    $('.after').textContent = 'No email app opened? Copy the brief and send it from your own email.';
    $('.copy-brief').hidden = false;
  };
  $('.copy-brief').onclick = e => copy(e.currentTarget, `To: ${address}\n\n${text()}`);
}
