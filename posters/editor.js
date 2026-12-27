import * as store from "./store.js?v=4";
import * as render from "./render.js?v=4";
import * as fx from "./fx.js?v=4";
import * as fonts from "./fonts.js?v=4";
import { h, icon, iconButton, say, dialog, lazy } from "./ui.js?v=4";

const clone = (value) => JSON.parse(JSON.stringify(value));
const makeId = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(36).padStart(2, "0")).join("");
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const round = (value, step = .01) => Math.round(value / step) * step;

/* ---------- posters: kept in this browser at once, on GitHub a few seconds later ---------- */

const DRAFT = "posters.draft.";
export function blank(from) {
  const base = from ? clone(from) : { v: 1, name: "Untitled", w: 500, h: 700, bg: { kind: "solid", color: "#0c0c0d" }, layers: [], finish: {} };
  return { ...base, id: makeId(), changed: new Date().toISOString() };
}
export function keep(value) {
  try { localStorage.setItem(DRAFT + value.id, JSON.stringify(value)); } catch { /* storage is full: GitHub still gets it */ }
}
export const drop = (id) => localStorage.removeItem(DRAFT + id);
export async function newest(id) {
  const draft = JSON.parse(localStorage.getItem(DRAFT + id) || "null");
  const path = `designs/${id}/design.json`;
  if (!store.files.has(path)) {
    if (draft) return draft;
    throw new Error("This poster does not exist any more.");
  }
  const saved = await store.readJson(path);
  return draft && draft.changed > saved.changed ? draft : saved;
}

/* ---------- state ---------- */

let design = null, root = null, ui = {};
let chosen = new Set();
let zoom = 1, panX = 0, panY = 0, fitted = true;
let history = [], step = 0, saved = "", saveTimer = 0, saving = null, polling = 0;
let panel = "assets", category = "", search = "", quickId = null, editing = null, frame = 0, clipboard = [];
let life = null;  // ends all listeners of this page

const layerOf = (id) => design.layers.find((layer) => layer.id === id);
const selection = () => design.layers.filter((layer) => chosen.has(layer.id));
const single = () => (chosen.size === 1 ? layerOf([...chosen][0]) : null);

const snapshot = () => JSON.stringify({ ...design, changed: "" });
function commit() {
  const now = snapshot();
  if (now === history[step]) return;
  history = [...history.slice(Math.max(0, step - 80), step + 1), now];
  step = history.length - 1;
  touched();
}
function touched() {
  design.changed = new Date().toISOString();
  keep(design);
  showState();
  saveSoon();
  ui.undo.disabled = step === 0;
  ui.redo.disabled = step === history.length - 1;
}
// older texts got a new frame while drawing: that belongs to the same step
let renewing = 0;
export function renewed() {
  clearTimeout(renewing);
  renewing = setTimeout(() => { if (!design) return; history[step] = snapshot(); touched(); redraw(); drawSettings(); }, 50);
}
function travel(by) {
  if (editing) editing.finish();
  if (!history[step + by]) return;
  step += by;
  design = { ...JSON.parse(history[step]) };
  chosen = new Set([...chosen].filter(layerOf));
  ui.name.value = design.name;
  touched();
  fitted ? fit() : redraw();
  drawPanel();
  drawSettings();
}

// Saves by itself soon after a change, but not more often than GitHub likes.
let lastSave = 0;
function saveSoon(wait = 2000) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    if (saving) return saveSoon();
    try { await store_(); } catch { if (design) saveSoon(20000); }
  }, Math.max(wait, lastSave + 12000 - Date.now()));
}
const isSaved = () => snapshot() === saved;
const showState = () => { if (design) ui.status.textContent = saving ? "Saving…" : isSaved() ? "Saved" : "Edited"; };

function store_() {
  if (saving) return saving;
  if (isSaved()) { showState(); return Promise.resolve(); }
  const sending = snapshot(), value = clone(design);
  saving = store.write(`designs/${value.id}/design.json`, new Blob([`${JSON.stringify(value, null, 1)}\n`]), `Save ${value.name}`)
    .then(() => { if (design?.id === value.id) saved = sending; }, (error) => {
      say(`Not saved yet: ${error.message} Your work is kept in this browser.`, { bad: true, action: "Try again", run: () => save().catch(() => {}) });
      throw error;
    }).finally(() => { saving = null; lastSave = Date.now(); showState(); });
  showState();
  return saving;
}

// The small picture for the overview, only when it is out of date.
let pictured = "";
async function storePicture() {
  if (pictured === saved || editing) return;
  const now = saved, { id, name, w, h: tall } = design;
  const sheet = fx.canvas(480, 480 * tall / w), pen = sheet.getContext("2d");
  pen.imageSmoothingQuality = "high";
  pen.drawImage(ui.sheet, 0, 0, sheet.width, sheet.height);
  const blob = await new Promise((resolve) => sheet.toBlob(resolve, "image/webp", .85));
  if (blob) await store.write(`designs/${id}/thumb.webp`, blob, `Picture of ${name}`);
  pictured = now;
}

async function save() {
  clearTimeout(saveTimer);
  while (design && (saving || !isSaved())) await store_();
  showState();
  if (design) await storePicture().catch(() => {});  // without it the overview shows the last picture
}

/* ---------- drawing ---------- */

export function redraw() {
  if (!design || frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (!design) return;
    const sharp = zoom * Math.min(devicePixelRatio || 1, 2);
    const ppm = Math.min(sharp, 3600 / Math.max(design.w, design.h));
    try { render.draw(ui.sheet, design, ppm, { quickId, skipId: editing?.id }); } catch (error) { say(error.message, { bad: true }); }
    for (const node of [ui.sheet, ui.over]) {
      node.style.width = `${design.w * zoom}px`;
      node.style.height = `${design.h * zoom}px`;
      node.style.transform = `translate(${panX}px, ${panY}px)`;
    }
    ui.percent.textContent = `${Math.round(zoom / fitZoom() * 100)}%`;
    drawFrame();
    clearTimeout(painting);
    if (panel === "layers") painting = setTimeout(paintStack, 60);
  });
}
let painting = 0;

function fitZoom() {
  const { clientWidth: w, clientHeight: h } = ui.stage;
  const space = w < 600 ? 28 : 56;
  return Math.max(.1, Math.min((w - space * 2) / design.w, (h - space * 2) / design.h));
}
function fit() {
  zoom = fitZoom();
  panX = (ui.stage.clientWidth - design.w * zoom) / 2;
  panY = (ui.stage.clientHeight - design.h * zoom) / 2;
  fitted = true;
  redraw();
}
function zoomTo(value, x = ui.stage.clientWidth / 2, y = ui.stage.clientHeight / 2) {
  const next = clamp(value, fitZoom() * .3, 24);
  panX = x - (x - panX) * next / zoom;
  panY = y - (y - panY) * next / zoom;
  zoom = next;
  fitted = false;
  redraw();
}

// the frame around what is selected
function drawFrame() {
  const old = ui.over.querySelectorAll(".frame");
  old.forEach((node) => node.remove());
  for (const layer of selection()) {
    if (editing?.id === layer.id) continue;
    const only = chosen.size === 1 && !layer.locked;
    const box = h("div", { class: `frame ${layer.locked ? "locked" : ""}` });
    Object.assign(box.style, { width: `${layer.w * zoom}px`, height: `${layer.h * zoom}px`, transform: `translate(${(layer.x - layer.w / 2) * zoom}px, ${(layer.y - layer.h / 2) * zoom}px) rotate(${layer.rot}deg)` });
    if (only) {
      const sides = layer.type === "image" ? [] : layer.type === "text" ? ["e", "w"] : ["n", "e", "s", "w"];
      for (const name of [...sides, "nw", "ne", "se", "sw"]) box.append(h("i", { class: `grip ${name}`, "data-grip": name, css: { cursor: cursorOf(name, layer.rot) } }));
      box.append(h("i", { class: "grip turn", "data-grip": "turn", title: "Rotate" }));
    }
    ui.over.append(box);
  }
}
const cursorOf = (name, turn) => ["ns-resize", "nesw-resize", "ew-resize", "nwse-resize"][Math.round((["n", "ne", "e", "se", "s", "sw", "w", "nw"].indexOf(name) * 45 + turn + 720) / 45) % 4];

/* ---------- selecting, moving, resizing, turning ---------- */

function local(layer, x, y) {
  const turn = -layer.rot * Math.PI / 180, dx = x - layer.x, dy = y - layer.y;
  return [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)];
}
function hit(x, y) {
  for (const layer of [...design.layers].reverse()) {
    if (layer.hidden || layer.locked) continue;
    const [dx, dy] = local(layer, x, y), slack = 4 / zoom;
    if (Math.abs(dx) > layer.w / 2 + slack || Math.abs(dy) > layer.h / 2 + slack) continue;
    const made = render.cached(layer.id);
    if (layer.type === "image" && made) {  // clicks go through the clear parts of a cut-out
      const sx = (made.image.width - 2 * made.pad) / layer.w, sy = (made.image.height - 2 * made.pad) / layer.h;
      const px = ((layer.flipX ? -dx : dx) + layer.w / 2) * sx + made.pad, py = ((layer.flipY ? -dy : dy) + layer.h / 2) * sy + made.pad;
      const spot = made.image.getContext("2d").getImageData(Math.max(0, Math.round(px) - 3), Math.max(0, Math.round(py) - 3), 7, 7).data;
      let most = 0;
      for (let i = 3; i < spot.length; i += 4) most = Math.max(most, spot[i]);
      if (most < 16) continue;
    }
    return layer;
  }
  return null;
}
const point = (event) => {
  const box = ui.stage.getBoundingClientRect();
  return [(event.clientX - box.left - panX) / zoom, (event.clientY - box.top - panY) / zoom];
};

function select(ids, { quiet = false } = {}) {
  const next = new Set(ids);
  if (next.size === chosen.size && [...next].every((id) => chosen.has(id))) return;
  chosen = next;
  drawFrame();
  drawSettings();
  if (panel === "layers") drawPanel();
  if (!quiet && innerWidth < 900) root.classList.toggle("settings-open", chosen.size > 0);
}

function bounds(layer) {
  const turn = layer.rot * Math.PI / 180, c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
  const w = (layer.w * c + layer.h * s) / 2, tall = (layer.w * s + layer.h * c) / 2;
  return { x: [layer.x - w, layer.x, layer.x + w], y: [layer.y - tall, layer.y, layer.y + tall] };
}
function snap(moving, axis, size) {
  const margin = Math.min(design.w, design.h) * .05;
  const lines = [0, size / 2, size, margin, size - margin];
  for (const layer of design.layers) if (!chosen.has(layer.id) && !layer.hidden) lines.push(...bounds(layer)[axis]);
  let best = null;
  for (const line of lines) for (const own of moving) {
    const off = line - own;
    if (Math.abs(off) < 6 / zoom && (!best || Math.abs(off) < Math.abs(best.off) - .001)) best = { off, line };
  }
  return best;
}
function guides(x, y) {
  ui.over.querySelectorAll(".guide").forEach((node) => node.remove());
  if (x) ui.over.append(h("div", { class: "guide", css: { left: `${x.line * zoom}px`, top: "0", bottom: "0", width: "1px" } }));
  if (y) ui.over.append(h("div", { class: "guide", css: { top: `${y.line * zoom}px`, left: "0", right: "0", height: "1px" } }));
}

function press(event) {
  if (event.button === 1 || ui.space) return drag(event, panStart());
  if (event.button !== 0 || event.target.closest(".typing")) return;
  if (editing) editing.finish();
  const [x, y] = point(event);
  const grip = event.target.dataset?.grip, layer = single();
  if (grip && layer) return drag(event, grip === "turn" ? turnStart(layer) : sizeStart(layer, grip, x, y));
  let found = hit(x, y);
  // something already selected can be moved even where it lies under something else
  if (!event.shiftKey && layer && !layer.locked && found !== layer) {
    const [dx, dy] = local(layer, x, y);
    if (Math.abs(dx) < layer.w / 2 && Math.abs(dy) < layer.h / 2 && layer.type !== "image") found = layer;
  }
  if (!found) {
    if (!event.shiftKey) select([]);
    return event.pointerType === "touch" ? drag(event, panStart()) : undefined;
  }
  if (event.shiftKey) { const next = new Set(chosen); next.has(found.id) ? next.delete(found.id) : next.add(found.id); return select(next); }
  if (!chosen.has(found.id)) select([found.id], { quiet: true });
  drag(event, moveStart(x, y));
}

function drag(event, { move, end }) {
  event.preventDefault();
  document.activeElement?.blur?.();
  const stop = new AbortController(), startX = event.clientX, startY = event.clientY;
  let moved = false;
  ui.stage.setPointerCapture(event.pointerId);
  ui.stage.addEventListener("pointermove", (now) => {
    if (now.pointerId !== event.pointerId) return;
    if (!moved && Math.hypot(now.clientX - startX, now.clientY - startY) < 3) return;
    moved = true;
    move(now, ...point(now));
    redraw();
  }, { signal: stop.signal });
  const done = () => {
    stop.abort();
    guides();
    quickId = null;
    if (moved) { end?.(); commit(); drawSettings(); }
    else if (innerWidth < 900 && chosen.size) root.classList.add("settings-open");
    redraw();
  };
  for (const name of ["pointerup", "pointercancel"]) ui.stage.addEventListener(name, done, { signal: stop.signal });
}

function panStart() {
  let lastX = null, lastY;
  return { move(event) {
    if (lastX !== null) { panX += event.clientX - lastX; panY += event.clientY - lastY; fitted = false; }
    lastX = event.clientX; lastY = event.clientY;
  } };
}
function moveStart(startX, startY) {
  const start = selection().filter((layer) => !layer.locked).map((layer) => ({ layer, x: layer.x, y: layer.y }));
  return { move(event, x, y) {
    let dx = x - startX, dy = y - startY;
    if (event.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
    const shift = () => start.forEach((one) => { one.layer.x = one.x + dx; one.layer.y = one.y + dy; });
    shift();
    const free = event.ctrlKey || event.metaKey;
    const sx = !free && start.length === 1 && snap(bounds(start[0].layer).x, "x", design.w), sy = !free && start.length === 1 && snap(bounds(start[0].layer).y, "y", design.h);
    if (sx) dx += sx.off;
    if (sy) dy += sy.off;
    shift();
    guides(sx, sy);
  } };
}
function turnStart(layer) {
  return { move(event, x, y) {
    let turn = Math.atan2(y - layer.y, x - layer.x) * 180 / Math.PI - 90;
    const close = Math.round(turn / 45) * 45;
    if (event.shiftKey) turn = Math.round(turn / 15) * 15;
    else if (Math.abs(turn - close) < 2.5) turn = close;
    layer.rot = round(((turn + 540) % 360) - 180, .1);
  } };
}
function sizeStart(layer, grip, startX, startY) {
  const before = clone(layer), [gx, gy] = local(layer, startX, startY);
  const side = { x: grip.includes("e") ? 1 : grip.includes("w") ? -1 : 0, y: grip.includes("s") ? 1 : grip.includes("n") ? -1 : 0 };
  quickId = layer.id;
  return {
    move(event, x, y) {
      const middle = event.altKey, [px, py] = local(before, x, y);
      let w = before.w + (px - gx) * side.x * (middle ? 2 : 1), tall = before.h + (py - gy) * side.y * (middle ? 2 : 1);
      if (side.x && side.y && (layer.type !== "shape" || !event.shiftKey)) {
        const scale = Math.max(.02, Math.abs(side.x) && (Math.abs((w - before.w) / before.w) > Math.abs((tall - before.h) / before.h) ? w / before.w : tall / before.h));
        w = before.w * scale; tall = before.h * scale;
      }
      w = Math.max(1, w); tall = Math.max(1, tall);
      layer.w = w; layer.h = tall;
      if (layer.type === "text") {
        if (side.y) layer.size = before.size * w / before.w;
        else layer.stretch = before.stretch * w / before.w;
        layer.ox = before.ox * w / before.w;
        if (side.y) layer.oy = before.oy * w / before.w;
      }
      const turn = layer.rot * Math.PI / 180, sx = middle ? 0 : side.x * (w - before.w) / 2, sy = middle ? 0 : side.y * (tall - before.h) / 2;
      layer.x = before.x + sx * Math.cos(turn) - sy * Math.sin(turn);
      layer.y = before.y + sx * Math.sin(turn) + sy * Math.cos(turn);
    },
    end() { if (layer.type === "text") render.remeasure(layer); },
  };
}

/* ---------- typing right on the poster ---------- */

function type(layer) {
  if (editing) editing.finish();
  const field = h("textarea", { class: "typing", spellcheck: "false", "aria-label": "Text", value: layer.text });
  const lay = () => {
    const size = layer.size * zoom, stretch = layer.stretch ?? 1, wide = layer.w * zoom / stretch + size;
    const x = layer.align === "left" ? size / 2 : layer.align === "right" ? wide - size / 2 : wide / 2, y = render.firstBaseline(layer) * size;
    Object.assign(field.style, {
      font: `${layer.italic ? "italic " : ""}${layer.weight} ${size}px/${layer.leading} "${layer.font}"`, letterSpacing: `${layer.tracking * size}px`, textAlign: layer.align,
      color: layer.color, textTransform: layer.caps ? "uppercase" : "none", width: `${wide}px`, padding: `0 ${size / 2}px`, height: `${layer.text.split("\n").length * size * layer.leading + size * .3}px`,
      transform: `translate(${layer.x * zoom}px, ${layer.y * zoom}px) rotate(${layer.rot}deg) translate(${(layer.ox - layer.w / 2) * zoom}px, ${(layer.oy - layer.h / 2) * zoom}px) scaleX(${stretch}) translate(${-x}px, ${-y}px)`,
    });
  };
  field.addEventListener("input", () => { layer.text = field.value; fonts.load(layer).then(lay); render.remeasure(layer); lay(); });
  field.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.stopPropagation(); editing.finish(); } });
  field.addEventListener("blur", () => editing?.id === layer.id && editing.finish());
  editing = { id: layer.id, finish() {
    editing = null;
    field.remove();
    if (!layer.text.trim()) { design.layers = design.layers.filter((one) => one !== layer); chosen.delete(layer.id); }
    commit(); redraw(); drawSettings();
  } };
  lay();
  ui.over.append(field);
  field.focus();
  field.select();
  redraw();
}

/* ---------- adding things ---------- */

const common = { rot: 0, opacity: 1, blend: "normal", fx: {} };
function add(layer, { bottom = false } = {}) {
  const made = { id: makeId(), x: design.w / 2, y: design.h / 2, ...clone(common), ...layer };
  if (bottom) design.layers.unshift(made); else design.layers.push(made);
  chosen = new Set([made.id]);
  document.activeElement?.blur?.();  // so that Enter edits the new layer
  commit(); redraw(); drawSettings();
  if (panel === "layers") drawPanel();
  root.classList.remove("panel-open");
  return made;
}

const FULL = ["backgrounds", "textures", "overlays"];
async function addPicture(item, x, y) {
  try {
    const info = await store.readJson(`${item.path}/asset.json`);
    const shape = info.width / info.height, full = FULL.includes(item.category);
    const layer = { type: "image", path: item.path, name: info.title || item.title, blend: ["screen", "multiply"].includes(info.blend) ? info.blend : "normal" };
    if (full) {
      const w = design.w + 6, tall = design.h + 6;  // 3 mm over every edge for the cutter
      Object.assign(layer, shape > w / tall ? { w: tall * shape, h: tall } : { w, h: w / shape });
    } else {
      const size = Math.min(design.w * .62 / shape, design.h * .5);
      Object.assign(layer, { w: size * shape, h: size }, x === undefined ? {} : { x, y });
    }
    add(layer, { bottom: item.category === "backgrounds" });
  } catch (error) { say(error.message, { bad: true }); }
}

const TEXTS = [
  ["Big title", { text: "Title", font: "Inter Tight", weight: 600, size: 80, tracking: -.045, leading: .9 }],
  ["Serif title", { text: "pale title", font: "DM Serif Display", weight: 400, size: 84, tracking: -.02, leading: .9 }],
  ["Glowing serif", { text: "Where light\nbecomes\nmatter", font: "DM Serif Display", weight: 400, size: 62, tracking: -.01, leading: .88, align: "center", color: "#ffffff", fx: { glow: .8, glowSize: 3 } }],
  ["Tall upright", { text: "TALL", font: "Anton", weight: 400, size: 190, tracking: 0, leading: .95, rot: 90 }],
  ["Cropped lines", { text: "FIRST LINE RUNS OVER //\nSECOND LINE RUNS OVER\n// THIRD LINE RUNS OVER", font: "Archivo", weight: 700, size: 56, tracking: -.03, leading: .95, align: "center" }],
  ["Ornamental", { text: "The\nAstral", font: "Cinzel Decorative", weight: 700, size: 66, tracking: -.02, leading: .9, align: "center" }],
  ["Caption", { text: "Caption", font: "Inter Tight", weight: 500, size: 17, tracking: -.02, leading: 1.1 }],
  ["Small print", { text: "Small print", font: "Geist Mono", weight: 500, size: 6.5, tracking: 0, leading: 1.25 }],
];
async function addText(preset, x, y) {
  const layer = { type: "text", ...clone(common), italic: false, caps: false, align: "left", stretch: 1, color: isDark() ? "#f4f2ec" : "#0c0c0d", x: x ?? design.w / 2, y: y ?? design.h / 2, ...clone(preset) };
  await fonts.load(layer);
  render.measure(layer);
  add(layer);
}
const light = (hex) => { const [r, g, b] = fx.rgb(hex); return .2126 * r + .7152 * g + .0722 * b; };
const isDark = () => (design.bg.kind === "solid" ? light(design.bg.color) : design.bg.stops.reduce((sum, stop) => sum + light(stop.color), 0) / design.bg.stops.length) < .55;

const SHAPES = [
  ["Square", { shape: "rect", w: 160, h: 160 }], ["Circle", { shape: "ellipse", w: 160, h: 160 }], ["Triangle", { shape: "triangle", w: 160, h: 140 }],
  ["Line", { shape: "rect", w: 220, h: 1 }], ["Ring", { shape: "ellipse", w: 160, h: 160, stroke: 2 }], ["Pill", { shape: "rect", w: 180, h: 60, radius: 100 }],
  ["Half circle", { shape: "half", w: 200, h: 100 }], ["Quarter circle", { shape: "quarter", w: 150, h: 150 }], ["Arc", { shape: "arc", w: 220, h: 110, stroke: 2 }],
  ["Diamond", { shape: "diamond", w: 150, h: 150 }], ["Hexagon", { shape: "hexagon", w: 170, h: 147 }], ["Slanted bar", { shape: "slant", w: 200, h: 90 }],
  ["Peaks", { shape: "peaks", w: 320, h: 160 }], ["Striped sun", { shape: "sun", w: 200, h: 200 }], ["Snowflake", { shape: "snowflake", w: 120, h: 120, stroke: 2 }],
  ["Star", { shape: "star", w: 80, h: 80 }], ["Burst", { shape: "burst", w: 140, h: 140 }], ["Circles", { shape: "rings", w: 220, h: 220 }],
  ["Stripes", { shape: "stripes", w: 200, h: 200 }], ["Dots", { shape: "dots", w: 200, h: 200 }], ["Arrow", { shape: "arrow", w: 90, h: 40, stroke: 1.5 }],
  ["Frame", { shape: "rect", w: 0, h: 0, stroke: 1 }], ["Corners", { shape: "corners", w: 0, h: 0, stroke: 1 }], ["Cross", { shape: "cross", w: 14, h: 14, stroke: .6 }],
  ["Fade from below", { shape: "rect", w: 506, h: 350, fx: { fade: 1, fadeAngle: 0, fadeSoft: 1 } }],
];
function addShape(name, preset) {
  const inner = preset.w ? {} : { w: design.w * .9, h: design.h - design.w * .1 };
  if (preset.fx?.fade) Object.assign(inner, { w: design.w + 6, h: design.h / 2 + 3, y: design.h * .75 + 1.5 });
  add({ type: "shape", name, stroke: 0, radius: 0, fill: { kind: "solid", color: isDark() ? "#f4f2ec" : "#0c0c0d" }, ...preset, ...inner });
}

/* ---------- own pictures ---------- */

async function upload(list) {
  for (const file of list) {
    if (!file.type.startsWith("image/")) { say(`${file.name} is not a picture.`, { bad: true }); continue; }
    try {
      say(`Uploading ${file.name}…`);
      const picture = await createImageBitmap(file);
      const smaller = (longest, quality) => {
        const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
        const sheet = fx.canvas(picture.width * scale, picture.height * scale), pen = sheet.getContext("2d");
        pen.imageSmoothingQuality = "high";
        pen.drawImage(picture, 0, 0, sheet.width, sheet.height);
        return new Promise((resolve) => sheet.toBlob(resolve, "image/webp", quality));
      };
      const kind = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" }[file.type];
      const small = kind && file.size < 3e7;
      const title = file.name.replace(/\.[^.]+$/, "");
      const id = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "picture"}-${makeId().slice(0, 4)}`;
      const folder = `uploads/${id}`, info = { id, title, category: "uploads", width: picture.width, height: picture.height, credits: [] };
      await store.write(`${folder}/full.${small ? kind : "webp"}`, small ? file : await smaller(12000, .95), `Upload ${title}`);
      await store.write(`${folder}/preview.webp`, await smaller(1600, .9), `Upload ${title}`);
      await store.write(`${folder}/asset.json`, new Blob([JSON.stringify(info)]), `Upload ${title}`);
      await store.write(`${folder}/thumb.webp`, await smaller(400, .8), `Upload ${title}`);
      say(`${title} is ready`);
      if (design && panel === "uploads") drawPanel();
    } catch (error) { say(`Not uploaded: ${error.message}`, { bad: true }); }
  }
}

/* ---------- left side ---------- */

const PANELS = { assets: ["Assets", "assets"], text: ["Text", "text"], shapes: ["Shapes", "shapes"], backdrop: ["Background", "backdrop"], uploads: ["Uploads", "upload"], layers: ["Layers", "layers"] };
const SEEN = "posters.seen";
const seen = new Set(JSON.parse(localStorage.getItem(SEEN) || "[]"));
let fresh = new Set();  // assets that arrived since the last visit
function noteFresh() {
  const all = store.library().map((item) => item.path);
  const first = !seen.size;
  for (const path of all) if (!seen.has(path)) { if (!first) fresh.add(path); seen.add(path); }
  localStorage.setItem(SEEN, JSON.stringify([...seen]));
}

function pictures(items) {
  return h("ul", { class: "grid" }, items.map((item) => h("li", {}, h("button", {
    type: "button", class: `thing ${item.category}`, draggable: "true", title: item.title, "aria-label": item.title,
    onclick: () => addPicture(item),
    ondragstart: (event) => { event.dataTransfer.setData("text/plain", item.path); event.dataTransfer.effectAllowed = "copy"; },
  }, lazy(() => store.url(`${item.path}/thumb.webp`)), fresh.has(item.path) ? h("span", { class: "new" }, "New") : null))));
}

const views = {
  assets() {
    const list = h("div", {});
    const show = () => {
      const words = search.toLowerCase().split(/\s+/).filter(Boolean);
      const items = store.library().filter((item) => (!category || item.category === category) && words.every((word) => `${item.title} ${item.category}`.toLowerCase().includes(word)))
        .sort((a, b) => fresh.has(b.path) - fresh.has(a.path) || a.title.localeCompare(b.title));
      list.replaceChildren(items.length ? pictures(items) : h("p", { class: "empty" }, store.library().length ? "Nothing found." : "The first assets are on their way. They appear here as soon as they are finished."));
    };
    show();
    const names = store.categories();
    return [
      h("input", { type: "search", placeholder: "Search assets", "aria-label": "Search assets", value: search, oninput: (event) => { search = event.target.value; show(); } }),
      names.length > 1 ? h("div", { class: "chips" }, ["", ...names].map((name) => h("button", { type: "button", "aria-pressed": String(name === category), onclick: () => { category = name; drawPanel(); } }, name ? name[0].toUpperCase() + name.slice(1) : "All"))) : null,
      list,
    ];
  },
  text: () => h("ul", { class: "texts" }, TEXTS.map(([name, preset]) => {
    const sample = h("span", { css: { "font-family": `"${preset.font}"`, "font-weight": preset.weight, "letter-spacing": `${preset.tracking}em` } }, name);
    fonts.load({ font: preset.font, weight: preset.weight, italic: false, text: name });
    return h("li", {}, h("button", { type: "button", onclick: () => addText(preset) }, sample));
  })),
  shapes: () => h("ul", { class: "grid three" }, SHAPES.map(([name, preset]) => h("li", {}, h("button", { type: "button", class: "thing shape", title: name, "aria-label": name, onclick: () => addShape(name, preset) }, render.sample(preset, 96))))),
  backdrop: () => [
    h("ul", { class: "grid three" }, Object.entries(fx.SKIES).map(([name, sky]) => {
      const picture = fx.gradient(sky, 120, 168);
      return h("li", {}, h("button", { type: "button", class: "thing sky", title: name, "aria-label": name, onclick: () => { design.bg = clone(sky); commit(); redraw(); drawPanel(); drawSettings(); } }, picture));
    })),
    backgroundFill(),
  ],
  uploads: () => {
    const field = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: (event) => upload([...event.target.files]) });
    const items = store.library("uploads");
    return [field, h("button", { type: "button", class: "outline wide", onclick: () => field.click() }, icon("upload"), "Upload pictures"), items.length ? pictures(items) : h("p", { class: "empty" }, "Or drop pictures onto the poster.")];
  },
  layers: stack,
};

const backgroundFill = () => fillControls(() => design.bg, (fill) => { design.bg = fill; }, () => { if (panel === "backdrop") drawPanel(); drawSettings(); });

const nameOf = (layer) => (layer.type === "text" ? layer.text.replace(/\s+/g, " ").trim().slice(0, 40) : layer.name) || "Layer";
// The layers as sheets above each other, the front one on top. Dragging a sheet moves the layer, and the poster follows at once.
function stack() {
  const count = design.layers.length;
  const step_ = count > 9 ? 44 : 60, ratio = Math.sqrt(design.w / design.h / (5 / 7)), wide = 92 * ratio, tall = wide * design.h / design.w;
  const place = (row, level) => row.style.setProperty("--y", `${level * step_}px`);
  const list = h("ol", { class: "stack", css: { height: `${count * step_ + 128}px`, "--step": `${step_}px`, "--w": `${wide}px`, "--h": `${tall}px` } });
  const sheet = (layer) => h("span", { class: "leaf" }, h("canvas", { width: Math.round(wide * 2), height: Math.round(tall * 2), "data-layer": layer?.id || "" }));
  const rows = new Map();

  const lift = (layer, row) => (event) => {
    if (event.button !== 0 || event.target.closest(".icon")) return;
    const startY = event.clientY + ui.panel.scrollTop, from = design.layers.length - 1 - design.layers.indexOf(layer), stop = new AbortController();
    let moving = false, pointer = event.clientY, scroll = 0;
    const follow = () => {
      const y = Math.min((design.layers.length - 1) * step_, Math.max(0, from * step_ + pointer + ui.panel.scrollTop - startY)), level = Math.round(y / step_);
      row.style.setProperty("--y", `${y}px`);
      const now = design.layers.length - 1 - design.layers.indexOf(layer);
      if (level === now) return;
      const order_ = design.layers.filter((one) => one !== layer);
      order_.splice(design.layers.length - 1 - level, 0, layer);
      design.layers = order_;
      [...order_].reverse().forEach((one, i) => { const other = rows.get(one.id); other.style.zIndex = order_.length - i; if (one !== layer) place(other, i); });
      redraw();
    };
    list.setPointerCapture(event.pointerId);
    list.addEventListener("pointermove", (now) => {
      if (now.pointerId !== event.pointerId) return;
      pointer = now.clientY;
      if (!moving) {
        if (Math.abs(pointer + ui.panel.scrollTop - startY) < 4) return;
        moving = true;
        list.classList.add("moving");
        row.classList.add("lifted");
        scroll = setInterval(() => {  // long stacks scroll when the sheet is held near the end of the panel
          const box = ui.panel.getBoundingClientRect(), by = pointer < box.top + 40 ? -8 : pointer > box.bottom - 40 ? 8 : 0;
          if (by) { ui.panel.scrollTop += by; follow(); }
        }, 16);
      }
      follow();
    }, { signal: stop.signal });
    const end = () => {
      stop.abort();
      clearInterval(scroll);
      if (!moving) return select(event.shiftKey ? [...chosen, layer.id] : [layer.id]);
      list.classList.remove("moving");
      row.classList.remove("lifted");
      place(row, design.layers.length - 1 - design.layers.indexOf(layer));
      commit();
      chosen = new Set([layer.id]);
      drawFrame(); drawSettings();
      setTimeout(() => { if (design && panel === "layers") drawPanel(); }, 260);
    };
    for (const name of ["pointerup", "pointercancel"]) list.addEventListener(name, end, { signal: stop.signal });
  };

  [...design.layers].reverse().forEach((layer, i) => {
    const row = h("li", { class: `level ${chosen.has(layer.id) ? "on" : ""} ${layer.hidden ? "off" : ""}` },
      h("button", { type: "button", class: "pick", title: "Drag up or down", onclick: (event) => { if (!event.detail) select([layer.id]); } }, sheet(layer), h("span", { class: "tag" }, nameOf(layer))),
      h("span", { class: "marks" },
        iconButton(layer.locked ? "lock" : "unlock", layer.locked ? "Unlock" : "Lock", { "aria-pressed": String(Boolean(layer.locked)), onclick: () => { layer.locked = !layer.locked; commit(); redraw(); drawPanel(); drawSettings(); } }),
        iconButton(layer.hidden ? "hidden" : "eye", layer.hidden ? "Show" : "Hide", { "aria-pressed": String(Boolean(layer.hidden)), onclick: () => { layer.hidden = !layer.hidden; commit(); redraw(); drawPanel(); } })));
    row.style.zIndex = count - i;
    place(row, i);
    row.addEventListener("pointerdown", lift(layer, row));
    rows.set(layer.id, row);
    list.append(row);
  });
  const ground = h("li", { class: "level ground" }, h("button", { type: "button", class: "pick", title: "Change the background", onclick: () => { panel = "backdrop"; drawPanel(); } }, sheet(null), h("span", { class: "tag" }, "Background")));
  place(ground, count);
  list.append(ground);
  requestAnimationFrame(paintStack);
  return list;
}
function paintStack() {
  if (design && panel === "layers") for (const sheet of ui.panel.querySelectorAll("canvas[data-layer]")) {
    const layer = layerOf(sheet.dataset.layer);
    if (layer || !sheet.dataset.layer) render.single(sheet, design, layer);
  }
}

function drawPanel() {
  for (const button of ui.rail.children) button.setAttribute("aria-pressed", String(button.dataset.panel === panel));
  const top = ui.panel.scrollTop;
  ui.panel.replaceChildren(...[views[panel]()].flat().filter(Boolean));
  ui.panel.scrollTop = top;
}

/* ---------- controls ---------- */

// Each control changes the poster while it moves and saves one step when it is let go.
function slider(label, get, set, { min = 0, max = 1, unit = "", scale = 1, digits = 0, step: by = (max - min) / 200, rest = min } = {}) {
  const show = (value) => (value * scale).toFixed(digits);
  const number = h("input", { type: "text", inputmode: "decimal", value: show(get()), "aria-label": `${label}${unit ? `, ${unit}` : ""}` });
  const range = h("input", { type: "range", min, max, step: by, value: get(), "aria-label": label });
  const paint = () => range.style.setProperty("--at", `${clamp((get() - min) / (max - min), 0, 1) * 100}%`);
  range.addEventListener("input", () => { set(Number(range.value)); number.value = show(get()); paint(); redraw(); });
  range.addEventListener("change", commit);
  range.addEventListener("dblclick", () => { set(rest); range.value = rest; number.value = show(rest); paint(); redraw(); commit(); });
  number.addEventListener("focus", () => number.select());
  number.addEventListener("change", () => {
    const value = parseFloat(number.value.replace(",", ".")) / scale;
    if (Number.isFinite(value)) set(value);
    number.value = show(get()); range.value = get(); paint(); redraw(); commit();
  });
  paint();
  return h("div", { class: "slider" }, h("span", { class: "label" }, label), h("span", { class: "number" }, number, unit ? h("span", {}, unit) : null), range);
}
const isColor = (text) => /^#[0-9a-f]{6}$/i.test(text);
function swatch(label, get, set) {
  const pick = h("input", { type: "color", value: get(), "aria-label": label });
  const text = h("input", { type: "text", value: get(), "aria-label": `${label}, code`, spellcheck: "false" });
  pick.addEventListener("input", () => { set(pick.value); text.value = pick.value; redraw(); });
  pick.addEventListener("change", commit);
  text.addEventListener("change", () => { const value = text.value.trim().replace(/^#?/, "#"); if (isColor(value)) { set(value); pick.value = value; redraw(); commit(); } else text.value = get(); });
  return h("div", { class: "swatch" }, h("span", { class: "label" }, label), pick, text);
}
function choice(label, options, get, set) {
  const field = h("select", { "aria-label": label, onchange: (event) => { set(event.target.value); redraw(); commit(); } }, options.map(([value, name]) => h("option", { value, selected: String(value) === String(get()) }, name)));
  return h("label", { class: "choice" }, h("span", { class: "label" }, label), h("span", { class: "picker" }, field, icon("chevron")));
}
const segments = (label, options, get, set) => h("div", { class: "segments", role: "group", "aria-label": label }, options.map(([value, name, sign]) => h("button", { type: "button", title: name, "aria-label": sign ? name : null, "aria-pressed": String(get() === value), onclick: () => { set(value); redraw(); commit(); drawSettings(); } }, sign ? icon(sign) : name)));

const opened = new Set(JSON.parse(localStorage.getItem("posters.opened") || '["Text","Fill","Colour"]'));
const section = (name, active, ...children) => h("details", { open: opened.has(name), ontoggle: (event) => { event.target.open ? opened.add(name) : opened.delete(name); localStorage.setItem("posters.opened", JSON.stringify([...opened])); } },
  h("summary", {}, h("span", {}, name), active ? h("i", { class: "active", title: "In use" }) : null, icon("chevron")), h("div", { class: "fields" }, children));

// colours along a line: click the bar to add one, drag to move, pull away to remove
function stopsControl(list, onChange) {
  let current = 0;
  const bar = h("div", { class: "stops" }), below = h("div", {});
  const show = () => {
    const picture = fx.gradient({ kind: "linear", angle: 90, stops: list }, 240, 1);
    bar.replaceChildren(picture, ...list.map((stop, i) => h("button", { type: "button", class: i === current ? "on" : "", "aria-label": `Colour at ${Math.round(stop.at * 100)}%`, css: { left: `${stop.at * 100}%`, "--c": stop.color },
      onpointerdown: (event) => {
        event.stopPropagation(); event.preventDefault();
        current = i; show();
        const box = bar.getBoundingClientRect(), stop_ = new AbortController(); let gone = false;
        addEventListener("pointermove", (now) => {
          gone = list.length > 2 && Math.abs(now.clientY - box.top - box.height / 2) > 48;
          stop.at = round(clamp((now.clientX - box.left) / box.width, 0, 1), .005);
          show(); bar.children[list.indexOf(stop) + 1]?.classList.toggle("gone", gone); onChange(); redraw();
        }, { signal: stop_.signal });
        addEventListener("pointerup", () => { stop_.abort(); if (gone) { list.splice(list.indexOf(stop), 1); current = 0; } show(); onChange(); redraw(); commit(); }, { signal: stop_.signal });
      } })));
    below.replaceChildren(swatch("Colour", () => list[current].color, (value) => { list[current].color = value; show(); onChange(); }));
  };
  bar.addEventListener("pointerdown", (event) => {
    if (list.length >= 12) return;
    const box = bar.getBoundingClientRect(), at = clamp((event.clientX - box.left) / box.width, 0, 1);
    const picture = fx.gradient({ kind: "linear", angle: 90, stops: list }, 240, 1);
    const [r, g, b] = picture.getContext("2d").getImageData(Math.min(239, Math.floor(at * 240)), 0, 1, 1).data;
    list.push({ at, color: `#${[r, g, b].map((part) => part.toString(16).padStart(2, "0")).join("")}` });
    current = list.length - 1;
    show(); onChange(); redraw(); commit();
  });
  show();
  return h("div", { class: "fields" }, bar, below);
}

function fillControls(get, set, again, { plain = true } = {}) {
  const fill = get();
  const kinds = [["solid", "Colour"], ["linear", plain ? "Gradient" : "Straight"], ["radial", "Round"]].slice(plain ? 0 : 1);
  const change = (kind) => {
    const color = fill.color || fill.stops?.[0].color || "#0c0c0d";
    if (kind === "solid") set({ kind, color });
    else set({ angle: 0, curve: 0, x: .5, y: .5, ...fill, kind, stops: fill.stops || [{ at: 0, color }, { at: 1, color: light(color) > .5 ? "#1a2263" : "#ff6a13" }] });
    redraw(); commit(); again();
  };
  return h("div", { class: "fields" },
    h("div", { class: "segments", role: "group", "aria-label": "Fill" }, kinds.map(([kind, name]) => h("button", { type: "button", "aria-pressed": String(fill.kind === kind), onclick: () => change(kind) }, name))),
    fill.kind === "solid" ? swatch("Colour", () => get().color, (value) => { get().color = value; }) : [
      stopsControl(fill.stops, () => {}),
      fill.kind === "linear" ? [slider("Angle", () => fill.angle, (value) => { fill.angle = value; }, { min: -180, max: 180, unit: "°", step: 1, rest: 0 }), slider("Curve", () => fill.curve, (value) => { fill.curve = value; }, { max: 1, scale: 100, unit: "%" })] : null,
      slider("Left to right", () => fill.x, (value) => { fill.x = value; }, { min: -.5, max: 1.5, scale: 100, unit: "%", rest: .5 }),
      slider("Up and down", () => fill.y, (value) => { fill.y = value; }, { min: -.5, max: 1.5, scale: 100, unit: "%", rest: .5 }),
    ]);
}

/* ---------- effects ---------- */

function effects(holder, whole) {
  const value = holder[whole ? "finish" : "fx"];
  const on = (...names) => names.some((name) => value[name]);
  const knob = (label, name, options = {}, start = 0) => slider(label, () => value[name] ?? start, (next) => { value[name] = next; }, { rest: start, ...options });
  const percent = { scale: 100, unit: "%" }, both = { min: -1, max: 1, ...percent }, mm = (max) => ({ max, unit: "mm", digits: 1 });
  const redo = () => { redraw(); commit(); drawSettings(); };
  const mode = value.paint ? (value.paint.flat ? "flat" : "tint") : value.map ? "map" : value.gradient ? "gradient" : "";
  const setMode = (next) => {
    const color = value.paint?.color || "#ff5a1f";
    delete value.paint; delete value.map; delete value.gradient;
    if (next === "map") value.map = clone(fx.MAPS.Ember);
    else if (next === "gradient") value.gradient = { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: clone(fx.SKIES.Sundown.stops), shade: holder.type === "image" && !holder.path.includes("/silhouettes/") };
    else if (next) value.paint = { color, flat: next === "flat" };
  };
  const recolor = [segments("Recolour", [["", "Original"], ["tint", "Tint"], ["flat", "Flat"], ...(whole || holder.type === "shape" ? [] : [["gradient", "Gradient"]]), ["map", "Duotone"]], () => mode, setMode)];
  if (value.paint) recolor.push(swatch("Colour", () => value.paint.color, (next) => { value.paint.color = next; }));
  const samples = (used, put) => h("ul", { class: "maps" }, Object.entries(fx.MAPS).map(([name, list]) => h("li", {}, h("button", { type: "button", title: name, "aria-label": name, "aria-pressed": String(JSON.stringify(used) === JSON.stringify(list)), onclick: () => { put(clone(list)); redo(); } }, fx.gradient({ kind: "linear", angle: 0, stops: list }, 24, 24)))));
  if (value.map) recolor.push(h("p", { class: "label" }, "The left colour goes into the dark parts, the right one into the light parts."), samples(value.map, (list) => { value.map = list; }), stopsControl(value.map, () => {}));
  if (value.gradient) recolor.push(samples(value.gradient.stops, (list) => { value.gradient.stops = list; }), fillControls(() => value.gradient, (fill) => { value.gradient = fill; }, drawSettings, { plain: false }),
    holder.type === "image" ? segments("Light and shade", [[true, "Keep shading"], [false, "Flat"]], () => Boolean(value.gradient.shade), (next) => { value.gradient.shade = next; }) : null);
  if (mode && mode !== "gradient") recolor.push(knob("Amount", "mapAmount", percent, 1));
  if (!mode && holder.type === "image") recolor.push(partsControl(holder));
  return [
    section("Colour", on("map", "paint", "gradient", "parts", "hue", "exposure", "contrast", "saturation"), recolor,
      mode ? null : knob("Hue", "hue", { min: -180, max: 180, unit: "°", step: 1 }), knob("Brightness", "exposure", { min: -2, max: 2, scale: 50 }), knob("Contrast", "contrast", both), knob("Saturation", "saturation", both)),
    section("Halftone", on("tone"), segments("Pattern", [["", "Off"], ["dots", "Dots"], ["lines", "Lines"], ["contours", "Relief"]], () => value.tone || "", (next) => { value.tone = next; if (next && whole && !value.toneFill) value.toneFill = "#f4f2ec"; }),
      value.tone ? [knob("Size", "toneSize", { min: .4, max: 15, unit: "mm", digits: 1 }, 2), knob("Angle", "toneAngle", { min: 0, max: 180, unit: "°", step: 1 }, 45), knob("Amount", "toneAmount", percent, 1),
        segments("Print", [["dark", "Dark parts"], ["light", "Light parts"]], () => value.toneInk || "dark", (next) => { value.toneInk = next; }),
        whole ? null : segments("Gaps", [["", "Clear gaps"], ["fill", "Filled gaps"]], () => (value.toneFill ? "fill" : ""), (next) => { value.toneFill = next ? "#f4f2ec" : ""; }),
        value.toneFill ? swatch("Gap colour", () => value.toneFill, (next) => { value.toneFill = next; }) : null] : null),
    section("Blur", on("blur", "motion"), knob("Blur", "blur", mm(30)), knob("Motion", "motion", mm(60)), value.motion ? knob("Direction", "motionAngle", { min: -90, max: 90, unit: "°", step: 1 }) : null),
    section("Grain and screen", on("grain", "dust", "scan", "split", "waves", "pixel"), knob("Grain", "grain", percent), knob("Grain size", "grainSize", { min: .15, max: 2, unit: "mm", digits: 2 }, .35), knob("Dust and scratches", "dust", percent),
      knob("Scan lines", "scan", percent), knob("Line height", "scanSize", { min: .5, max: 8, unit: "mm", digits: 1 }, 1.2), knob("Wobble", "waves", mm(20)), knob("Colour split", "split", mm(8)), knob("Pixels", "pixel", mm(20))),
    whole ? null : section("Glow and shadow", on("glow", "shadow"), knob("Glow", "glow", percent), value.glow ? [knob("Glow size", "glowSize", { min: .5, max: 40, unit: "mm", digits: 1 }, 8), swatch("Glow colour", () => value.glowColor || "#ffffff", (next) => { value.glowColor = next; })] : null,
      knob("Shadow", "shadow", percent), value.shadow ? [knob("Shadow size", "shadowSize", { min: .5, max: 40, unit: "mm", digits: 1 }, 6), knob("Shadow drop", "shadowDrop", { min: -40, max: 40, unit: "mm", digits: 1 }, 4), swatch("Shadow colour", () => value.shadowColor || "#000000", (next) => { value.shadowColor = next; })] : null),
    whole ? null : section("Fade out", on("fade"), knob("Fade", "fade", percent), knob("Softness", "fadeSoft", percent, .5), knob("Direction", "fadeAngle", { min: -180, max: 180, unit: "°", step: 1 }, 180)),
  ];
}

// the main colours of a picture, each of them can be changed on its own
const palettes = new Map();
let waiting = false;  // the settings were drawn before the picture had loaded
export function loaded() { redraw(); if (waiting) { waiting = false; drawSettings(); } }
function partsControl(layer) {
  const picture = render.picture(layer);
  if (!picture) { waiting = true; return null; }
  if (!palettes.has(layer.path)) palettes.set(layer.path, fx.mainColors(picture));
  const parts = () => layer.fx.parts || palettes.get(layer.path).map((color) => ({ from: color, to: color }));
  const changed = layer.fx.parts?.some((part) => part.from !== part.to);
  return h("div", { class: "parts" }, h("span", { class: "label" }, "Its colours"),
    changed ? h("button", { type: "button", class: "reset", onclick: () => { delete layer.fx.parts; redraw(); commit(); drawSettings(); } }, "Reset") : null,
    h("div", { class: "part-list" }, parts().map((part, i) => h("input", { type: "color", value: part.to, title: "Change this colour", "aria-label": `Colour ${i + 1}`,
      oninput: (event) => { layer.fx.parts = parts(); layer.fx.parts[i].to = event.target.value; redraw(); }, onchange: () => { commit(); drawSettings(); } }))));
}

/* ---------- right side ---------- */

const BLENDS = [["normal", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["soft-light", "Soft light"], ["hard-light", "Hard light"], ["lighten", "Lighten"], ["darken", "Darken"], ["color-dodge", "Dodge"], ["difference", "Difference"], ["color", "Colour"], ["luminosity", "Luminosity"]];

function act(change) { change(); commit(); redraw(); drawSettings(); if (panel === "layers") drawPanel(); }
const removeChosen = () => act(() => { design.layers = design.layers.filter((layer) => !chosen.has(layer.id) || layer.locked); chosen = new Set(); root.classList.remove("settings-open"); });
function paste(list, shift = 10) {
  if (!list.length) return;
  act(() => { const made = list.map((layer) => ({ ...clone(layer), id: makeId(), x: layer.x + shift, y: layer.y + shift, locked: false })); design.layers.push(...made); chosen = new Set(made.map((layer) => layer.id)); });
}
function order(by) {
  act(() => {
    const list = design.layers, moving = selection();
    for (const layer of by > 0 ? moving.reverse() : moving) {
      const from = list.indexOf(layer), to = clamp(from + by, 0, list.length - 1);
      list.splice(from, 1); list.splice(to, 0, layer);
    }
  });
}

function drawSettings() {
  if (!design) return;
  const layers = selection(), layer = single();
  const top = ui.settings.scrollTop;
  let parts;
  if (!layers.length) {
    const size = Object.entries(render.FORMATS).find(([, [w, tall]]) => w === design.w && tall === design.h)?.[0];
    parts = [
      h("h2", {}, "Whole poster"),
      h("div", { class: "fields" }, choice("Size", Object.keys(render.FORMATS).map((name) => [name, name]), () => size, (name) => { resize(...render.FORMATS[name]); })),
      h("p", { class: "label" }, "Background"), backgroundFill(), h("p", { class: "label" }, "Look"),
      h("div", { class: "chips" }, Object.entries(fx.FINISHES).map(([name, finish]) => h("button", { type: "button", "aria-pressed": String(JSON.stringify(finish) === JSON.stringify(design.finish)), onclick: () => { design.finish = clone(finish); redraw(); commit(); drawSettings(); } }, name))),
      effects(design, true),
    ];
  } else {
    const tools = h("div", { class: "tools" },
      iconButton("copy", "Duplicate (Ctrl D)", { onclick: () => paste(layers) }),
      iconButton("up", "Forward ( ] )", { onclick: () => order(1) }), iconButton("down", "Backward ( [ )", { onclick: () => order(-1) }),
      iconButton("middleX", "Centre left to right", { onclick: () => act(() => layers.forEach((one) => { one.x = design.w / 2; })) }), iconButton("middleY", "Centre up and down", { onclick: () => act(() => layers.forEach((one) => { one.y = design.h / 2; })) }),
      layer ? iconButton(layer.locked ? "lock" : "unlock", layer.locked ? "Unlock" : "Lock", { onclick: () => act(() => { layer.locked = !layer.locked; }) }) : null,
      iconButton("trash", "Delete", { onclick: removeChosen }));
    const every = (name, value) => layers.forEach((one) => { one[name] = value; });
    parts = [
      h("h2", {}, layer ? nameOf(layer) : `${layers.length} selected`), tools,
      layer?.type === "text" ? textControls(layer) : null,
      layer?.type === "shape" ? section("Fill", false, fillControls(() => layer.fill, (fill) => { layer.fill = fill; }, drawSettings),
        slider("Outline", () => layer.stroke, (value) => { layer.stroke = value; }, { max: 20, unit: "mm", digits: 1 }), layer.shape === "rect" ? slider("Round corners", () => layer.radius, (value) => { layer.radius = value; }, { max: 100, unit: "mm" }) : null) : null,
      layer?.type === "image" ? pictureInfo(layer) : null,
      h("div", { class: "fields" }, slider("Opacity", () => layers[0].opacity, (value) => every("opacity", clamp(value, 0, 1)), { scale: 100, unit: "%", rest: 1 }), choice("Blend", BLENDS, () => layers[0].blend, (value) => every("blend", value)),
        layer ? slider("Rotation", () => layer.rot, (value) => { layer.rot = value; }, { min: -180, max: 180, unit: "°", step: 1, rest: 0, digits: 1 }) : null),
      layer ? effects(layer, false) : null,
    ];
  }
  ui.settings.replaceChildren(h("button", { type: "button", class: "icon shut", "aria-label": "Close", onclick: () => root.classList.remove("settings-open") }, icon("close")), ...parts.flat(Infinity).filter(Boolean));
  ui.settings.scrollTop = top;
}

function resize(w, tall) {
  const scale = Math.min(w / design.w, tall / design.h), dx = (w - design.w * scale) / 2, dy = (tall - design.h * scale) / 2;
  for (const layer of design.layers) {
    layer.x = layer.x * scale + dx; layer.y = layer.y * scale + dy; layer.w *= scale; layer.h *= scale;
    for (const name of ["size", "stroke", "radius", "ox", "oy"]) if (layer[name]) layer[name] *= scale;
  }
  design.w = w; design.h = tall;
  fit();
  drawSettings();
}

function textControls(layer) {
  const font = fonts.fontOf(layer.font);
  const change = (work) => { work(); fonts.load(layer).then(() => { render.remeasure(layer); redraw(); commit(); drawSettings(); }); };
  const tune = (name) => (value) => { layer[name] = value; render.remeasure(layer); };
  const names = { 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black" };
  return section("Text", false,
    h("textarea", { rows: 2, "aria-label": "Text", value: layer.text, oninput: (event) => { layer.text = event.target.value; render.remeasure(layer); redraw(); }, onchange: commit }),
    h("button", { type: "button", class: "font", "aria-label": `Font: ${layer.font}`, onclick: () => chooseFont(layer, change) }, h("span", { css: { "font-family": `"${layer.font}"` } }, layer.font), icon("chevron")),
    font.weights.length > 1 ? h("label", { class: "choice" }, h("span", { class: "label" }, "Weight"), h("span", { class: "picker" }, h("select", { onchange: (event) => change(() => { layer.weight = Number(event.target.value); }) }, font.weights.map((weight) => h("option", { value: weight, selected: weight === layer.weight }, names[weight]))), icon("chevron"))) : null,
    h("div", { class: "row" },
      segments("Alignment", [["left", "Left", "left"], ["center", "Centre", "center"], ["right", "Right", "right"]], () => layer.align, (value) => { layer.align = value; render.measure(layer); }),
      h("div", { class: "segments" }, h("button", { type: "button", "aria-pressed": String(Boolean(layer.caps)), title: "Capitals", onclick: () => change(() => { layer.caps = !layer.caps; }) }, "AA"),
        font.italic ? h("button", { type: "button", class: "slanted", "aria-pressed": String(Boolean(layer.italic)), title: "Italic", onclick: () => change(() => { layer.italic = !layer.italic; }) }, "I") : null)),
    swatch("Colour", () => layer.color, (value) => { layer.color = value; }),
    slider("Size", () => layer.size, tune("size"), { min: 3, max: 400, unit: "mm", digits: 1 }),
    slider("Letter spacing", () => layer.tracking, tune("tracking"), { min: -.15, max: 1, scale: 100, rest: 0 }),
    slider("Line spacing", () => layer.leading, tune("leading"), { min: .5, max: 2.5, digits: 2, rest: 1 }),
    slider("Width", () => layer.stretch ?? 1, tune("stretch"), { min: .3, max: 3, scale: 100, unit: "%", rest: 1 }),
    slider("Outline", () => layer.outline || 0, (value) => { layer.outline = value; }, { max: 5, unit: "mm", digits: 1 }));
}

function chooseFont(layer, change) {
  const box = dialog("Font", h("div", { class: "fonts" }, [...new Set(fonts.FONTS.map((font) => font.kind))].map((kind) => h("div", {}, h("p", { class: "label" }, kind), h("ul", {}, fonts.FONTS.filter((font) => font.kind === kind).map((font) => {
    fonts.preview(font.name);
    return h("li", {}, h("button", { type: "button", "aria-pressed": String(font.name === layer.font), css: { "font-family": `"${font.name}"`, "font-weight": fonts.weightOf(font, 500) }, onclick: () => { box.close(); change(() => { layer.font = font.name; layer.weight = fonts.weightOf(font, layer.weight); if (!font.italic) layer.italic = false; }); } }, font.name));
  }))))));
}

function pictureInfo(layer) {
  const note = h("p", { class: "label" });
  if (render.isMissing(layer)) note.textContent = "This picture is no longer in the library.";
  else store.readJson(`${layer.path}/asset.json`).then((info) => {
    const dpi = Math.round(info.width / (layer.w / 25.4));
    note.textContent = `${dpi} dpi in print${dpi < 120 ? ", will look soft up close" : ""}`;
    note.classList.toggle("warn", dpi < 120);
    for (const { credit, licence } of info.credits || []) if (credit) note.append(h("br"), `Credit: ${credit}${licence ? `, ${licence}` : ""}`);
  }).catch(() => {});
  return h("div", { class: "fields" }, note, h("div", { class: "row" },
    h("button", { type: "button", class: "outline", onclick: () => act(() => { layer.flipX = !layer.flipX; }) }, icon("flip"), "Flip"),
    h("button", { type: "button", class: "outline", onclick: () => act(() => { const scale = Math.max((design.w + 6) / layer.w, (design.h + 6) / layer.h); Object.assign(layer, { w: layer.w * scale, h: layer.h * scale, x: design.w / 2, y: design.h / 2, rot: 0 }); }) }, icon("fill"), "Fill poster")));
}

/* ---------- print file ---------- */

function showExport() {
  if (editing) editing.finish();
  let kind = "png", bleed = 0;
  const button = h("button", { type: "button", class: "main" }, "Download");
  const about = h("p", { class: "label" }), credits = h("div", {});
  const describe = () => { const px = (mm) => Math.round((mm + 2 * bleed) / 25.4 * 300); about.textContent = `${px(design.w)} × ${px(design.h)} pixels, 300 dpi, RGB`; };
  const pick = (label, options, get, set) => { const group = h("div", { class: "segments", role: "group", "aria-label": label }); const show = () => group.replaceChildren(...options.map(([value, name]) => h("button", { type: "button", "aria-pressed": String(get() === value), onclick: () => { set(value); show(); describe(); } }, name))); show(); return group; };
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const sheet = await render.print(design, { bleed, onStep: (part) => { button.textContent = `Making the file, ${Math.round(part * 100)}%`; } });
      const file = await { png: render.pngFile, jpg: render.jpgFile, pdf: render.pdfFile }[kind](sheet, 300, bleed);
      sheet.width = 0;
      const link = h("a", { href: URL.createObjectURL(file), download: `${design.name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "poster"}.${kind}` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      button.textContent = "Download again";
    } catch (error) { say(`No file: ${error.message}`, { bad: true }); button.textContent = "Download"; }
    button.disabled = false;
  });
  describe();
  dialog("Download", h("div", { class: "fields" }, pick("File", [["png", "PNG"], ["jpg", "JPG"], ["pdf", "PDF"]], () => kind, (value) => { kind = value; }),
    pick("Edge", [[0, "Exact size"], [3, "3 mm extra to cut"]], () => bleed, (value) => { bleed = value; }), about, credits, button));
  const paths = [...new Set(design.layers.filter((layer) => layer.type === "image" && !layer.hidden).map((layer) => layer.path))];
  Promise.all(paths.map((path) => store.readJson(`${path}/asset.json`).catch(() => ({})))).then((list) => {
    const lines = [...new Set(list.flatMap((info) => (info.credits || []).filter((one) => one.credit).map(({ credit, licence, url }) => [credit, licence, url].filter(Boolean).join(", "))))];
    if (!lines.length) return;
    credits.append(h("p", { class: "label" }, "Name these where you sell the poster:"), h("textarea", { readonly: true, rows: Math.min(5, lines.length + 1), "aria-label": "Credits", value: lines.join("\n") }));
  });
}

/* ---------- keys ---------- */

function keys(event) {
  if (event.target.closest?.("input:not([type=range]), textarea, select, dialog")) return;
  const command = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
  const go = (work) => { event.preventDefault(); work(); };
  if (command && key === "z") return go(() => travel(event.shiftKey ? 1 : -1));
  if (command && key === "y") return go(() => travel(1));
  if (command && key === "s") return go(() => save().then(() => say("Saved"), () => {}));
  if (command && key === "d") return go(() => paste(selection()));
  if (command && key === "a") return go(() => select(design.layers.filter((layer) => !layer.locked && !layer.hidden).map((layer) => layer.id)));
  if (command && key === "c") { clipboard = clone(selection()); return; }
  if (command && key === "x") { clipboard = clone(selection()); return go(removeChosen); }
  if (command && key === "v") return go(() => paste(clipboard));
  if (command && (key === "+" || key === "=")) return go(() => zoomTo(zoom * 1.25));
  if (command && key === "-") return go(() => zoomTo(zoom / 1.25));
  if (command && key === "0") return go(fit);
  if (command) return;
  if (event.code === "Space" && !event.target.closest("button, summary")) return go(() => { ui.space = true; ui.stage.classList.add("grab"); });
  if (!chosen.size) return;
  if (key === "delete" || key === "backspace") return go(removeChosen);
  if (key === "escape") return select([]);
  if (key === "enter" && single()?.type === "text" && !event.target.closest("button, summary")) return go(() => type(single()));
  if (key === "]") return order(1);
  if (key === "[") return order(-1);
  const way = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
  if (way && !event.target.closest("input")) go(() => { const by = event.shiftKey ? 10 : 1; selection().forEach((layer) => { if (!layer.locked) { layer.x += way[0] * by; layer.y += way[1] * by; } }); redraw(); commit(); });
}

/* ---------- the page ---------- */

export function open(place, value) {
  design = value;
  root = place;
  chosen = new Set(); editing = null; ui = {};
  history = [snapshot()]; step = 0;
  saved = store.files.has(`designs/${value.id}/design.json`) && !localStorage.getItem(DRAFT + value.id) ? history[0] : "";
  pictured = store.files.has(`designs/${value.id}/thumb.webp`) ? saved : "";
  render.forget();
  life = new AbortController();
  const on = { signal: life.signal };
  document.title = design.name;

  ui.name = h("input", { class: "title", value: design.name, "aria-label": "Name of the poster", spellcheck: "false", onchange: () => { design.name = ui.name.value.trim() || "Untitled"; ui.name.value = document.title = design.name; commit(); }, onkeydown: (event) => { if (event.key === "Enter") ui.name.blur(); } });
  ui.status = h("span", { class: "label status", role: "status" }, "");
  ui.undo = iconButton("undo", "Undo (Ctrl Z)", { disabled: true, onclick: () => travel(-1) });
  ui.redo = iconButton("redo", "Redo (Ctrl Shift Z)", { disabled: true, onclick: () => travel(1) });
  ui.percent = h("button", { type: "button", title: "Fit to screen (Ctrl 0)", onclick: fit });
  ui.sheet = h("canvas", { class: "sheet", role: "img", "aria-label": "Your poster" });
  ui.over = h("div", { class: "overlay" });
  ui.stage = h("section", { class: "stage", "aria-label": "Poster" }, ui.sheet, ui.over,
    h("div", { class: "zoom" }, iconButton("minus", "Smaller", { onclick: () => zoomTo(zoom / 1.25) }), ui.percent, iconButton("plus", "Bigger", { onclick: () => zoomTo(zoom * 1.25) })));
  ui.panel = h("section", { class: "panel" });
  ui.settings = h("aside", { class: "settings", "aria-label": "Settings" });
  ui.rail = h("nav", { class: "rail", "aria-label": "Add" }, Object.entries(PANELS).map(([name, [label, sign]]) => h("button", { type: "button", "data-panel": name, onclick: () => {
    const same = panel === name && root.classList.contains("panel-open");
    panel = name;
    root.classList.toggle("panel-open", !same);
    root.classList.remove("settings-open");
    drawPanel();
  } }, icon(sign), h("span", {}, label))));
  root.className = "editor";
  root.replaceChildren(
    h("header", { class: "bar" }, h("a", { class: "button icon", href: "#", "aria-label": "All posters", title: "All posters" }, icon("back")), ui.name, ui.status, h("span", { class: "gap" }), ui.undo, ui.redo,
      h("button", { type: "button", class: "outline save", title: "Save now (Ctrl S)", onclick: () => save().then(() => say("Saved"), () => {}) }, "Save"),
      h("button", { type: "button", class: "main", onclick: showExport }, "Download")),
    ui.rail, ui.panel, ui.stage, ui.settings);

  ui.stage.addEventListener("pointerdown", (event) => { if (!event.target.closest(".zoom")) press(event); });
  ui.stage.addEventListener("dblclick", (event) => {
    if (event.target.closest(".zoom, .typing")) return;
    const layer = hit(...point(event)) || single();
    if (layer?.type === "text" && !layer.locked) { select([layer.id], { quiet: true }); type(layer); }
  });
  ui.stage.addEventListener("wheel", (event) => {
    event.preventDefault();
    const box = ui.stage.getBoundingClientRect();
    if (event.ctrlKey || event.metaKey) zoomTo(zoom * Math.exp(-event.deltaY * (Math.abs(event.deltaY) < 50 ? .01 : .0016)), event.clientX - box.left, event.clientY - box.top);
    else { panX -= event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX; if (!event.shiftKey) panY -= event.deltaY; fitted = false; redraw(); }
  }, { passive: false });
  ui.stage.addEventListener("dragover", (event) => event.preventDefault());
  ui.stage.addEventListener("drop", (event) => {
    event.preventDefault();
    if (event.dataTransfer.files.length) { panel = "uploads"; drawPanel(); return upload([...event.dataTransfer.files]); }
    const path = event.dataTransfer.getData("text/plain"), item = [...store.library(), ...store.library("uploads")].find((one) => one.path === path);
    if (item) addPicture(item, ...point(event));
  });
  addEventListener("keydown", keys, on);
  addEventListener("keyup", (event) => { if (event.code === "Space") { ui.space = false; ui.stage.classList.remove("grab"); } }, on);
  addEventListener("beforeunload", (event) => { if (!isSaved() && ui.status.textContent) { save().catch(() => {}); event.preventDefault(); } }, on);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (ui.status.textContent && !isSaved()) save().catch(() => {}); } else look(); }, on);
  const watcher = new ResizeObserver(() => (fitted ? fit() : redraw()));
  watcher.observe(ui.stage);
  life.signal.addEventListener("abort", () => watcher.disconnect());

  // new assets show up while the editor is open
  async function look() {
    if (document.hidden || saving || !design) return;
    const before = store.library().length;
    try { await store.refresh(); } catch { return; }
    noteFresh();
    if (design && store.library().length !== before) { if (panel === "assets") drawPanel(); say(`${store.library().length - before} new in Assets`); }
  }
  clearInterval(polling);
  polling = setInterval(look, 60000);

  noteFresh();
  fit();
  drawPanel();
  drawSettings();
  if (snapshot() !== saved && design.layers.length) touched();  // a copy, or work that did not reach GitHub last time
}

export async function close() {
  if (!design) return;
  if (editing) editing.finish();
  clearInterval(polling);
  life.abort();
  if (ui.status.textContent) await save().catch(() => {});
  clearTimeout(saveTimer);
  if (snapshot() === saved || !ui.status.textContent) drop(design.id);  // stored, or still empty
  design = null;
  root.className = "";
}

/* ---------- for control.js ---------- */

export const current = () => design;
export { save };
export function changedOutside() {
  chosen = new Set([...chosen].filter(layerOf));
  commit(); fitted ? fit() : redraw(); drawPanel(); drawSettings();
}
export { travel };
