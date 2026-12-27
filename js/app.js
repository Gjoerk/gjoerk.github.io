import { grainient } from "./grainient.js?v=202612271715";
import { optionWheel } from "./wheel.js?v=202612271715";
import { filmGrain } from "./grain.js?v=202612271715";
import { flexCarousel } from "./flex.js?v=202612271715";
import { heatwave } from "./heatwave.js?v=202612271715";
import { metallicPaint } from "./metallic.js?v=202612271715";
import { vinyl } from "./vinyl.js?v=202612271715";
import { flexy } from "./flexy.js?v=202612271715";

const root = document.documentElement;
const still = root.classList.contains("still");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the seven accents
const A = { flare: "#ff2d6f", ember: "#ff5a1f", solar: "#ffd60a", volt: "#c6ff1a", mint: "#2bf5a8", aqua: "#00d4ff", violet: "#6f4cff" };

// ---------------- content ----------------
const PROJECTS = [
  { id: "kingsfall", name: "Kingsfall", accent: A.solar, kind: "Strategy game · in progress", line: "Medieval real-time strategy with friends: gather, build, raise an army and protect your king.", href: "/kingsfall/", cta: "Play Kingsfall", pos: [0.635, 0.3, 1.55], keys: "rts medieval multiplayer browser game castle" },
  { id: "deepstem", name: "DeepStem", accent: A.aqua, kind: "VST3 plug-in · free beta", line: "Splits any song into vocals, drums, bass and other, right inside your DAW.", href: "/deepstem/", cta: "Get DeepStem", pos: [0.5, 0.5], keys: "music audio stems vocals daw windows mac plugin" },
  { id: "tastecherry", name: "tastecherry", accent: A.flare, kind: "Web studio · open for work", line: "Websites with taste, at fixed prices. AI builds the first draft; I do the part it can't.", href: "/tastecherry/", cta: "Visit tastecherry", pos: [0.5, 0.5], keys: "website design studio hire" },
  { id: "chess", name: "Chess Companion", accent: A.violet, on: "#fff", kind: "Web app", line: "Grade your games move by move, solve rated puzzles and drill your openings.", href: "/chess/", cta: "Open Chess Companion", pos: [0.5, 0.5], keys: "chess puzzles openings analysis" },
  { id: "nyon", name: "nyon.space", accent: A.volt, kind: "Arcade game", line: "Neon Core: turn your shield around the core and hold off anomalies, swarms and bosses.", href: "https://nyon.space", cta: "Play nyon.space", pos: [0.5, 0.5, 1.35], ext: true, keys: "neon core arcade shield game" },
  { id: "minecrawler", name: "Minecrawler", accent: A.ember, kind: "Browser game", line: "A roguelike Minesweeper: ten floors of mines, items and relics, in a Windows 95 window.", href: "/minecrawler/", cta: "Play Minecrawler", pos: [0.5, 0.5], keys: "minesweeper roguelike windows 95 game" },
];
const ELSEWHERE = [
  { id: "soundcloud", name: "SoundCloud", accent: A.ember, kind: "Music", href: "https://soundcloud.com/swrz", ext: true, keys: "music swrz songs" },
  { id: "makerworld", name: "MakerWorld", accent: A.mint, kind: "3D prints", href: "https://makerworld.com/en/@gjoerk", ext: true, keys: "3d print models gjoerk" },
];
const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8.5 7H17v8.5"/></svg>';

// ---------------- projects: one screen, a bending strip of chrome-framed cards over the heatwave ----------------
const main = document.querySelector("main");
const wall = document.createElement("section");
wall.className = "wall"; wall.id = "projects"; wall.setAttribute("aria-label", "Projects");
// the cards are drawn on a canvas; the links behind them are what keyboards and screen readers use
// two chrome arrows under the middle card: which way it goes, and buttons that do it
const SWIPE_ARROW = '<svg viewBox="0 0 96 44" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M9 22H86M65 7 86 22 65 37" stroke="url(#swipe-rim)" stroke-width="13"/><path d="M9 22H86M65 7 86 22 65 37" stroke="url(#swipe-chrome)" stroke-width="9.5"/></g></svg>';
const SWIPE = `<div class="swipe"><svg class="swipe__defs" width="0" height="0" aria-hidden="true"><defs>
  <linearGradient id="swipe-rim" gradientUnits="userSpaceOnUse" x1="0" y1="1" x2="0" y2="43"><stop stop-color="#fff"/><stop offset=".45" stop-color="#8d9097"/><stop offset="1" stop-color="#2a2c30"/></linearGradient>
  <linearGradient id="swipe-chrome" gradientUnits="userSpaceOnUse" x1="0" y1="3" x2="0" y2="41"><stop stop-color="#f4f5f7"/><stop offset=".3" stop-color="#a9acb3"/><stop offset=".45" stop-color="#eceef1"/><stop offset=".52" stop-color="#55585e"/><stop offset=".62" stop-color="#8b8e95"/><stop offset="1" stop-color="#dfe1e5"/></linearGradient></defs></svg>
  ${[[-1, "previous project"], [1, "next project"]].map(([d, label]) => `<button type="button" class="swipe__go" data-step="${d}" aria-label="${label}"><span class="swipe__arrow">${SWIPE_ARROW}<i></i></span></button>`).join("")}</div>`;
wall.innerHTML = `<div class="wall__bg" aria-hidden="true"></div><div class="flex" id="flex"></div>${SWIPE}<ul class="flex__links">${PROJECTS.map((p) => `<li><a href="${p.href}"${p.ext ? ' target="_blank" rel="noopener"' : ""} aria-label="${p.name}, ${p.kind}">${p.name.toLowerCase()}</a></li>`).join("")}</ul>`;
main.append(wall);
let flex = null, heat = null, here = PROJECTS[0].id;
const links = [...wall.querySelectorAll(".flex__links a")];
wall.querySelectorAll(".swipe__go").forEach((b) => b.addEventListener("click", () => flex?.step(+b.dataset.step)));
links.forEach((a, i) => a.addEventListener("focus", () => { if (a.matches(":focus-visible")) flex?.goTo(i); }));
function openProject(i) {
  const p = PROJECTS[i];
  if (p.ext) { window.open(p.href, "_blank", "noopener"); setTimeout(() => flex.reset(), 700); return; }
  setTimeout(() => { location.href = p.href; }, still ? 0 : 420);   // the card grows first
}
addEventListener("pageshow", (e) => { if (e.persisted) flex?.reset(); });   // back from a project: the strip closes up again
// set up ahead of time, once the landing page has settled (or right away if someone scrolls on before that)
let prepared = false;
function prepareProjects() {
  if (prepared) return; prepared = true;
  const bg = wall.querySelector(".wall__bg");
  // the waves are soft, so half resolution is plenty; the film grain is the same light layer as everywhere else
  heat = heatwave(bg, { colors: heatColors(field?.colors || colourway(mood)), ...HEAT, dpr: 0.5 });
  addGrain(bg, "dark");
  flex = flexCarousel(document.getElementById("flex"), {
    items: PROJECTS.map((p) => ({ src: `/img/projects/${p.id}.webp`, name: p.name.toLowerCase(), pos: p.pos })),
    onChange: (i) => { here = PROJECTS[i].id; sync(); },
    onSelect: openProject,
    onMotion: (on) => { if (!still && !calmed) logoFx?.set({ paused: on }); },   // the logo holds still while the cards move
  });
  if (!flex) wall.classList.add("is-plain");   // no WebGL: the links show
  else if (here !== PROJECTS[0].id) flex.goTo(PROJECTS.findIndex((p) => p.id === here));
}
new IntersectionObserver((es, obs) => { if (es.some((e) => e.isIntersecting)) { obs.disconnect(); prepareProjects(); } }).observe(wall);
// the heatwave glows up when the section scrolls in, and dims again when it's left
new IntersectionObserver((es) => { const r = es[es.length - 1].intersectionRatio; if (r > 0.3) wall.classList.add("is-lit"); else if (r < 0.12) wall.classList.remove("is-lit"); }, { threshold: [0, 0.1, 0.32] }).observe(wall);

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
  makerworld: (el) => flexy(el.parentElement, { href: ELSEWHERE.find((e) => e.id === "makerworld").href }),
};
const bandFx = {};
function prepareBand(b) {
  if (b.id in bandFx) return;
  const bg = b.querySelector(".band__bg");
  bandFx[b.id] = BAND_FX[b.id](bg); addGrain(bg, "dark"); bandFx[b.id]?.prepare?.();
}
bands.forEach((b) => new IntersectionObserver((es, obs) => { if (es.some((e) => e.isIntersecting)) { obs.disconnect(); prepareBand(b); } }, { rootMargin: "25% 0px" }).observe(b));

// the copyright sits on the last screen; there is no footer
const copy = document.createElement("p");
copy.className = "copy"; copy.textContent = `© ${new Date().getFullYear()} Gabriel Schwarz`;
main.append(copy);

const IDS = ["home", ...PROJECTS.map((p) => p.id), ...ELSEWHERE.map((e) => e.id)];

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
// the heatwave behind the projects burns in the same colours, over the same graphite
// (toned down the way the hero's softness tones its own)
const heatColors = (c) => c.slice(-4).map((v, i) => blend(v, "#141517", i ? 0.14 : 0));
const HEAT = { grain: 0, speed: 0.6, intro: false, clickWave: false };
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
// a new mood: the gradient glides over, and the heatwave with it
let tween = 0;
function setMood(next) {
  if (next === mood) return;
  mood = next;
  paintMood();
  if (!field) return;
  const from = field.colors, to = colourway(mood), t0 = performance.now();
  cancelAnimationFrame(tween);
  const step = (now) => {
    const t = still ? 1 : Math.min(1, (now - t0) / 1100), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    field.colors = from.map((c, k) => blend(c, to[k], e));
    field.set({ colors: field.colors }); heat?.set({ colors: heatColors(field.colors) });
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
  // then, while the landing page is being looked at, the next screens get ready, so nothing has to load during a scroll
  setTimeout(prepareProjects, still ? 0 : 1900);
  setTimeout(() => prepareBand(bands.find((b) => b.id === "makerworld")), still ? 0 : 3600);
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
const LABELS = IDS.map((id) => ITEM[id].label);
const phone = matchMedia("(max-width: 760px)");
const dots = document.getElementById("dots");
const paintDots = () => { dots.innerHTML = IDS.map(() => "<i></i>").join(""); };
paintDots();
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
  if (i === 0) { scrollTo({ top: 0, behavior }); return; }
  const band = bands.find((b) => b.id === id);
  if (band) { band.scrollIntoView({ behavior, block: "start" }); return; }
  wall.scrollIntoView({ behavior, block: "start" });
  // and the strip runs to the card
  here = id; flex?.goTo(PROJECTS.findIndex((p) => p.id === id));
}

// phone: a tap on the dots opens the wheel; it stays open while it's being touched,
// folds after a pick, a tap elsewhere or a few quiet seconds
// while the wheel is open on a phone the animated backgrounds hold still, so the wheel gets the whole frame
let calmed = false;
function calm(on) {
  if (on === calmed) return;
  calmed = on;
  field?.set(on ? { speed: 0, grainAnimated: false } : { speed: 1, grainAnimated: true });
  heat?.set({ paused: on || still });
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

// one check per frame, however many scroll events arrive
const perFrame = (fn) => { let queued = false; return () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; fn(); }); }; };
// the screen in the middle of the viewport drives the wheel
function current() {
  const mid = innerHeight / 2;
  for (const b of [...bands].reverse()) if (b.getBoundingClientRect().top <= mid) return IDS.indexOf(b.id);
  if (wall.getBoundingClientRect().top <= mid) return IDS.indexOf(here);
  return 0;
}
function sync(force) {
  if (busy || (lockSync && !force)) return;
  const i = current();
  if (i !== wheel.index || force) show(i);
}
addEventListener("scroll", perFrame(() => sync()), { passive: true });

mark(0);
