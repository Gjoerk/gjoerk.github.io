import { grainient } from "./grainient.js?v=202612181308";
import { optionWheel } from "./wheel.js?v=202612181308";
import { filmGrain } from "./grain.js?v=202612181308";
import { drum } from "./drum.js?v=202612181308";
import { metallicPaint } from "./metallic.js?v=202612181308";
import { vinyl } from "./vinyl.js?v=202612181308";
import { flexy } from "./flexy.js?v=202612181308";

const root = document.documentElement;
const still = root.classList.contains("still");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the seven accents
const A = { flare: "#ff2d6f", ember: "#ff5a1f", solar: "#ffd60a", volt: "#c6ff1a", mint: "#2bf5a8", aqua: "#00d4ff", violet: "#6f4cff" };

// ---------------- content ----------------
const PROJECTS = [
  { id: "kingsfall", print: { name: ["Kingsfall."], nameSize: 36, sub: ["medieval real-time", "strategy game"], claim: "in progress", spec: ["multiplayer", "in the browser"], fine: ["gather, build, raise an army and", "protect your king. play with friends."] }, name: "Kingsfall", accent: A.solar, kind: "Strategy game · in progress", line: "Medieval real-time strategy with friends: gather, build, raise an army and protect your king.", href: "/kingsfall/", cta: "Play Kingsfall", pos: "40% 35%", keys: "rts medieval multiplayer browser game castle" },
  { id: "deepstem", print: { name: ["DeepStem."], nameSize: 36, sub: ["vst3 plug-in", "stem splitter"], claim: "free beta", spec: ["vocals · drums", "bass · other"], fine: ["splits any song into four stems,", "right inside your daw."] }, name: "DeepStem", accent: A.aqua, kind: "VST3 plug-in · free beta", line: "Splits any song into vocals, drums, bass and other, right inside your DAW.", href: "/deepstem/", cta: "Get DeepStem", pos: "50% 25%", keys: "music audio stems vocals daw windows mac plugin" },
  { id: "tastecherry", print: { name: ["tastecherry."], nameSize: 34, sub: ["web studio", "websites with taste"], claim: "open for work", spec: ["fixed prices", "design · build · launch"], fine: ["ai builds the first draft;", "i do the part it can't."] }, name: "tastecherry", accent: A.flare, kind: "Web studio · open for work", line: "Websites with taste, at fixed prices. AI builds the first draft; I do the part it can't.", href: "/tastecherry/", cta: "Visit tastecherry", pos: "50% 30%", keys: "website design studio hire" },
  { id: "chess", print: { name: ["Chess", "Companion."], nameSize: 26, sub: ["web app", "for chess players"], claim: "free to use", spec: ["analysis · puzzles", "openings"], fine: ["grade your games move by move,", "solve rated puzzles, drill openings."] }, name: "Chess Companion", accent: A.violet, on: "#fff", kind: "Web app", line: "Grade your games move by move, solve rated puzzles and drill your openings.", href: "/chess/", cta: "Open Chess Companion", pos: "50% 40%", keys: "chess puzzles openings analysis" },
  { id: "nyon", print: { name: ["nyon.space"], nameSize: 34, sub: ["arcade game", "neon core"], claim: "play free", spec: ["shield · core", "swarms · bosses"], fine: ["turn your shield around the core", "and hold off what comes."] }, name: "nyon.space", accent: A.volt, kind: "Arcade game", line: "Neon Core: turn your shield around the core and hold off anomalies, swarms and bosses.", href: "https://nyon.space", cta: "Play nyon.space", pos: "50% 45%", ext: true, keys: "neon core arcade shield game" },
  { id: "minecrawler", print: { name: ["Minecrawler."], nameSize: 33, sub: ["roguelike", "minesweeper"], claim: "browser game", spec: ["ten floors", "items · relics"], fine: ["mines, items and relics,", "in a windows 95 window."] }, name: "Minecrawler", accent: A.ember, kind: "Browser game", line: "A roguelike Minesweeper: ten floors of mines, items and relics, in a Windows 95 window.", href: "/minecrawler/", cta: "Play Minecrawler", pos: "50% 40%", keys: "minesweeper roguelike windows 95 game" },
];
const ELSEWHERE = [
  { id: "soundcloud", name: "SoundCloud", accent: A.ember, kind: "Music", href: "https://soundcloud.com/swrz", ext: true, keys: "music swrz songs" },
  { id: "makerworld", name: "MakerWorld", accent: A.mint, kind: "3D prints", href: "https://makerworld.com/en/@gjoerk", ext: true, keys: "3d print models gjoerk" },
];
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg>';

// ---------------- projects: one screen, one vacuum-sealed chrome sachet each ----------------
const main = document.querySelector("main");
const wall = document.createElement("section");
wall.className = "wall"; wall.id = "projects"; wall.setAttribute("aria-label", "Projects");
wall.innerHTML = `<div class="view-toggle" role="group" aria-label="Card layout"><button type="button" data-view="grid" aria-label="Grid" title="Grid"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="2.5" width="6.5" height="6.5" rx="1.6"/><rect x="11" y="2.5" width="6.5" height="6.5" rx="1.6"/><rect x="2.5" y="11" width="6.5" height="6.5" rx="1.6"/><rect x="11" y="11" width="6.5" height="6.5" rx="1.6"/></svg></button><button type="button" data-view="drum" aria-label="Carousel" title="Carousel"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6.5" y="3" width="7" height="14" rx="1.6"/><path d="M4 5.2 1.8 6v8l2.2.8M16 5.2l2.2.8v8l-2.2.8"/></svg></button></div><div class="cards" id="cards" tabindex="-1"></div>`;
main.append(wall);
// the same film grain as on the soundcloud screen, once the section comes near
{ const bg = Object.assign(document.createElement("div"), { className: "wall__bg" }); bg.setAttribute("aria-hidden", "true"); wall.prepend(bg);
  new IntersectionObserver((es, obs) => { if (es.some((e) => e.isIntersecting)) { obs.disconnect(); addGrain(bg, "dark"); } }, { rootMargin: "25% 0px" }).observe(wall); }
const cardsEl = wall.querySelector("#cards");
PROJECTS.forEach((p) => {
  const a = document.createElement("a");
  a.className = "card"; a.id = "card-" + p.id; a.href = p.href; a.dataset.id = p.id;
  if (p.ext) { a.target = "_blank"; a.rel = "noopener"; }
  a.setAttribute("aria-label", `${p.name}, ${p.kind}`);
  // until its pouch is ready the card shows a plain silver placeholder with the name
  a.innerHTML = `<span class="card__ph" aria-hidden="true"><b>${p.print.name.join(" ")}</b>${p.print.sub.join(" ")}</span><span class="card__shine" aria-hidden="true"></span><span class="card__shadow" aria-hidden="true"></span>`;
  cardsEl.append(a);
});
const cards = [...cardsEl.children];
// the cards start (and play their arrival) when the section comes into view
let pouchFx = null, drumFx = null, front = null;
let hovered = null;
function paintCards() {}   // (the chrome cards used to take the day's colour; the pouches keep their print)
// the pouches (and three.js) load when the section is about to come into view
new IntersectionObserver((es, obs) => {
  if (!es.some((e) => e.isIntersecting)) return;
  obs.disconnect();
  import("./pouch.js?v=202612181308").then(({ mountPouches }) => mountPouches({
    cards, projects: PROJECTS, still,
    // in the carousel only the card at the front can be torn open
    tearAllowed: (a) => !drumFx || a.classList.contains("is-front"),
  })).then((fx) => { pouchFx = fx; fx.relief(drumFx ? 2.6 : 1.35); drumFx?.layout(); }).catch(() => cards.forEach((c) => c.classList.add("is-plain")));
}, { rootMargin: "60% 0px" }).observe(wall);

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
  if (!card || e.pointerType === "touch" || e.button !== 0 || phone.matches || drumFx) return;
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
  paintCards();
}
wall.addEventListener("pointerdown", (e) => { if (lit && !e.target.closest(".card.lit")) highlight(null); });

// ---------------- elsewhere: one screen each, the whole screen is the link ----------------
const bands = ELSEWHERE.map((e) => {
  // soundcloud: the screen holds one chrome record, and the record is the link
  if (e.id === "soundcloud") {
    const s = document.createElement("section");
    s.className = "band band--soundcloud"; s.id = e.id; s.setAttribute("aria-label", "Music on SoundCloud");
    s.innerHTML = `<div class="band__bg" aria-hidden="true"></div>`;
    main.append(s);
    vinyl(s, { href: e.href });
    return s;
  }
  // makerworld: a chrome flexy ring to grab, stretch and throw; a click on it is the link
  if (e.id === "makerworld") {
    const s = document.createElement("section");
    s.className = "band band--makerworld"; s.id = e.id; s.setAttribute("aria-label", "3D prints on MakerWorld");
    s.innerHTML = `<div class="band__bg" aria-hidden="true"></div>`;
    main.append(s);
    return s;
  }
  const a = document.createElement("a");
  a.className = "band band--" + e.id; a.id = e.id; a.href = e.href; a.target = "_blank"; a.rel = "noopener";
  a.innerHTML = `<div class="band__bg" aria-hidden="true"></div><span class="band__line">find me on ${e.name.toLowerCase()}</span>`;
  main.append(a);
  return a;
});
const BAND_FX = {
  soundcloud: () => null,
  makerworld: (el) => flexy(el.parentElement, { href: ELSEWHERE.find((e) => e.id === "makerworld").href, src: "/models/flexy-ring.bin" }),
};
const bandFx = {};
bands.forEach((b) => new IntersectionObserver((es, obs) => {
  if (!es.some((e) => e.isIntersecting)) return;
  obs.disconnect();
  const bg = b.querySelector(".band__bg");
  bandFx[b.id] = BAND_FX[b.id](bg); addGrain(bg, "dark");
}, { rootMargin: "25% 0px" }).observe(b));

// the copyright sits on the last screen; there is no footer
const copy = document.createElement("p");
copy.className = "copy"; copy.textContent = `© ${new Date().getFullYear()} Gabriel Schwarz`;
main.append(copy);

let IDS = ["home", ...PROJECTS.map((p) => p.id), ...ELSEWHERE.map((e) => e.id)];

// phones and tablets: the soft backgrounds render at a lower resolution so scrolling, swiping and the wheel stay smooth
const touch = matchMedia("(pointer: coarse)").matches;
const SOFT = touch ? 1 : undefined;

// ---------------- every load starts on the home screen ----------------
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
if (location.hash) history.replaceState(null, "", location.pathname + location.search);
scrollTo(0, 0);

// ---------------- film grain: the hero's grain, on every background (not on cards or text) ----------------
const addGrain = filmGrain({ amount: touch ? 0.05 : 0.07, still: still || touch });   // a little lighter on phones

// ---------------- mood: one accent a day, the only colour on the page ----------------
// Monday to Sunday walk through the seven accents. Each colourway blooms from the day's accent
// into the two accents before it in the list (Ultraviolet → Aqua → Mint is the original one).
const ORDER = ["flare", "ember", "solar", "volt", "mint", "aqua", "violet"];
const NAMES = { flare: "Flare", ember: "Ember", solar: "Solar", volt: "Volt", mint: "Mint", aqua: "Aqua", violet: "Ultraviolet" };
const toRgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const blend = (a, b, t) => toHex(toRgb(a).map((v, k) => v + (toRgb(b)[k] - v) * t));
function colourway(id) {
  const k = ORDER.indexOf(id), lead = A[id], b = A[ORDER[(k + 6) % 7]], c = A[ORDER[(k + 5) % 7]];
  const hush = id === "violet" ? "#1c1c24" : blend("#18191d", lead, 0.05);   // graphite with a breath of the colour
  const dim = id === "violet" ? "#2b2450" : blend("#141517", lead, 0.24);
  return innerWidth > innerHeight
    ? ["#141517", "#16171a", "#18191d", hush, dim, lead, b, c]
    : ["#141517", id === "violet" ? "#1d1c26" : blend("#1b1c1f", lead, 0.08), dim, lead, b, c];   // tall screens: the bloom rises from the bottom half
}
const DAILY = ORDER[(new Date().getDay() + 6) % 7];
let mood = DAILY;
const moodBtn = document.getElementById("mood"), moodWrap = document.getElementById("mood-wrap");
const paintMood = () => {
  root.style.setProperty("--mood", A[mood]);
  moodBtn.setAttribute("aria-label", `Change mood (now ${NAMES[mood]})`);
  moodWrap.classList.toggle("is-daily", mood === DAILY);
  // phones have no hover: while another mood is on, "daily" stays under the pill
  moodWrap.classList.toggle("away", touch && mood !== DAILY);
};
paintMood();
// a new mood: the gradient glides over, the coloured cards follow
let tween = 0;
function setMood(next) {
  if (next === mood) return;
  mood = next;
  paintMood();
  paintCards();
  if (!field) return;
  const from = field.colors, to = colourway(mood), t0 = performance.now();
  cancelAnimationFrame(tween);
  const step = (now) => {
    const t = still ? 1 : Math.min(1, (now - t0) / 1100), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    field.colors = from.map((c, k) => blend(c, to[k], e));
    field.set({ colors: field.colors });
    if (t < 1) tween = requestAnimationFrame(step);
  };
  tween = requestAnimationFrame(step);
}
// change mood: another of the seven at random; "daily" (on the pill's border) goes back to today's
let peek = 0;
moodBtn.addEventListener("click", (e) => {
  const rest = ORDER.filter((m) => m !== mood);
  setMood(rest[Math.floor(Math.random() * rest.length)]);
  // touch has no hover: keep "daily" in reach for a few seconds after a tap
  if (touch || (e.pointerType && e.pointerType !== "mouse")) { moodWrap.classList.add("peek"); clearTimeout(peek); peek = setTimeout(() => moodWrap.classList.remove("peek"), 3500); }
});
document.getElementById("daily").addEventListener("click", () => setMood(DAILY));
// hover is tracked by mouse only, so a tap on a phone never leaves the pill stuck open
moodWrap.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") moodWrap.classList.add("hover"); });
moodWrap.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") moodWrap.classList.remove("hover"); });

// ---------------- clock, bottom centre of the hero; hovering it shows the sky for the time of day ----------------
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const RAYS = (cx, cy, r1, r2) => Array.from({ length: 8 }, (_, k) => { const a = (k * Math.PI) / 4, c = Math.cos(a), s = Math.sin(a); return `<line x1="${(cx + c * r1).toFixed(1)}" y1="${(cy + s * r1).toFixed(1)}" x2="${(cx + c * r2).toFixed(1)}" y2="${(cy + s * r2).toFixed(1)}"/>`; }).join("");
const SKY = {
  sunrise: `<svg viewBox="0 0 48 32"><defs><clipPath id="sky-hz"><rect width="48" height="24"/></clipPath></defs><g clip-path="url(#sky-hz)"><g class="sky__sun"><circle cx="24" cy="24" r="7"/><g class="sky__rays">${RAYS(24, 24, 10, 13.5)}</g></g></g><line class="sky__hz" x1="6" y1="24.5" x2="42" y2="24.5"/></svg>`,
  day: `<svg viewBox="0 0 48 32"><g class="sky__sun"><circle cx="24" cy="16" r="6.5"/><g class="sky__rays sky__spin">${RAYS(24, 16, 9.5, 13)}</g></g></svg>`,
  sunset: `<svg viewBox="0 0 48 32"><defs><clipPath id="sky-hz2"><rect width="48" height="24"/></clipPath></defs><g clip-path="url(#sky-hz2)"><g class="sky__sun"><circle cx="24" cy="24" r="7"/><g class="sky__rays">${RAYS(24, 24, 10, 13.5)}</g></g></g><line class="sky__hz" x1="6" y1="24.5" x2="42" y2="24.5"/></svg>`,
  night: `<svg viewBox="0 0 48 32"><g class="sky__moon"><path d="M27 6a10 10 0 1 0 8.5 15.2A8 8 0 1 1 27 6z"/></g><g class="sky__stars"><circle cx="11" cy="9" r="1.1"/><circle cx="16" cy="22" r=".8"/><circle cx="39" cy="8" r=".9"/></g></svg>`,
};
const skyFor = (h) => (h >= 5 && h < 8 ? "sunrise" : h >= 8 && h < 17 ? "day" : h >= 17 && h < 20 ? "sunset" : "night");
const clock = document.getElementById("clock"), clockText = document.getElementById("clock-text"), sky = document.getElementById("sky");
function tick() {
  const d = new Date(), h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, "0");
  clockText.textContent = `It is ${DAYS[d.getDay()]}, the ${ordinal(d.getDate())} of ${MONTHS[d.getMonth()]}, at ${h}:${m} ${d.getHours() < 12 ? "am" : "pm"}`;
  clock.dateTime = d.toISOString();
  const kind = skyFor(d.getHours());
  if (sky.dataset.kind !== kind) { sky.dataset.kind = kind; sky.className = "sky sky--" + kind; sky.innerHTML = SKY[kind]; }
  setTimeout(tick, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
}
tick();
// touch: a tap shows the sky for a moment
let skyT = 0;
const showSky = (ms) => { clock.classList.add("show"); clearTimeout(skyT); skyT = setTimeout(() => clock.classList.remove("show"), ms); };
clock.addEventListener("click", () => showSky(3000));

// ---------------- hero gradient ----------------
let field = null;
const startField = () => {
  if (field) return;
  const colors = colourway(mood);
  field = grainient(document.getElementById("field"), {
    // graphite holds the middle where the line sits; the day's colour blooms in from the far corner
    colors, type: "linear", angle: innerWidth > innerHeight ? 140 : 160, flow: 1, softness: 1, silk: 0.3, grainAmount: touch ? 0.05 : 0.07, contrast: 0.95, saturation: 0.85, intro: !still,
  });
  field.colors = colors;
};

// ---------------- the logo: big in the middle for the intro, then small in the top-left corner ----------------
// It is rendered at its big size and scaled down into the corner, so it stays sharp in both places.
const logoMark = document.getElementById("mark");
const FILL = 0.86, RATIO = 2.27;   // share of its box the logo fills (metallicPaint scale), the logo's aspect ratio
// once it sits in the corner it is re-rendered at its corner size (rendering it big and scaling it down meant
// drawing ~40x the pixels on every frame, on every screen of the site)
let logoSettled = false;
function placeLogo() {
  const W = innerWidth, H = innerHeight, small = W < 760;
  const seenW = small ? 56 : Math.round(Math.max(60, Math.min(84, W * 0.048)));
  const big = logoSettled ? seenW / FILL : Math.min(W * (small ? 0.64 : 0.3), H * 0.5, 440) / FILL;          // box width while centred
  const seen = seenW;  // visible width in the corner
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
let logoFx = null;
function showLogo() { if (!logoMark.dataset.on) { logoMark.dataset.on = 1; logoFx = metallicPaint(logoMark.querySelector(".chrome"), { imageSrc: "/logo.png", color: "#ffffff", scale: FILL, mouseTilt: 1, speed: 0.6, density: 2, distortion: 0.07, dispersion: 0.3, intro: !still }); } }

// ---------------- the site appears ----------------
function settleLogo() {
  if (logoSettled) return;
  logoSettled = true;
  logoMark.classList.add("settled");   // no transition for this swap: it looks the same, only sharper and cheaper
  placeLogo();
}
function showSite() {
  showLogo(); startField();
  root.classList.remove("intro", "logo-in");
  root.classList.add("ready");
  setTimeout(settleLogo, still ? 0 : 1300);   // after the glide into the corner
  // as the page appears, the sky for the time of day plays once above the clock
  if (!still) setTimeout(() => showSky(4200), 700);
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
    ? hits.map((x, i) => `<li><a href="${x.go}" role="option" aria-selected="${i === cursor}" data-i="${i}"${x.ext ? ' target="_blank" rel="noopener"' : ""}><i></i><b>${x.name}</b><small>${x.hint}</small></a></li>`).join("")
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
const ITEM = Object.fromEntries([{ id: "home", name: "home" }, ...PROJECTS, ...ELSEWHERE].map((x) => [x.id, { label: x.name.toLowerCase() }]));
let LABELS = IDS.map((id) => ITEM[id].label);
const phone = matchMedia("(max-width: 760px)");
const dots = document.getElementById("dots");
const paintDots = () => { dots.innerHTML = IDS.map(() => "<i></i>").join(""); };
paintDots();
// the wheel lists the projects in the order the cards are in
function syncOrder() {
  const was = IDS[wheel.index];
  IDS = ["home", ...[...cardsEl.children].map((c) => c.dataset.id), ...ELSEWHERE.map((e) => e.id)];
  LABELS = IDS.map((id) => ITEM[id].label);
  wheel.setItems(LABELS); paintDots();
  show(IDS.indexOf(cardsEl.querySelector(".dragging")?.dataset.id ?? was));
}
let busy = false;                 // the reader has the wheel in hand: the page doesn't steer it
let lockSync = false, unlock = 0, fold = 0, back = 0;
const wheel = optionWheel(document.getElementById("wheel"), {
  items: LABELS, defaultSelected: 0, label: "Sections",
  textColor: "#8e8e8a", activeColor: "var(--mood)", fontSize: 1.05, spacing: 1.7, tilt: phone.matches ? 1.4 : 7, blur: phone.matches ? 0 : 1.4, fade: phone.matches ? 0.11 : 0.2, minOpacity: phone.matches ? 0.25 : 0.12, inset: phone.matches ? 40 : 26, smoothing: 180,
  // turning the wheel only browses
  onPick: (i) => goTo(i, true),                                  // a click, tap or Enter opens the section
});
function mark(i) {
  [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
}
// folded into the dots on a phone, the wheel jumps (nothing to animate that anyone can see)
function show(i) { if (i !== wheel.index) wheel.select(i, { silent: true, instant: phone.matches && !nav.classList.contains("is-active") }); mark(i); }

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
  const card = document.getElementById("card-" + id);
  // carousel: turn the drum to the card; grid: light it up
  if (drumFx) { here = front = id; drumFx.focus([...cardsEl.children].indexOf(card)); paintCards(); return; }
  highlight(id);
}

// phone: a tap on the dots opens the wheel; it stays open while it's being touched,
// folds after a pick, a tap elsewhere or a few quiet seconds
// while the wheel is open on a phone the animated backgrounds hold still, so the wheel gets the whole frame
let calmed = false;
function calm(on) {
  if (on === calmed) return;
  calmed = on;
  field?.set(on ? { speed: 0, grainAnimated: false } : { speed: 1, grainAnimated: true });
  bandFx.makerworld?.set({ speed: on || still ? 0 : 0.2 });
  logoFx?.set({ paused: on });
}
let dotAt = [], closing = null;
function openWheel() {
  if (closing) closing.finish();
  // where each dot sits while the wheel is folded: the options fold back into these
  dotAt = [...dots.children].map((d) => { const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  nav.classList.add("is-active"); busy = true; calm(true); holdOpen();
}
function holdOpen() { clearTimeout(fold); fold = setTimeout(closeWheel, phone.matches ? 3200 : 1200); }
function closeWheel() {
  clearTimeout(fold);
  if (!nav.classList.contains("is-active") || closing) return;
  const done = () => { nav.classList.remove("is-active", "closing"); busy = false; calm(false); sync(true); };
  if (!phone.matches || still || dotAt.length !== IDS.length) return done();
  // phone: every option glides into its dot and shrinks away while the glow fades, then the dots pop back in
  nav.classList.add("closing");
  const wrap = nav.querySelector(".wheel-wrap"), k = new DOMMatrix(getComputedStyle(wrap).transform).a || 1;
  const items = [...nav.querySelectorAll(".option-wheel__item")];
  const anims = items.map((el, i) => {
    const r = el.getBoundingClientRect(), dot = dotAt[i];
    const dx = (dot.x - r.left) / k, dy = (dot.y - (r.top + r.height / 2)) / k;
    const near = Math.abs(i - wheel.index);
    return el.animate([{ translate: "0 0", scale: 1 }, { translate: `${dx}px ${dy}px`, scale: 0.08, opacity: 0 }],
      { duration: 420, delay: near * 22, easing: "cubic-bezier(.55, 0, .25, 1)", fill: "forwards" });
  });
  // each dot pops in as its option lands on it (the dots sit in the same place open or folded)
  [...dots.children].forEach((d, i) => d.animate([{ transform: "scale(0)", opacity: 0 }, { transform: d.classList.contains("on") ? "scale(1.6)" : "scale(1)", opacity: d.classList.contains("on") ? 1 : 0.6 }],
    { duration: 300, delay: 140 + Math.abs(i - wheel.index) * 22, easing: "cubic-bezier(.34, 1.5, .64, 1)", fill: "backwards" }));
  let ended = false;
  const finish = () => {
    if (ended) return; ended = true; closing = null;
    done();
    setTimeout(() => anims.forEach((a) => a.cancel()), 320);   // the wheel is hidden by then
  };
  closing = { finish };
  Promise.all(anims.map((a) => a.finished)).then(finish, finish);
}
nav.addEventListener("pointerdown", (e) => {
  if (phone.matches && !nav.classList.contains("is-active")) { e.preventDefault(); openWheel(); return; }
  if (nav.classList.contains("is-active") || e.pointerType !== "mouse") { nav.classList.add("is-active"); busy = true; holdOpen(); }
});
nav.addEventListener("pointermove", () => { if (nav.classList.contains("is-active")) holdOpen(); });
nav.addEventListener("wheel", () => { if (nav.classList.contains("is-active")) holdOpen(); }, { passive: true });
// a tap anywhere but on an option closes it (on a phone); that tap does nothing else
let swallow = false, tapAt = null;
addEventListener("pointerdown", (e) => {
  if (!nav.classList.contains("is-active")) return;
  if (!nav.contains(e.target)) { closeWheel(); swallow = true; setTimeout(() => { swallow = false; }, 450); return; }
  tapAt = e.target.closest(".option-wheel__item") ? null : { x: e.clientX, y: e.clientY };
}, true);
addEventListener("pointerup", (e) => {
  if (tapAt && phone.matches && Math.hypot(e.clientX - tapAt.x, e.clientY - tapAt.y) < 8) { closeWheel(); swallow = true; setTimeout(() => { swallow = false; }, 450); }
  tapAt = null;
}, true);
addEventListener("click", (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);

// mouse: while the pointer is on the wheel it's the reader's; browsed but not picked,
// it drifts back to what's on screen a moment after the pointer leaves
// desktop too: while the pointer is on the wheel the animated backgrounds hold still, so every frame is the wheel's
nav.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { busy = true; clearTimeout(back); calm(true); } });
nav.addEventListener("pointerleave", (e) => {
  if (e.pointerType !== "mouse") return;
  clearTimeout(back); back = setTimeout(() => { busy = false; lockSync = false; nav.classList.remove("is-active"); calm(false); sync(true); }, 1400);
});
nav.addEventListener("focusin", () => { busy = true; });
nav.addEventListener("focusout", () => { busy = false; });

// the card the wheel points at: the one under the mouse, the one picked, or (phone) the one in the middle of the carousel
let here = null;
cards.forEach((c) => c.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && hovered === c.dataset.id) { hovered = null; paintCards(); } }));
cards.forEach((c) => c.addEventListener("pointerenter", (e) => {
  if (e.pointerType !== "mouse" || cardsEl.querySelector(".dragging")) return;
  here = hovered = c.dataset.id; paintCards();
  if (lit && lit !== here) highlight(null);
  lockSync = false; sync();
}));
const centred = () => {
  const mid = cardsEl.scrollLeft + cardsEl.clientWidth / 2;
  let best = cards[0], d = Infinity;
  for (const c of cards) { const m = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (m < d) { d = m; best = c; } }
  return best.dataset.id;
};
// one check per frame, however many scroll events arrive
const perFrame = (fn) => { let queued = false; return () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fn(); }); }; };
cardsEl.addEventListener("scroll", perFrame(() => {
  if (!phone.matches) return;
  const id = centred();
  if (id === here) return;
  here = id;
  if (lit && lit !== here && !lockSync) highlight(null);
  paintCards(); sync();
}), { passive: true });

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
addEventListener("scroll", perFrame(() => sync()), { passive: true });

// ---------------- the cards as a grid or a 3D carousel ----------------
// phones always get the carousel; on desktop a toggle in the top right of the section switches (and is remembered)
const toggle = wall.querySelector(".view-toggle");
let prefer = "grid";
try { prefer = localStorage.getItem("cards-view") || "grid"; } catch {}
const wantsDrum = () => phone.matches || prefer === "drum";
function useDrum(on) {
  toggle.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.view === "drum") === on)));
  if (!!drumFx === on) return;
  highlight(null);
  if (on) {
    cardsEl.classList.add("is-drum");
    pouchFx?.relief(2.6);
    drumFx = drum(cardsEl, {
      cards: () => [...cardsEl.children],
      // phones: most of the width; desktop: the card is about 62% of the screen's height (bigger on big screens)
      width: () => (phone.matches ? Math.min(innerWidth * 0.82, 391) : Math.min(736, innerHeight * 0.6 * (23 / 28), innerWidth * 0.32)),
      aspect: 23 / 28, gap: phone.matches ? 14 : Math.round(Math.min(600, innerHeight * 0.41) * 0.1), tilt: phone.matches ? -9 : -7,
      perspective: phone.matches ? 1000 : Math.round(innerHeight * 1.9), momentum: 0.6, depthFade: 0.72, sensitivity: phone.matches ? 1.5 : 1,
      // desktop: scrolling over a card turns the carousel
      wheelTurn: !touch,
      // only with the pointer on a card, and only once the section is on screen; anywhere else the page scrolls on
      wheelGate: (e) => !!e.target.closest(".card") && Math.abs(wall.getBoundingClientRect().top) < innerHeight * 0.15,
      // while it turns only the wheel follows; the colour moves to the new front card once the drum rests,
      // and the light beams and the logo hold still so the drum gets every frame
      onChange: (i, card) => { here = front = card.dataset.id; sync(); },
      // the packs beside the front one are drawn turned, in 3D, so their vacuum-packed inside stands out
      turnFace: (card, deg, shade) => pouchFx?.turn(card, deg, shade),
      onMotion: (moving) => { if (!moving) paintCards(); if (!still) logoFx?.set({ paused: moving }); },
    });
    const at = [...cardsEl.children].findIndex((c) => c.dataset.id === here);
    if (at > 0) drumFx.focus(at, true);
  } else {
    drumFx.destroy(); drumFx = null;
    cardsEl.classList.remove("is-drum");
    pouchFx?.relief(1.35);
  }
  paintCards();
}
toggle.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  prefer = b.dataset.view;
  try { localStorage.setItem("cards-view", prefer); } catch {}
  // the cards fade out, the layout changes while they're hidden, they fade back in (they render in between)
  if (still) return useDrum(wantsDrum());
  clearTimeout(fadeT);
  cardsEl.classList.add("is-hidden");
  logoFx?.set({ paused: true });
  fadeT = setTimeout(() => {
    useDrum(wantsDrum());
    // the cards redraw at their new size while still invisible; the fade-in itself is then only compositing
    fadeT = setTimeout(() => { cardsEl.classList.remove("is-hidden"); logoFx?.set({ paused: false }); }, 320);
  }, 190);
});
let fadeT = 0;
phone.addEventListener("change", () => useDrum(wantsDrum()));
useDrum(wantsDrum());
mark(0);
