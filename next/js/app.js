import { splitFlap } from "./splitflap.js";
import { grainient } from "./grainient.js";
import { optionWheel } from "./wheel.js";
import { reflectiveCard } from "./reflective.js";
import { prism } from "./prism.js";
import { lightRays } from "./lightrays.js";
import { metallicPaint } from "./metallic.js";

const root = document.documentElement;
const still = root.classList.contains("still");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the seven accents
const PALETTE7 = ["#ff2d6f", "#ff5a1f", "#ffd60a", "#c6ff1a", "#2bf5a8", "#00d4ff", "#6f4cff"];
const A = { flare: "#ff2d6f", ember: "#ff5a1f", solar: "#ffd60a", volt: "#c6ff1a", mint: "#2bf5a8", aqua: "#00d4ff", violet: "#6f4cff" };

// ---------------- content ----------------
const PROJECTS = [
  { id: "kingsfall", name: "Kingsfall", accent: A.solar, kind: "Strategy game · in progress", line: "Medieval real-time strategy with friends: gather, build, raise an army and protect your king.", href: "../kingsfall/", cta: "Play Kingsfall", pos: "40% 35%", keys: "rts medieval multiplayer browser game castle" },
  { id: "deepstem", name: "DeepStem", accent: A.aqua, kind: "VST3 plug-in · free beta", line: "Splits any song into vocals, drums, bass and other, right inside your DAW.", href: "../deepstem/", cta: "Get DeepStem", pos: "50% 25%", keys: "music audio stems vocals daw windows mac plugin" },
  { id: "tastecherry", name: "tastecherry", accent: A.flare, kind: "Web studio · open for work", line: "Websites with taste, at fixed prices. AI builds the first draft; I do the part it can't.", href: "../tastecherry/", cta: "Visit tastecherry", pos: "50% 30%", keys: "website design studio hire" },
  { id: "chess", name: "Chess Companion", accent: A.violet, on: "#fff", kind: "Web app", line: "Grade your games move by move, solve rated puzzles and drill your openings.", href: "../chess/", cta: "Open Chess Companion", pos: "50% 40%", keys: "chess puzzles openings analysis" },
  { id: "nyon", name: "nyon.space", accent: A.volt, kind: "Arcade game", line: "Neon Core: turn your shield around the core and hold off anomalies, swarms and bosses.", href: "https://nyon.space", cta: "Play nyon.space", pos: "50% 45%", ext: true, keys: "neon core arcade shield game" },
  { id: "minecrawler", name: "Minecrawler", accent: A.ember, kind: "Browser game", line: "A roguelike Minesweeper: ten floors of mines, items and relics, in a Windows 95 window.", href: "../minecrawler/", cta: "Play Minecrawler", pos: "50% 40%", keys: "minesweeper roguelike windows 95 game" },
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
wall.innerHTML = `<div class="rays" id="rays" aria-hidden="true"></div><div class="cards" id="cards"></div>`;
main.append(wall);
const cardsEl = wall.querySelector("#cards");
PROJECTS.forEach((p) => {
  const a = document.createElement("a");
  a.className = "card"; a.id = "card-" + p.id; a.href = p.href; a.dataset.id = p.id;
  if (p.ext) { a.target = "_blank"; a.rel = "noopener"; }
  a.style.setProperty("--a", p.accent);
  a.setAttribute("aria-label", `${p.name}, ${p.kind}`);
  const url = p.ext ? p.href.replace(/^https?:\/\//, "") : "gabrielschwarz.com/" + p.href.replace(/^\.\.\//, "").replace(/\/$/, "");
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
  cardFx = cards.map((c, k) => { const img = new Image(); img.src = `../img/projects/${PROJECTS[k].id}.webp`; return reflectiveCard(c, { image: img, tint: PROJECTS[k].accent, grayscale: 1, blurStrength: 6, radius: 22, glare: 0.6 }); });
  if (!still) lightRays(document.getElementById("rays"), { raysOrigin: "bottom-center", raysColor: "#f2f2f0", lightSpread: 0.9, rayLength: 1.6, intensity: 0.7, glow: 0.5, haze: 0.3, followMouse: true, mouseInfluence: 0.08, cursorShadow: false, clickPulse: false });
}, { threshold: 0.2 }).observe(wall);

// reorder by dragging (mouse and pen): the card follows the pointer, the others make room
let dragged = false;
cardsEl.addEventListener("dragstart", (e) => e.preventDefault());
cardsEl.addEventListener("pointerdown", (e) => {
  const card = e.target.closest(".card");
  if (!card || e.pointerType === "touch" || e.button !== 0) return;
  const sx = e.clientX, sy = e.clientY, ol = card.offsetLeft, ot = card.offsetTop;
  let moving = false;
  const flip = (fn) => {
    const others = [...cardsEl.children].filter((c) => c !== card);
    const before = new Map(others.map((c) => [c, c.getBoundingClientRect()]));
    fn();
    if (still) return;
    others.forEach((c) => { const a = before.get(c), b = c.getBoundingClientRect(); if (a.left !== b.left || a.top !== b.top) c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.34, 1.3, .64, 1)" }); });
  };
  // offsetLeft/Top is the card's place in the grid, untouched by the drag transform
  const place = (ev) => { card.style.transform = `translate(${ev.clientX - sx - (card.offsetLeft - ol)}px, ${ev.clientY - sy - (card.offsetTop - ot)}px) scale(1.04)`; };
  const move = (ev) => {
    if (!moving) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return; moving = true; dragged = true; card.classList.add("dragging"); card.setPointerCapture(e.pointerId); }
    place(ev);
    // the card under the pointer makes room for the dragged one
    const over = [...cardsEl.children].find((c) => { if (c === card) return false; const b = c.getBoundingClientRect(); return ev.clientX > b.left && ev.clientX < b.right && ev.clientY > b.top && ev.clientY < b.bottom; });
    if (over) {
      const list = [...cardsEl.children], from = list.indexOf(card), to = list.indexOf(over);
      flip(() => cardsEl.insertBefore(card, from < to ? over.nextSibling : over));
      place(ev);
    }
  };
  const up = () => {
    removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    if (!moving) return;
    const from = card.style.transform;
    card.style.transform = ""; card.classList.remove("dragging");
    if (!still) card.animate([{ transform: from }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.34, 1.3, .64, 1)" });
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

const foot = document.createElement("footer");
foot.innerHTML = ELSEWHERE.map((e) => `<a href="${e.href}" target="_blank" rel="noopener">${e.name} ↗</a>`).join("") + `<span style="display:inline-flex;align-items:center;min-height:44px">© ${new Date().getFullYear()} Gabriel Schwarz</span>`;
document.body.append(foot);

const IDS = ["home", ...PROJECTS.map((p) => p.id)];

// ---------------- hero gradient ----------------
let field = null;
const startField = () => {
  if (field) return;
  field = grainient(document.getElementById("field"), {
    // graphite holds the middle where the line sits; the spectrum blooms in from the far corner
    colors: innerWidth > innerHeight
      ? ["#141517", "#16171a", "#18191d", "#1c1c24", "#2b2450", A.violet, A.aqua, A.mint]
      : ["#141517", "#17181b", "#1d1c26", "#2b2450", A.violet, A.aqua, A.mint],   // tall screens: the bloom rises from the bottom
    type: "linear", angle: innerWidth > innerHeight ? 140 : 170, flow: 1, softness: 1, silk: 0.3, grainAmount: 0.07, contrast: 0.95, saturation: 0.85, intro: !still,
  });
};

// ---------------- the site appears ----------------
let shownAt = 0;
// the logo in chrome, bottom right; it leans toward the pointer
const logoMark = document.getElementById("mark");
function showLogo() { if (!logoMark.dataset.on) { logoMark.dataset.on = 1; metallicPaint(logoMark.querySelector(".chrome"), { imageSrc: "../logo.png", color: "#ffffff", scale: 0.86, mouseTilt: 1, speed: 0.6, density: 2, distortion: 0.07, dispersion: 0.3 }); } }
function showSite() {
  showLogo();
  shownAt = performance.now();
  root.classList.remove("intro");
  root.classList.add("ready");
  startField();
}

async function intro() {
  // the split-flap board spells the address, then opens onto the site
  const board = document.getElementById("board");
  const glow = prism(document.getElementById("prism"), { animationType: "rotate", glow: 1.6, colors: PALETTE7, scale: innerWidth < 760 ? 1.15 : 2.4, timeScale: 0.5, hoverStrength: 1.5, intro: false });
  requestAnimationFrame(() => document.getElementById("prism").classList.add("on"));
  const n = 18, gap = innerWidth < 760 ? 3 : 6;
  const size = Math.max(16, Math.min(64, (Math.min(innerWidth - 48, 1100) - gap * (n - 1)) / (n * 0.78)));
  await splitFlap(board, { text: "gabrielschwarz.com", fontSize: size, gap, tileRadius: Math.max(4, size * 0.13), tileColor: "#2a2b30", textColor: "#f2f2f0" });
  await wait(1200);
  board.classList.add("out");
  document.getElementById("intro").classList.add("out");
  showSite();
  setTimeout(() => { glow.destroy(); document.getElementById("intro").remove(); }, 950);
}

if (root.classList.contains("intro")) intro();
else { document.getElementById("intro").remove(); showSite(); }

// ---------------- search ----------------
const panel = document.getElementById("search"), q = document.getElementById("q"), results = document.getElementById("results");
const INDEX = [
  ...PROJECTS.map((p) => ({ ...p, go: "#" + p.id, hint: p.kind.split(" · ")[0] })),
  ...ELSEWHERE.map((e) => ({ ...e, go: e.href, hint: e.kind + " ↗" })),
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
const LABELS = ["home", ...PROJECTS.map((p) => p.name.toLowerCase())];
const ACCENTS = ["#f2f2f0", ...PROJECTS.map((p) => p.accent)];
const phone = matchMedia("(max-width: 760px)");
const dots = document.getElementById("dots");
dots.innerHTML = ACCENTS.map((c) => `<i style="--c:${c}"></i>`).join("");
let idle = 0, back = 0;
const wheel = optionWheel(document.getElementById("wheel"), {
  items: LABELS, defaultSelected: 0, label: "Sections",
  textColor: "#8e8e8a", activeColor: ACCENTS[0], fontSize: 1.05, spacing: 1.7, tilt: 7, blur: 1.4, fade: 0.2, minOpacity: 0.12, inset: 26, smoothing: 180,
  onChange: (i) => wheel && wheel.setActiveColor(ACCENTS[i]),   // turning the wheel only browses
  onPick: (i) => goTo(i, true),                                  // a click or Enter opens the section
});
function mark(i) {
  wheel.setActiveColor(ACCENTS[i]);
  [...dots.children].forEach((d, k) => d.classList.toggle("on", k === i));
}
function goTo(i, fromWheel) {
  if (i < 0) return;
  if (!fromWheel) wheel.select(i, { silent: true });
  mark(i);
  lockSync = true; clearTimeout(unlock); unlock = setTimeout(() => { lockSync = false; }, 900);
  if (i === 0) { highlight(null); scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }); return; }
  wall.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "center" });
  highlight(IDS[i]);
  const card = document.getElementById("card-" + IDS[i]);
  if (phone.matches) cardsEl.scrollTo({ left: card.offsetLeft - (cardsEl.clientWidth - card.offsetWidth) / 2, behavior: still ? "auto" : "smooth" });
}
// touch: a tap on the dots opens the wheel, it folds away again after a moment
const activate = () => { nav.classList.add("is-active"); clearTimeout(idle); idle = setTimeout(() => nav.classList.remove("is-active"), phone.matches ? 1600 : 1200); };
nav.addEventListener("pointerdown", activate);
nav.addEventListener("pointermove", (e) => { if (e.buttons) activate(); });
// browsed but not picked: the wheel drifts back to the section on screen
nav.addEventListener("pointerleave", () => { clearTimeout(back); back = setTimeout(() => { lockSync = false; sync(true); }, 1400); });
nav.addEventListener("pointerenter", () => clearTimeout(back));

// the section on screen drives the wheel
let lockSync = false, unlock = 0;
const sync = (force) => {
  if (lockSync || (!force && nav.matches(":hover"))) return;
  // on the hero the wheel says home; on the cards it shows the lit card (or the first)
  const onCards = wall.getBoundingClientRect().top < innerHeight / 2;
  const best = onCards ? Math.max(1, IDS.indexOf(lit)) : 0;
  if (best !== wheel.index || force) { wheel.select(best, { silent: true }); mark(best); }
};
addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
mark(0);

