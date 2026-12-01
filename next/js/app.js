import { splitFlap } from "./splitflap.js";
import { grainient } from "./grainient.js";
import { optionWheel } from "./wheel.js";

const root = document.documentElement;
const still = root.classList.contains("still");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the seven accents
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

const main = document.querySelector("main");
PROJECTS.forEach((p, i) => {
  const s = document.createElement("section");
  s.className = "proj" + (i % 2 ? " flip" : "");
  s.id = p.id;
  s.dataset.accent = p.accent;
  s.style.setProperty("--a", p.accent);
  s.style.setProperty("--on", p.on || "#141517");
  s.setAttribute("aria-labelledby", p.id + "-h");
  s.innerHTML = `
    <figure class="shot"><img src="../img/projects/${p.id}.webp" alt="${p.name}" loading="lazy" style="object-position:${p.pos}"></figure>
    <div class="txt">
      <p class="kind"><i></i>${p.kind}</p>
      <h2 id="${p.id}-h">${p.name}</h2>
      <p class="line">${p.line}</p>
      <a class="open" href="${p.href}"${p.ext ? ' target="_blank" rel="noopener"' : ""}>${p.cta} ${p.ext ? OUT : ARROW}</a>
    </div>`;
  main.append(s);
});
const foot = document.createElement("footer");
foot.innerHTML = ELSEWHERE.map((e) => `<a href="${e.href}" target="_blank" rel="noopener">${e.name} ↗</a>`).join("") + `<span style="display:inline-flex;align-items:center;min-height:44px">© ${new Date().getFullYear()} Gabriel Schwarz</span>`;
document.body.append(foot);

const sections = [document.getElementById("home"), ...PROJECTS.map((p) => document.getElementById(p.id))];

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
function showSite() {
  shownAt = performance.now();
  root.classList.remove("intro");
  root.classList.add("ready");
  startField();
}

async function intro() {
  // the split-flap board spells the address, then opens onto the site
  const board = document.getElementById("board");
  const n = 18, gap = innerWidth < 760 ? 3 : 6;
  const size = Math.max(16, Math.min(64, (Math.min(innerWidth - 48, 1100) - gap * (n - 1)) / (n * 0.78)));
  await splitFlap(board, { text: "gabrielschwarz.com", fontSize: size, gap, tileRadius: Math.max(4, size * 0.13), tileColor: "#2a2b30", textColor: "#f2f2f0" });
  await wait(650);
  board.classList.add("out");
  document.getElementById("intro").classList.add("out");
  showSite();
  setTimeout(() => document.getElementById("intro").remove(), 950);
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
  if (!hit.ext) { e.preventDefault(); goTo(sections.findIndex((s) => s.id === hit.id)); }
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
  sections[i].scrollIntoView({ behavior: still ? "auto" : "smooth" });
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
  let best = 0, bd = Infinity;
  sections.forEach((s, k) => { const r = s.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - innerHeight / 2); if (d < bd) { bd = d; best = k; } });
  if (best !== wheel.index || force) { wheel.select(best, { silent: true }); mark(best); }
};
addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
mark(0);

// sections arrive as they come into view
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { threshold: 0.28 });
document.querySelectorAll(".proj").forEach((s) => io.observe(s));
