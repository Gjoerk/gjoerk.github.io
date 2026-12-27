// Draws a poster. The screen and the print file use the same code at different sizes.
import * as fx from "./fx.js?v=4";
import * as store from "./store.js?v=4";
import * as fonts from "./fonts.js?v=4";

export const FORMATS = { "50 × 70 cm": [500, 700], "30 × 40 cm": [300, 400], "A3": [297, 420], "70 × 50 cm": [700, 500], "40 × 30 cm": [400, 300] };
const LONGEST = 12000;

/* ---------- pictures ---------- */

const pictures = new Map();  // path in the repository -> ImageBitmap or promise
let changed = () => {}, renewed = () => {};
export const onReady = (run, runRenewed) => { changed = run; renewed = runRenewed; };

async function loadPicture(name) {
  return createImageBitmap(await store.read(name));
}
function screenPicture(path) {
  const name = `${path}/preview.webp`;
  const found = pictures.get(name);
  if (!found) {
    pictures.set(name, loadPicture(name).then((picture) => { pictures.set(name, picture); changed(); }, () => { pictures.set(name, "missing"); changed(); }));
    return null;
  }
  return found instanceof ImageBitmap ? found : null;
}
export const picture = (layer) => { const found = pictures.get(`${layer.path}/preview.webp`); return found instanceof ImageBitmap ? found : null; };
export const isMissing = (layer) => layer.type === "image" && pictures.get(`${layer.path}/preview.webp`) === "missing";

/* ---------- text ---------- */

const ruler = document.createElement("canvas").getContext("2d");
const fontText = (layer, size) => `${layer.italic ? "italic " : ""}${layer.weight} ${size}px "${layer.font}", sans-serif`;
const linesOf = (layer) => (layer.caps ? layer.text.toUpperCase() : layer.text).split("\n");

// Where the letters really are, in units of the font size. The space that fonts keep around letters is
// left out, so that a frame at 25 mm from the edge means that the letters are 25 mm from the edge.
// Lengths count from the anchor: the aligned side of the text, on the baseline of its first line.
function layout(layer) {
  ruler.font = fontText(layer, 200);
  ruler.letterSpacing = `${layer.tracking * 200}px`;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  const lines = linesOf(layer).map((text, i) => {
    const size = ruler.measureText(text), wide = text ? size.width / 200 - layer.tracking : 0, y = i * layer.leading;
    const x = layer.align === "left" ? 0 : layer.align === "right" ? -wide : -wide / 2;
    if (text.trim()) {
      left = Math.min(left, x - size.actualBoundingBoxLeft / 200); right = Math.max(right, x + size.actualBoundingBoxRight / 200);
      top = Math.min(top, y - size.actualBoundingBoxAscent / 200); bottom = Math.max(bottom, y + size.actualBoundingBoxDescent / 200);
    }
    return { text, x, y };
  });
  if (left === Infinity) { left = -.05; right = .05; top = -.7; bottom = 0; }
  return { lines, left, right, top, bottom };
}

// Sets the frame of a text layer around its letters. ox and oy: from the frame's corner to the anchor.
export function measure(layer) {
  const { left, right, top, bottom } = layout(layer), wide = layer.size * (layer.stretch ?? 1);
  layer.w = Math.max(.5, (right - left) * wide);
  layer.h = Math.max(.5, (bottom - top) * layer.size);
  layer.ox = -left * wide;
  layer.oy = -top * layer.size;
}

// The same, and the letters stay where they are.
export function remeasure(layer) {
  const x = layer.ox - layer.w / 2, y = layer.oy - layer.h / 2;
  measure(layer);
  const dx = x - (layer.ox - layer.w / 2), dy = y - (layer.oy - layer.h / 2), turn = layer.rot * Math.PI / 180;
  layer.x += dx * Math.cos(turn) - dy * Math.sin(turn);
  layer.y += dx * Math.sin(turn) + dy * Math.cos(turn);
}

// Texts from before frames followed the letters. One that was lined up with an edge or margin is lined up again.
function renew(layer, sheet) {
  const old = { left: layer.x - layer.w / 2, right: layer.x + layer.w / 2, top: layer.y - layer.h / 2, bottom: layer.y + layer.h / 2 };
  layer.ox = layer.align === "left" ? 0 : layer.align === "right" ? layer.w : layer.w / 2;
  layer.oy = layer.size * .84;
  remeasure(layer);
  if (layer.rot) return;
  const margin = Math.min(sheet.w, sheet.h) * .05, on = (value, size) => [0, margin, size - margin, size].find((line) => Math.abs(line - value) < .3);
  const left = on(old.left, sheet.w), right = on(old.right, sheet.w), top = on(old.top, sheet.h), bottom = on(old.bottom, sheet.h);
  if (left !== undefined) layer.x = left + layer.w / 2; else if (right !== undefined) layer.x = right - layer.w / 2;
  if (top !== undefined) layer.y = top + layer.h / 2; else if (bottom !== undefined) layer.y = bottom - layer.h / 2;
}

// Where the anchor lies inside a text field with the same font, for typing on the poster.
export function firstBaseline(layer) {
  ruler.font = fontText(layer, 200);
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ruler.measureText("x");
  return (layer.leading + (up - down) / 200) / 2;
}

function drawText(pen, layer, ppm) {
  const size = layer.size * ppm;
  pen.save();
  pen.translate(layer.ox * ppm, layer.oy * ppm);
  pen.scale(layer.stretch ?? 1, 1);
  pen.font = fontText(layer, size);
  pen.letterSpacing = `${layer.tracking * size}px`;
  pen.textBaseline = "alphabetic";
  pen.fillStyle = pen.strokeStyle = layer.color;
  for (const { text, x, y } of layout(layer).lines) {
    if (layer.outline) { pen.lineWidth = layer.outline * ppm; pen.lineJoin = "round"; pen.strokeText(text, x * size, y * size); }
    else pen.fillText(text, x * size, y * size);
  }
  pen.restore();
}

/* ---------- shapes ---------- */

const LINES = ["corners", "cross", "arc", "arrow", "snowflake"];  // shapes that are only lines
export const SHAPES = ["rect", "ellipse", "half", "quarter", "arc", "triangle", "diamond", "slant", "hexagon", "peaks", "star", "burst", "stripes", "sun", "dots", "rings", "arrow", "cross", "snowflake", "corners"];
const polygon = (pen, points) => { points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y))); pen.closePath(); };
const around = (count, at) => Array.from({ length: count }, (_, i) => at(i / count * 2 * Math.PI - Math.PI / 2, i));

function outline(pen, layer, x, y, w, h, ppm) {
  const cx = x + w / 2, cy = y + h / 2, on = (points) => polygon(pen, points.map(([a, b]) => [x + a * w, y + b * h]));
  const line = (...points) => points.forEach(([a, b], i) => (i ? pen.lineTo(x + a * w, y + b * h) : pen.moveTo(x + a * w, y + b * h)));
  pen.beginPath();
  switch (layer.shape) {
    case "ellipse": pen.ellipse(cx, cy, w / 2, h / 2, 0, 0, 2 * Math.PI); break;
    case "half": pen.ellipse(cx, y + h, w / 2, h, 0, Math.PI, 2 * Math.PI); pen.closePath(); break;
    case "arc": pen.ellipse(cx, y + h, w / 2, h, 0, Math.PI, 2 * Math.PI); break;
    case "quarter": pen.moveTo(x, y + h); pen.ellipse(x, y + h, w, h, 0, -Math.PI / 2, 0); pen.closePath(); break;
    case "triangle": on([[.5, 0], [1, 1], [0, 1]]); break;
    case "diamond": on([[.5, 0], [1, .5], [.5, 1], [0, .5]]); break;
    case "slant": on([[.3, 0], [1, 0], [.7, 1], [0, 1]]); break;
    case "hexagon": on([[.25, 0], [.75, 0], [1, .5], [.75, 1], [.25, 1], [0, .5]]); break;
    case "peaks": on([[0, 1], [.24, .42], [.34, .56], [.6, 0], [.78, .38], [.85, .3], [1, 1]]); break;
    case "star": polygon(pen, around(8, (turn, i) => [cx + Math.cos(turn) * w / 2 * (i % 2 ? .16 : 1), cy + Math.sin(turn) * h / 2 * (i % 2 ? .16 : 1)])); break;
    case "burst": polygon(pen, around(48, (turn, i) => [cx + Math.cos(turn) * w / 2 * (i % 2 ? .72 : 1), cy + Math.sin(turn) * h / 2 * (i % 2 ? .72 : 1)])); break;
    case "stripes": for (let i = 0; i < 8; i++) pen.rect(x, y + i / 7.5 * h, w, h / 15); break;
    case "sun": for (let i = 0; i < 9; i++) {  // a circle cut into bands that get thinner
      const from = i ? .36 + i * .07 : 0, to = .43 + i * .07 - (i + 1) * .006, side = (at) => Math.sqrt(Math.max(0, .25 - (at - .5) ** 2));
      const steps = Array.from({ length: 41 }, (_, k) => from + (to - from) * k / 40);
      on([...steps.map((at) => [.5 + side(at), at]), ...steps.reverse().map((at) => [.5 - side(at), at])]);
    } break;
    case "dots": for (let i = 0; i < 10; i++) for (let k = 0; k < 10; k++) { const px = x + (i + .5) / 10 * w, py = y + (k + .5) / 10 * h; pen.moveTo(px + w * .02, py); pen.ellipse(px, py, w * .02, h * .02, 0, 0, 2 * Math.PI); } break;
    case "rings": for (let i = 1; i <= 7; i++) for (const [size, back] of [[i / 7, false], [i / 7 - .06, true]]) { pen.moveTo(cx + w / 2 * size, cy); pen.ellipse(cx, cy, w / 2 * size, h / 2 * size, 0, 0, 2 * Math.PI, back); } break;
    case "arrow": line([0, .5], [1, .5]); line([.72, .1], [1, .5], [.72, .9]); break;
    case "cross": line([.5, 0], [.5, 1]); line([0, .5], [1, .5]); break;
    case "snowflake": around(6, (turn) => {
      const at = (part, side = 0) => [cx + (Math.cos(turn) * part - Math.sin(turn) * side) * w / 2, cy + (Math.sin(turn) * part + Math.cos(turn) * side) * h / 2];
      pen.moveTo(cx, cy); pen.lineTo(...at(1));
      for (const part of [.45, .7]) { pen.moveTo(...at(part + .17, .17)); pen.lineTo(...at(part)); pen.lineTo(...at(part + .17, -.17)); }
    }); break;
    case "corners": { const s = Math.min(w, h) * .12;
      for (const [px, py, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) { pen.moveTo(px + dx * s, py); pen.lineTo(px, py); pen.lineTo(px, py + dy * s); } break; }
    default: pen.roundRect(x, y, w, h, Math.min((layer.radius || 0) * ppm, w / 2, h / 2));
  }
}

// A small picture of a shape for the panel.
export function sample(preset, size) {
  const sheet = fx.canvas(size, size), pen = sheet.getContext("2d"), ratio = Math.min(1, preset.w / preset.h || .7);
  const thin = preset.shape === "rect" && preset.h > 0 && preset.h < 10, w = size * .8 * ratio, h = thin ? size * .04 : Math.min(size * .8, size * .8 * ratio * (preset.h / preset.w || 1 / .7));
  pen.fillStyle = pen.strokeStyle = "#f2f2f0";
  pen.lineWidth = size * .04;
  outline(pen, { ...preset, radius: preset.radius ? size : 0 }, (size - w) / 2, (size - h) / 2, w, h, 1);
  if (preset.fx?.fade) { const fade = pen.createLinearGradient(0, 0, 0, size); fade.addColorStop(.1, "#f2f2f000"); fade.addColorStop(.9, "#f2f2f0"); pen.fillStyle = fade; }
  preset.stroke || LINES.includes(preset.shape) ? pen.stroke() : pen.fill();
  return sheet;
}

function drawShape(pen, layer, ppm, pad, size) {
  const w = layer.w * ppm, h = layer.h * ppm;
  const lines = layer.stroke > 0 || LINES.includes(layer.shape);
  const inset = lines ? (layer.stroke || .6) * ppm / 2 : 0;
  pen.fillStyle = pen.strokeStyle = layer.fill.kind === "solid" ? layer.fill.color : "#000";
  outline(pen, layer, pad + inset, pad + inset, w - 2 * inset, h - 2 * inset, ppm);
  if (lines) { pen.lineWidth = inset * 2; pen.stroke(); } else pen.fill();
  if (layer.fill.kind !== "solid") {
    pen.globalCompositeOperation = "source-in";
    pen.drawImage(fx.gradient(layer.fill, size[0], size[1], [pad, pad, w, h]), 0, 0);
  }
}

/* ---------- one layer ---------- */

// Returns { image, pad, ppm }: the layer with its effects, upright, with pad pixels around it.
function build(layer, wanted, picture) {
  const margin = fx.reachOf(layer.fx) + (layer.type === "text" ? layer.size * .1 + (layer.outline || 0) + .5 : .5);
  const ppm = Math.min(wanted, LONGEST / (Math.max(layer.w, layer.h) + 2 * margin));
  const pad = Math.ceil(margin * ppm);
  let image = fx.canvas(layer.w * ppm + 2 * pad, layer.h * ppm + 2 * pad);
  const pen = image.getContext("2d");
  pen.imageSmoothingQuality = "high";
  if (layer.type === "image") pen.drawImage(picture, pad, pad, layer.w * ppm, layer.h * ppm);
  else if (layer.type === "text") { pen.translate(pad, pad); drawText(pen, layer, ppm); }
  else drawShape(pen, layer, ppm, pad, [image.width, image.height]);
  image = fx.apply(image, layer.fx, ppm, [pad, pad, layer.w * ppm, layer.h * ppm]);
  return { image, pad, ppm };
}

const PLACEMENT = new Set(["x", "y", "rot", "opacity", "blend", "hidden", "locked", "name", "flipX", "flipY", "id"]);
const looks = (layer) => JSON.stringify(Object.entries(layer).filter(([key]) => !PLACEMENT.has(key)));

const cache = new Map();  // layer id -> { key, made }
export const forget = () => cache.clear();
export const cached = (id) => cache.get(id)?.made;

function onScreen(layer, ppm, quick, sheet) {
  const kept = cache.get(layer.id);
  const key = `${ppm.toFixed(3)} ${looks(layer)}`;
  if (kept?.key === key) return kept.made;
  if (quick && kept) return kept.made;  // while dragging a corner the last picture is stretched
  let picture;
  if (layer.type === "image") {
    picture = screenPicture(layer.path);
    if (!picture) return kept?.made;
  }
  if (layer.type === "text" && !fonts.isReady(layer)) {
    fonts.load(layer).then(() => { if (layer.ox !== undefined) remeasure(layer); changed(); });
    return kept?.made;
  }
  if (layer.type === "text" && layer.ox === undefined) { renew(layer, sheet); renewed(); return onScreen(layer, ppm, quick, sheet); }
  const made = build(layer, ppm, picture);
  cache.set(layer.id, { key, made });
  return made;
}

function place(pen, layer, { image, pad, ppm: own }, ppm) {
  // the kept picture may have been drawn for another size, so everything is scaled to the layer's size now
  const innerW = image.width - 2 * pad, innerH = image.height - 2 * pad;
  const sx = layer.w * ppm / innerW, sy = layer.h * ppm / innerH;
  pen.save();
  pen.translate(layer.x * ppm, layer.y * ppm);
  pen.rotate(layer.rot * Math.PI / 180);
  pen.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
  pen.globalAlpha = layer.opacity;
  pen.globalCompositeOperation = layer.blend === "normal" ? "source-over" : layer.blend;
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, -(innerW / 2 + pad) * sx, -(innerH / 2 + pad) * sy, image.width * sx, image.height * sy);
  pen.restore();
}

function backdrop(pen, design, ppm, bleed, width, height) {
  const { bg } = design;
  if (bg.kind === "solid") { pen.fillStyle = bg.color; pen.fillRect(0, 0, width, height); }
  else pen.drawImage(fx.gradient(bg, width, height, [bleed * ppm, bleed * ppm, design.w * ppm, design.h * ppm]), 0, 0);
}

let kept = {};  // the backdrop on screen, drawn again only when it changes
export function draw(target, design, ppm, { quickId, skipId } = {}) {
  const width = Math.round(design.w * ppm), height = Math.round(design.h * ppm);
  if (target.width !== width || target.height !== height) { target.width = width; target.height = height; }
  const finished = Object.values(design.finish).some(Boolean);
  const sheet = finished ? fx.canvas(width, height) : target;
  const pen = sheet.getContext("2d");
  const key = JSON.stringify([design.bg, width, height]);
  if (kept.key !== key) {
    const image = fx.canvas(width, height);
    backdrop(image.getContext("2d"), design, ppm, 0, width, height);
    kept = { key, image };
  }
  pen.drawImage(kept.image, 0, 0);
  for (const layer of design.layers) {
    if (layer.hidden || layer.id === skipId) continue;
    const made = onScreen(layer, ppm, layer.id === quickId, design);
    if (made) place(pen, layer, made, ppm);
  }
  if (finished) target.getContext("2d").drawImage(fx.apply(sheet, design.finish, ppm), 0, 0);
}

// One layer alone on its sheet (or the background without one), for the picture of the stack.
export function single(sheet, design, layer) {
  const ppm = sheet.width / design.w, pen = sheet.getContext("2d");
  pen.clearRect(0, 0, sheet.width, sheet.height);
  pen.imageSmoothingQuality = "high";
  if (!layer) { if (kept.image) pen.drawImage(kept.image, 0, 0, sheet.width, sheet.height); return; }
  const made = cache.get(layer.id)?.made;
  if (made) place(pen, { ...layer, blend: "normal" }, made, ppm);
}

// The print file. bleed: millimetres added on every side for the cutter.
export async function print(design, { dpi = 300, bleed = 0, onStep = () => {} } = {}) {
  const ppm = dpi / 25.4;
  const width = Math.round((design.w + 2 * bleed) * ppm), height = Math.round((design.h + 2 * bleed) * ppm);
  let sheet = fx.canvas(width, height);
  const pen = sheet.getContext("2d");
  backdrop(pen, design, ppm, bleed, width, height);
  const layers = design.layers.filter((layer) => !layer.hidden);
  for (const [i, layer] of layers.entries()) {
    onStep(i / (layers.length + 1));
    await new Promise((resolve) => setTimeout(resolve));  // lets the page show the progress
    let picture;
    if (layer.type === "image") picture = await loadPicture(store.fullPath(layer.path));
    if (layer.type === "text") await fonts.load(layer);
    const made = build(layer, ppm, picture);
    pen.save();
    pen.translate(bleed * ppm, bleed * ppm);
    place(pen, layer, made, ppm);
    pen.restore();
    made.image.width = 0;
    picture?.close();
  }
  onStep(layers.length / (layers.length + 1));
  await new Promise((resolve) => setTimeout(resolve));
  if (Object.values(design.finish).some(Boolean)) sheet = fx.apply(sheet, design.finish, ppm);
  return sheet;
}

/* ---------- files with their print size written inside ---------- */

const toBlob = (sheet, type, quality) => new Promise((resolve, reject) => sheet.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The browser ran out of memory for this file."))), type, quality));

function crc(bytes) {
  let value = ~0;
  for (const byte of bytes) { value ^= byte; for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (0xedb88320 & -(value & 1)); }
  return ~value >>> 0;
}

export async function pngFile(sheet, dpi) {
  const blob = await toBlob(sheet, "image/png");
  const chunk = new Uint8Array(21), view = new DataView(chunk.buffer), perMetre = Math.round(dpi / .0254);
  view.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4);  // pHYs
  view.setUint32(8, perMetre); view.setUint32(12, perMetre); chunk[16] = 1;
  view.setUint32(17, crc(chunk.subarray(4, 17)));
  return new Blob([blob.slice(0, 33), chunk, blob.slice(33)], { type: "image/png" });
}

export async function jpgFile(sheet, dpi) {
  const bytes = new Uint8Array(await (await toBlob(sheet, "image/jpeg", .96)).arrayBuffer());
  if (bytes[6] === 0x4a && bytes[7] === 0x46) bytes.set([1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255], 13);  // the JFIF header
  return new Blob([bytes], { type: "image/jpeg" });
}

export async function pdfFile(sheet, dpi, bleed) {
  const jpg = new Uint8Array(await (await jpgFile(sheet, dpi)).arrayBuffer());
  const point = (pixels) => (pixels / dpi * 72).toFixed(3), w = point(sheet.width), h = point(sheet.height), b = bleed / 25.4 * 72;
  const trim = `${b.toFixed(3)} ${b.toFixed(3)} ${(w - b).toFixed(3)} ${(h - b).toFixed(3)}`;
  const content = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
  const parts = [], offsets = []; let length = 0;
  const add = (part) => { const data = typeof part === "string" ? new TextEncoder().encode(part) : part; parts.push(data); length += data.length; };
  const object = (text, stream) => { offsets.push(length); add(`${offsets.length} 0 obj\n${text}\n`); if (stream) { add("stream\n"); add(stream); add("\nendstream\n"); } add("endobj\n"); };
  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /BleedBox [0 0 ${w} ${h}] /TrimBox [${trim}] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>`);
  object(`<< /Type /XObject /Subtype /Image /Width ${sheet.width} /Height ${sheet.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, jpg);
  object(`<< /Length ${content.length} >>`, content);
  const start = length;
  add(`xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
