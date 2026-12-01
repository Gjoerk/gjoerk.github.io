import { grainient } from "./grainient.js";
import { optionWheel } from "./wheel.js";
import { reflectiveCard } from "./reflective.js";
import { beams } from "./beams.js";
import { gradientWaves } from "./waves.js";
import { topography } from "./topography.js";
import { metallicPaint } from "./metallic.js";

const root = document.documentElement;
const still = root.classList.contains("still");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the seven accents
const A = { flare: "#ff2d6f", ember: "#ff5a1f", solar: "#ffd60a", volt: "#c6ff1a", mint: "#2bf5a8", aqua: "#00d4ff", violet: "#6f4cff" };

// ---------------- content ----------------
const PROJECTS = [
  { id: "kingsfall", name: "Kingsfall", accent: A.solar, kind: "Strategy game · in progress", line: "Medieval real-time strategy with friends: gather, build, raise an army and protect your king.", href: "/kingsfall/", cta: "Play Kingsfall", pos: "40% 35%", keys: "rts medieval multiplayer browser game castle" },
  { id: "deepstem", name: "DeepStem", accent: A.aqua, kind: "VST3 plug-in · free beta", line: "Splits any song into vocals, drums, bass and other, right inside your DAW.", href: "/deepstem/", cta: "Get DeepStem", pos: "50% 25%", keys: "music audio stems vocals daw windows mac plugin" },
  { id: "tastecherry", name: "tastecherry", accent: A.flare, kind: "Web studio · open for work", line: "Websites with taste, at fixed prices. AI builds the first draft; I do the part it can't.", href: "/tastecherry/", cta: "Visit tastecherry", pos: "50% 30%", keys: "website design studio hire" },
  { id: "chess", name: "Chess Companion", accent: A.violet, on: "#fff", kind: "Web app", line: "Grade your games move by move, solve rated puzzles and drill your openings.", href: "/chess/", cta: "Open Chess Companion", pos: "50% 40%", keys: "chess puzzles openings analysis" },
  { id: "nyon", name: "nyon.space", accent: A.volt, kind: "Arcade game", line: "Neon Core: turn your shield around the core and hold off anomalies, swarms and bosses.", href: "https://nyon.space", cta: "Play nyon.space", pos: "50% 45%", ext: true, keys: "neon core arcade shield game" },
  { id: "minecrawler", name: "Minecrawler", accent: A.ember, kind: "Browser game", line: "A roguelike Minesweeper: ten floors of mines, items and relics, in a Windows 95 window.", href: "/minecrawler/", cta: "Play Minecrawler", pos: "50% 40%", keys: "minesweeper roguelike windows 95 game" },
];
const ELSEWHERE = [
  { id: "soundcloud", name: "SoundCloud", accent: A.ember, kind: "Music", href: "https://soundcloud.com/swrz", ext: true, keys: "music swrz songs" },
  { id: "makerworld", name: "MakerWorld", accent: A.mint, kind: "3D prints", href: "https://makerworld.com/en/@gjoerk", ext: true, keys: "3d print models gjoerk" },
];
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg>';

// ---------------- projects: one screen, one reflective card each ----------------
const main = document.querySelector("main");
const wall = document.createElement("section");
wall.className = "wall"; wall.id = "projects"; wall.setAttribute("aria-label", "Projects");
wall.innerHTML = `<div class="rays" id="beams" aria-hidden="true"></div><div class="cards" id="cards"></div>`;
main.append(wall);
const cardsEl = wall.querySelector("#cards");
PROJECTS.forEach((p) => {
  const a = document.createElement("a");
  a.className = "card"; a.id = "card-" + p.id; a.href = p.href; a.dataset.id = p.id;
  if (p.ext) { a.target = "_blank"; a.rel = "noopener"; }
  a.style.setProperty("--a", p.accent);
  a.setAttribute("aria-label", `${p.name}, ${p.kind}`);
  const url = p.ext ? p.href.replace(/^https?:\/\//, "") : "gabrielschwarz.com/" + p.href.replace(/^\//, "").replace(/\/$/, "");
  a.innerHTML = `<div class="reflective-card__body">
      <canvas class="reflective-card__canvas" aria-hidden="true"></canvas>
      <div class="reflective-card__content">
        <div class="reflective-card__header"><span class="reflective-card__status">${p.kind}</span></div>
        <div class="reflective-card__identity"><h3 class="reflective-card__name">${p.name}</h3><span class="reflective-card__value">${url}</span></div>
      </div>
      <span class="reflective-card__rim"></span>
    </div>`;
  a.style.setProperty("--rc-status", p.accent);
  cardsEl.append(a);
});
const cards = [...cardsEl.children];
// the cards start (and play their arrival) when the section comes into view
let cardFx = [];
new IntersectionObserver((es, obs) => {
  if (!es.some((e) => e.isIntersecting)) return;
  obs.disconnect();
  // the screenshot only lives in the metal, as its reflection
  cardFx = cards.map((c, k) => { const img = new Image(); img.src = `/img/projects/${PROJECTS[k].id}.webp`; return reflectiveCard(c, { image: img, tint: PROJECTS[k].accent, grayscale: 1, blurStrength: 6, radius: 22, glare: 0.6 }); });
  // soft light beams behind the cards, kept faint
  beams(document.getElementById("beams"), { color: "#d9d9d4", beamWidth: 150, rotation: 28, speed: still ? 0 : 0.5, glow: 0.35, brightness: 0.9, fillLight: 0.15, grain: 0.25, opacity: 0.24, mouseInteraction: false, intro: !still, paused: still });
}, { threshold: 0.2 }).observe(wall);

// reorder by dragging (mouse and pen): the card follows the pointer, the others make room.
// The grid's slots are measured once when the drag starts (layout positions, so running
// animations can't confuse them); the card moves to whichever slot its centre is nearest.
let dragged = false;
const centre = (c) => ({ x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 });
function moveCard(card, to) {
  const others = [...cardsEl.children].filter((c) => c !== card);
  const box = cardsEl.getBoundingClientRect();
  // where every other card is on screen right now, mid-animation included
  const before = new Map(others.map((c) => { const r = c.getBoundingClientRect(); return [c, { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top }]; }));
  others.forEach((c) => c.getAnimations().forEach((a) => a.id === "make-room" && a.cancel()));
  cardsEl.insertBefore(card, others[to] || null);
  if (!still) others.forEach((c) => {
    const a = before.get(c), b = centre(c), dx = a.x - b.x, dy = a.y - b.y;
    if (Math.abs(dx) + Math.abs(dy) > 1) c.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], { id: "make-room", duration: 420, easing: "cubic-bezier(.3, 1.25, .5, 1)" });
  });
  syncOrder();
}
cardsEl.addEventListener("dragstart", (e) => e.preventDefault());
cardsEl.addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".card");
  if (!card || e.pointerType === "touch" || e.button !== 0 || phone.matches) return;
  const sx = e.clientX, sy = e.clientY, home = centre(card);
  const slots = [...cardsEl.children].map(centre);
  let moving = false, ev0 = e;
  // the card's centre stays under the same spot of the pointer, wherever its slot is now
  const place = (ev) => { const now = centre(card); card.style.transform = `translate(${home.x + ev.clientX - sx - now.x}px, ${home.y + ev.clientY - sy - now.y}px) scale(1.04)`; };
  const move = (ev) => {
    ev0 = ev;
    if (!moving) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      moving = true; dragged = true; highlight(null); card.classList.add("dragging"); document.body.classList.add("is-dragging");
    }
    const cx = home.x + ev.clientX - sx, cy = home.y + ev.clientY - sy;
    const from = [...cardsEl.children].indexOf(card);
    const dist = slots.map((s) => Math.hypot(s.x - cx, s.y - cy));
    const to = dist.indexOf(Math.min(...dist));
    // a little hysteresis, so the cards don't flicker on a border between two slots
    if (to !== from && dist[to] < dist[from] - 14) moveCard(card, to);
    place(ev);
  };
  const up = () => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    if (!moving) return;
    const from = card.style.transform;
    card.style.transform = ""; card.classList.remove("dragging"); document.body.classList.remove("is-dragging");
    if (!still) card.animate([{ transform: from }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3, 1.25, .5, 1)" });
    here = card.dataset.id; sync(true);
    setTimeout(() => { dragged = false; }, 0);
  };
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
});
// a drag is not a click
cardsEl.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);

// a picked card grows and glows; the others step back
let lit = null;
function highlight(id) {
  lit = id;
  cards.forEach((c) => { c.classList.toggle("lit", c.dataset.id === id); c.classList.toggle("back", !!id && c.dataset.id !== id); });
  const k = cards.findIndex((c) => c.dataset.id === id);
  if (k >= 0) cardFx[PROJECTS.findIndex((p) => p.id === id)]?.glint(true);
}
wall.addEventListener("pointerdown", (e) => { if (lit && !e.target.closest(".card.lit")) highlight(null); });

// ---------------- elsewhere: one screen each, the whole screen is the link ----------------
const bands = ELSEWHERE.map((e) => {
  const a = document.createElement("a");
  a.className = "band band--" + e.id; a.id = e.id; a.href = e.href; a.target = "_blank"; a.rel = "noopener";
  a.innerHTML = `<div class="band__bg" aria-hidden="true"></div><span class="band__line">find me on ${e.name.toLowerCase()}</span>`;
  main.append(a);
  return a;
});
// both screens share one colour that drifts slowly through the accents, so they stay a pair
const DRIFT = [A.violet, A.aqua, A.mint, A.volt, A.solar, A.ember, A.flare];
const STEP = 7000;   // ms per accent
const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
const hex = (c) => "#" + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
function drift(now) {
  const f = (still ? 0 : now / STEP) % DRIFT.length, i = Math.floor(f), t = f - i;
  const e = t * t * (3 - 2 * t);   // linger on each accent, glide between them
  return mix(rgb(DRIFT[i]), rgb(DRIFT[(i + 1) % DRIFT.length]), e);
}
const shades = (c) => ({ horizon: mix(c, rgb("#141517"), 0.5), wave: c, crest: mix(c, [1, 1, 1], 0.7) });
const BAND_FX = {
  soundcloud: (el) => gradientWaves(el, { ...Object.fromEntries(Object.entries(shades(drift(performance.now()))).map(([k, v]) => [k + "Color", hex(v)])), backgroundColor: "#141517", speed: still ? 0 : 0.3, amplitude: 2.2, brightness: 0.85, grain: 0, sheen: 0.2, intro: !still, paused: still, mouseStrength: 0.4 }),
  makerworld: (el) => topography(el, { color: hex(drift(performance.now())), lineCount: 26, lineWidth: 1.1, elevation: 1.1, speed: still ? 0 : 0.18, glow: 0.45, brightness: 0.85, fog: 0.45, depthOfField: 0.35, mouseStrength: 0.5, clickEffect: "pulse", intro: !still }),
};
const bandFx = {}, onScreen = new Set();
bands.forEach((b) => new IntersectionObserver((es) => {
  const e = es[es.length - 1];
  if (e.isIntersecting) { onScreen.add(b.id); if (!bandFx[b.id]) bandFx[b.id] = BAND_FX[b.id](b.querySelector(".band__bg")); tint(); }
  else onScreen.delete(b.id);
}, { rootMargin: "25% 0px" }).observe(b));
let tinting = 0;
function tint() {
  if (still || tinting || !onScreen.size) return;
  tinting = requestAnimationFrame(() => {
    tinting = 0;
    const c = drift(performance.now());
    if (onScreen.has("soundcloud")) bandFx.soundcloud?.set(shades(c));
    if (onScreen.has("makerworld")) bandFx.makerworld?.set({ color: hex(c) });
    tint();
  });
}

const foot = document.createElement("footer");
foot.innerHTML = `<span style="display:inline-flex;align-items:center;min-height:44px">© ${new Date().getFullYear()} Gabriel Schwarz</span>`;
document.body.append(foot);

let IDS = ["home", ...PROJECTS.map((p) => p.id), ...ELSEWHERE.map((e) => e.id)];

// ---------------- every load starts on the home screen ----------------
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (location.hash) history.replaceState(null, "", location.pathname + location.search);
scrollTo(0, 0);

// ---------------- film grain over the whole site ----------------
{
  const c = document.createElement("canvas"); c.width = c.height = 192;
  const g = c.getContext("2d"), d = g.createImageData(192, 192);
  for (let k = 0; k < d.data.length; k += 4) { const v = Math.random() * 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255; }
  g.putImageData(d, 0, 0);
  const grain = document.createElement("div"); grain.className = "grain"; grain.setAttribute("aria-hidden", "true");
  grain.style.backgroundImage = `url(${c.toDataURL()})`;
  document.body.append(grain);
}

// ---------------- hero gradient ----------------
let field = null;
const startField = () => {
  if (field) return;
  field = grainient(document.getElementById("field"), {
    // graphite holds the middle where the line sits; the spectrum blooms in from the far corner
    colors: innerWidth > innerHeight
      ? ["#141517", "#16171a", "#18191d", "#1c1c24", "#2b2450", A.violet, A.aqua, A.mint]
      : ["#141517", "#17181b", "#1d1c26", "#2b2450", A.violet, A.aqua, A.mint],   // tall screens: the bloom rises from the bottom
    type: "linear", angle: innerWidth > innerHeight ? 140 : 170, flow: 1, softness: 1, silk: 0.3, grainAmount: 0, contrast: 0.95, saturation: 0.85, intro: !still,
  });
};

// ---------------- the logo: big in the middle for the intro, then small in the top-left corner ----------------
// It is rendered at its big size and scaled down into the corner, so it stays sharp in both places.
const logoMark = document.getElementById("mark");
const FILL = 0.86, RATIO = 2.27;   // share of its box the logo fills (metallicPaint scale), the logo's aspect ratio
function placeLogo() {
  const W = innerWidth, H = innerHeight, small = W < 760;
  const big = Math.min(W * (small ? 0.64 : 0.3), H * 0.5, 440) / FILL;          // box width while centred
  const seen = small ? 56 : Math.round(Math.max(60, Math.min(84, W * 0.048)));  // visible width in the corner
  const gap = small ? 18 : Math.round(Math.max(20, Math.min(32, W * 0.02)));    // same distance from the left and the top edge
  const k = seen / (big * FILL), inset = (big * (1 - FILL)) / 2;
  const s = logoMark.style;
  s.setProperty("--mark-w", big + "px");
  s.setProperty("--k", k);
  s.setProperty("--tx", gap - k * inset + "px");
  s.setProperty("--ty", gap - (k * inset) / RATIO + "px");
  s.setProperty("--cx", (W - big) / 2 + "px");
  s.setProperty("--cy", (H - big / RATIO) / 2 + "px");
}
placeLogo();
addEventListener("resize", placeLogo);
function showLogo() { if (!logoMark.dataset.on) { logoMark.dataset.on = 1; metallicPaint(logoMark.querySelector(".chrome"), { imageSrc: "/logo.png", color: "#ffffff", scale: FILL, mouseTilt: 1, speed: 0.6, density: 2, distortion: 0.07, dispersion: 0.3, intro: !still }); } }

// ---------------- the site appears ----------------
function showSite() {
  showLogo(); startField();
  root.classList.remove("intro", "logo-in");
  root.classList.add("ready");
}
async function intro() {
  // the hero background fades in slowly; the chrome logo rises in the middle and leans toward the pointer,
  // then glides into the top-left corner while the rest of the site appears
  showLogo(); startField();
  requestAnimationFrame(() => root.classList.add("field-in"));
  await wait(150);
  root.classList.add("logo-in");   // the chrome pours in (about 1.6 s)
  await wait(1850);
  root.classList.remove("intro", "logo-in");
  await wait(420);
  showSite();
}
if (root.classList.contains("intro")) intro();
else showSite();

// ---------------- search ----------------
const panel = document.getElementById("search"), q = document.getElementById("q"), results = document.getElementById("results");
const INDEX = [
  ...PROJECTS.map((p) => ({ ...p, go: "#" + p.id, hint: p.kind.split(" · ")[0] })),
  ...ELSEWHERE.map((e) => ({ ...e, ext: false, go: "#" + e.id, hint: e.kind })),
];
let hits = [], cursor = 0;
function render() {
  const term = q.value.trim().toLowerCase();
  hits = INDEX.filter((x) => !term || [x.name, x.kind, x.line || "", x.keys].join(" ").toLowerCase().includes(term));
  cursor = Math.min(cursor, Math.max(hits.length - 1, 0));
  results.innerHTML = hits.length
    ? hits.map((x, i) => `<li><a href="${x.go}" role="option" aria-selected="${i === cursor}" data-i="${i}" style="--a:${x.accent}"${x.ext ? ' target="_blank" rel="noopener"' : ""}><i></i><b>${x.name}</b><small>${x.hint}</small></a></li>`).join("")
    : `<li class="none">Nothing called “${q.value.trim()}” here.</li>`;
}
function openSearch() {
  if (!panel.hidden) return;
  panel.hidden = false;
  q.value = ""; cursor = 0; render(); q.focus({ preventScroll: true });
}
function closeSearch() {
  if (panel.hidden) return;
  panel.hidden = true;
}
q.addEventListener("input", () => { cursor = 0; render(); });
q.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); cursor = (cursor + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % Math.max(hits.length, 1); render(); }
  if (e.key === "Enter" && hits[cursor]) { e.preventDefault(); results.querySelector(`[data-i="${cursor}"]`).click(); }
});
results.addEventListener("click", (e) => {
  const a = e.target.closest("a"); if (!a) return;
  const hit = hits[+a.dataset.i]; closeSearch();
  if (!hit.ext) { e.preventDefault(); goTo(IDS.indexOf(hit.id)); }
});
addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSearch();
  if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && document.activeElement === document.body)) { e.preventDefault(); openSearch(); }
});
addEventListener("pointerdown", (e) => { if (!panel.hidden && !panel.contains(e.target)) closeSearch(); });

// ---------------- navigation wheel ----------------
const nav = document.getElementById("nav");
const ITEM = Object.fromEntries([{ id: "home", name: "home", accent: "#f2f2f0" }, ...PROJECTS, ...ELSEWHERE].map((x) => [x.id, { label: x.name.toLowerCase(), accent: x.accent }]));
let LABELS = IDS.map((id) => ITEM[id].label), ACCENTS = IDS.map((id) => ITEM[id].accent);
const phone = matchMedia("(max-width: 760px)");
const dots = document.getElementById("dots");
const paintDots = () => { dots.innerHTML = ACCENTS.map((c) => `<i style="--c:${c}"></i>`).join(""); };
paintDots();
// the wheel lists the projects in the order the cards are in
function syncOrder() {
  const was = IDS[wheel.index];
  IDS = ["home", ...[...cardsEl.children].map((c) => c.dataset.id), ...ELSEWHERE.map((e) => e.id)];
  LABELS = IDS.map((id) => ITEM[id].label); ACCENTS = IDS.map((id) => ITEM[id].accent);
  wheel.setItems(LABELS); paintDots();
  show(IDS.indexOf(cardsEl.querySelector(".dragging")?.dataset.id ?? was));
}
let busy = false;                 // the reader has the wheel in hand: the page doesn't steer it
let lockSync = false, unlock = 0, fold = 0, back = 0;
const wheel = optionWheel(document.getElementById("wheel"), {
  items: LABELS, defaultSelected: 0, label: "Sections",
  textColor: "#8e8e8a", activeColor: ACCENTS[0], fontSize: 1.05, spacing: 1.7, tilt: phone.matches ? 2.5 : 7, blur: phone.matches ? 0.5 : 1.4, fade: phone.matches ? 0.11 : 0.2, minOpacity: phone.matches ? 0.25 : 0.12, inset: phone.matches ? 34 : 26, smoothing: 180,
  onChange: (i) => wheel && wheel.setActiveColor(ACCENTS[i]),   // turning the wheel only browses
  onPick: (i) => goTo(i, true),                                  // a click, tap or Enter opens the section
});
function mark(i) {
  wheel.setActiveColor(ACCENTS[i]);
  [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
}
function show(i) { if (i !== wheel.index) wheel.select(i, { silent: true }); mark(i); }

function goTo(i, fromWheel) {
  if (i < 0) return;
  if (!fromWheel) wheel.select(i, { silent: true });
  mark(i);
  lockSync = true; clearTimeout(unlock); unlock = setTimeout(() => { lockSync = false; }, 1000);
  if (phone.matches) setTimeout(closeWheel, 380);
  const behavior = still ? "auto" : "smooth", id = IDS[i];
  if (i === 0) { highlight(null); scrollTo({ top: 0, behavior }); return; }
  const band = bands.find((b) => b.id === id);
  if (band) { highlight(null); band.scrollIntoView({ behavior, block: "start" }); return; }
  wall.scrollIntoView({ behavior, block: "start" });
  highlight(id);
  const card = document.getElementById("card-" + id);
  if (phone.matches) cardsEl.scrollTo({ left: card.offsetLeft - (cardsEl.clientWidth - card.offsetWidth) / 2, behavior });
}

// phone: a tap on the dots opens the wheel; it stays open while it's being touched,
// folds after a pick, a tap elsewhere or a few quiet seconds
function openWheel() { nav.classList.add("is-active"); busy = true; holdOpen(); }
function holdOpen() { clearTimeout(fold); fold = setTimeout(closeWheel, phone.matches ? 3200 : 1200); }
function closeWheel() {
  clearTimeout(fold);
  if (!nav.classList.contains("is-active")) return;
  nav.classList.remove("is-active"); busy = false; sync(true);
}
nav.addEventListener("pointerdown", (e) => {
  if (phone.matches && !nav.classList.contains("is-active")) { e.preventDefault(); openWheel(); return; }
  if (nav.classList.contains("is-active") || e.pointerType !== "mouse") { nav.classList.add("is-active"); busy = true; holdOpen(); }
});
nav.addEventListener("pointermove", () => { if (nav.classList.contains("is-active")) holdOpen(); });
nav.addEventListener("wheel", () => { if (nav.classList.contains("is-active")) holdOpen(); }, { passive: true });
addEventListener("pointerdown", (e) => { if (nav.classList.contains("is-active") && !nav.contains(e.target)) closeWheel(); }, true);

// mouse: while the pointer is on the wheel it's the reader's; browsed but not picked,
// it drifts back to what's on screen a moment after the pointer leaves
nav.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { busy = true; clearTimeout(back); } });
nav.addEventListener("pointerleave", (e) => {
  if (e.pointerType !== "mouse") return;
  clearTimeout(back); back = setTimeout(() => { busy = false; lockSync = false; nav.classList.remove("is-active"); sync(true); }, 1400);
});
nav.addEventListener("focusin", () => { busy = true; });
nav.addEventListener("focusout", () => { busy = false; });

// the card the wheel points at: the one under the mouse, the one picked, or (phone) the one in the middle of the carousel
let here = null;
cards.forEach((c) => c.addEventListener("pointerenter", (e) => {
  if (e.pointerType !== "mouse" || cardsEl.querySelector(".dragging")) return;
  here = c.dataset.id;
  if (lit && lit !== here) highlight(null);
  lockSync = false; sync();
}));
const centred = () => {
  const mid = cardsEl.scrollLeft + cardsEl.clientWidth / 2;
  let best = cards[0], d = Infinity;
  for (const c of cards) { const m = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (m < d) { d = m; best = c; } }
  return best.dataset.id;
};
cardsEl.addEventListener("scroll", () => requestAnimationFrame(() => { if (!phone.matches) return; here = centred(); if (lit && lit !== here && !lockSync) highlight(null); sync(); }), { passive: true });

// the screen in the middle of the viewport drives the wheel
function current() {
  const mid = innerHeight / 2;
  for (const b of [...bands].reverse()) if (b.getBoundingClientRect().top <= mid) return IDS.indexOf(b.id);
  if (wall.getBoundingClientRect().top <= mid) return IDS.indexOf(lit || here || cardsEl.firstElementChild.dataset.id);
  return 0;
}
function sync(force) {
  if (busy || (lockSync && !force)) return;
  const i = current();
  if (i !== wheel.index || force) show(i);
}
addEventListener("scroll", () => requestAnimationFrame(() => sync()), { passive: true });
mark(0);
