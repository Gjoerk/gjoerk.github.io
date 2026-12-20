// Project cards as vacuum-sealed chrome sachets: a real 3D pouch (three.js) with crimped seals, tear
// notches, a raised tray and the project's screenshot sealed under film; navy print on polished foil.
// One shared renderer draws every pouch once into its own canvas and again only while it is hovered
// or being opened. Open one with a click, or tear its top strip off like a pack of cards.
//
// mountPouches({ cards, projects, still }) → { resize(), refresh() }
//   cards: the card links (<a class="card">), projects: { id, href, ext, print: { name[], nameSize, sub[], claim, spec[], fine[] } }

import * as THREE from "./vendor/three.module.js";

// ------------------------------------------------------------------ layout
// The pouch is 1.15 wide and 1.4 tall (about 4:5, like the reference sachet). Layout in fractions of width (x)
// and height (y, top down); sizes, and "pouch coordinates", are in world units (X 0..W, Y 0..H).
const W = 1.15, H = 1.4;
const TOUCH = matchMedia("(pointer: coarse)").matches;
const TEX_W = Math.round((TOUCH ? 768 : 1024) * W), PX = TEX_W / W, TEX_H = Math.round(PX * H);   // the print's resolution (lighter on phones); PX: pixels per world unit
const SEAL_TB = 0.075, SEAL_SIDE = 0.07;
const TRAY = { x0: 0.09, x1: 0.91, y0: 0.105, y1: 0.86, r: 0.07 };
const PRODUCT = { cx: 0.60, cy: 0.557, hw: 0.30, hh: 0.133, r: 0.13, rot: -4 * Math.PI / 180 };
const SHOT_INSET = 0.004;   // the screenshot is printed on the pillow's top; its shoulders are film over foil

// ------------------------------------------------------------------ noise
const perm = new Uint8Array(512); { const p = [...Array(256).keys()]; let s = 7; for (let i = 255; i > 0; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; }
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y) => { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v); };
function noise(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y;
  const l = (t, p, q) => p + t * (q - p);
  return l(v, l(u, grad(perm[a], x, y), grad(perm[b], x - 1, y)), l(u, grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1))) * 0.35;
}
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; };

// ------------------------------------------------------------------ shape
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r, qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
// the inside is clear hydrogel: two soft pads with crisp rounded edges, like the reference sachet.
// Signed distance in pouch coordinates (negative inside a pad).
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const ell = (X, Y, cx, cy, rx, ry, rot) => { const c = Math.cos(rot), s = Math.sin(rot), dx = X - cx, dy = Y - cy, u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry; return (Math.hypot(u, v) - 1) * Math.min(rx, ry); };
function padSD(X, Y) {
  // (placed in fractions of the width, sized in world units)
  const a = smin(ell(X, Y, 0.235 * W, 0.73, 0.07, 0.135, 0.1), ell(X, Y, 0.262 * W, 0.83, 0.08, 0.055, 0), 0.16);     // left: a long bean down beside the product
  const b = smin(ell(X, Y, 0.74 * W, 0.45, 0.095, 0.048, -0.25), ell(X, Y, 0.815 * W, 0.485, 0.043, 0.038, 0), 0.1);      // right: a kidney under the title, above the product
  return Math.min(a, b);
}
// air left under the vacuum film: a few soft, stretched pockets along the product and in the tray corners,
// and a scatter of small round bubbles. Positions in pouch coordinates (X 0..W, Y 0..H).
// None of them sits under any text: `boxes` are the print's text boxes of every project (pouch coordinates).
let BUBBLES = [];
function makeBubbles(boxes) {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const clear = (x, y, ra) => boxes.every((b) => x + ra < b.x0 - 0.012 || x - ra > b.x1 + 0.012 || y + ra < b.y0 - 0.012 || y - ra > b.y1 + 0.012);
  const out = [];
  const pockets = [[0.62, 0.99, 0.05, 0.013, -0.05], [0.89, 0.86, 0.013, 0.04, 0.05], [0.7, 0.5, 0.035, 0.011, -0.07]];
  for (const [fx, y, a, b, rot] of pockets) { const x = fx * W; if (clear(x, y, Math.max(a, b)) && Math.abs(padSD(x, y)) > 0.02) out.push({ x, y, a, b, rot, amp: 0.0011 + r() * 0.0005 }); }
  for (let n = 0, tries = 0; n < 15 && tries < 400; tries++) {
    const x = (0.13 + r() * 0.74) * W, y = (0.13 + r() * 0.7) * H, rad = 0.005 + Math.pow(r(), 2) * 0.011;
    if (!clear(x, y, rad) || Math.abs(padSD(x, y)) < 0.025) continue;   // not on the print, nor on a pad's edge
    n++;
    out.push({ x, y, a: rad, b: rad * (0.85 + r() * 0.3), rot: r() * 3, amp: rad * 0.12 });
  }
  BUBBLES = out;
}
function bubbles(X, Y) {
  let h = 0;
  for (const b of BUBBLES) {
    const dx = X - b.x, dy = Y - b.y; if (Math.abs(dx) > 0.06 || Math.abs(dy) > 0.06) continue;
    const c = Math.cos(b.rot), s = Math.sin(b.rot), u = (dx * c + dy * s) / b.a, v = (-dx * s + dy * c) / b.b, q = u * u + v * v;
    if (q < 1) h = Math.max(h, b.amp * Math.pow(1 - q, 0.55));   // a dome with a crisp edge: its rim catches the light
  }
  return h;
}
// height in world units at (x, y) — x across 0..1, y down 0..1. Also leaves in DETAIL the fine foil texture
// (ripples, crinkles, crimp) that lies under the gel: the gel's own glossy surface doesn't have it.
let DETAIL = 0, GEL = 0;
const PLATEAU = 0.03, GEL_FULL = 0.003;   // the tray's height; gel this thick reads fully milky
function height(x, y) {
  DETAIL = 0; GEL = 0;
  const X = x * W, Y = y * H;                   // pouch coordinates
  // pouch body: the inside of the seals puffs up softly
  const body = -sdRoundRect(X, Y, W / 2, H / 2, W / 2 - SEAL_SIDE, H * (0.5 - SEAL_TB), 0.03);
  // the tray: one flat raised plateau (the vacuum-packed inside), with a slim rounded rim along its edge
  const t = -sdRoundRect(X, Y, (TRAY.x0 + TRAY.x1) / 2 * W, (TRAY.y0 + TRAY.y1) / 2 * H, (TRAY.x1 - TRAY.x0) / 2 * W, (TRAY.y1 - TRAY.y0) / 2 * H, TRAY.r);
  let h = 0;
  if (body > 0) {
    const lift = smooth(-0.004, 0.028, t);
    h += 0.026 * smooth(0, 0.2, body) * (1 - lift) + PLATEAU * lift;
    const d = 0.0032 * fbm(X * 4.2, Y * 4.2, 3) * (0.45 + 0.55 * Math.exp(-body / 0.06))    // soft foil ripples, stronger near the seals
      - 0.0011 * Math.abs(fbm(X * 9 + 4, Y * 13, 3));                                         // and fine crinkles where the vacuum pulled the foil
    h += d; DETAIL += d;
  } else {
    // seals: fine crimp ribs (top/bottom) and a dotted knurl (sides)
    const inTB = y < SEAL_TB || y > 1 - SEAL_TB;
    if (inTB) h += 0.0009 * (0.5 + 0.5 * Math.sin(X * Math.PI * 2 * 92));
    else h += 0.0005 * (Math.sin(X * Math.PI * 2 * 140) * Math.sin(Y * Math.PI * 2 * 140));
    h += 0.0006 * fbm(X * 30, Y * 30, 2);
  }
  if (t > -0.02) h += 0.0022 * Math.exp(-((t - 0.012) ** 2) / (2 * 0.005 ** 2));
  // the product (the screenshot): a thick rounded object, film pulled tight over it
  const c = Math.cos(-PRODUCT.rot), s = Math.sin(-PRODUCT.rot);
  const dx = X - PRODUCT.cx * W, dy = Y - PRODUCT.cy * H;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const p = -sdRoundRect(lx, ly, 0, 0, PRODUCT.hw, PRODUCT.hh * H, PRODUCT.r);
  if (p > 0) {
    // only a little thicker than the rest of the plateau: a soft step, flat on top
    h += 0.0016 + 0.0034 * smooth(0, 0.035, p);
    h += 0.0005 * fbm(lx * 11 + 7, ly * 11, 2);                                          // the film is never perfectly flat on top
  } else if (t > 0) {
    h += 0.0016 * Math.exp(p / 0.012);                                                   // the film tents down from its edge
  }
  if (t > 0) h += 0.0012 * fbm(lx * 6 + 3, ly * 16, 3) * Math.exp(-Math.abs(p) / 0.03);  // creases where the film pulls round it
  if (t > 0 && p < 0) h += 0.0012 * Math.abs(fbm(Math.atan2(ly, lx) * 3.2, Math.hypot(lx, ly) * 2, 2)) * Math.exp(p / 0.07); // a few radiating folds in the tray film
  if (t > 0) {
    // the gel: a liquid layer that swells up from the tray's rim, the pads, and air caught in it — none on the product
    const free = 1 - smooth(-0.02, 0, p);
    const sd = -padSD(X, Y), pad = sd > -0.01 ? 0.0024 * smooth(-0.002, 0.01, sd) + 0.0006 * smooth(0.01, 0.08, sd) : 0;   // a crisp edge, nearly flush
    GEL = free * (0.0007 * smooth(0, 0.05, t) + 0.0005 * fbm(X * 2.3 + 1, Y * 2.3, 2) * smooth(0, 0.05, t) + pad);
    h += GEL;
  }
  if (t > 0.004 && p < -0.006) h += bubbles(X, Y);
  return h;
}

// height field → displacement (geometry) and a normal map (all the fine slopes)
let GEL_MAP = null, EDGE_MAP = null;
function buildSurface() {
  const w = Math.round((TOUCH ? 448 : 640) * W), hgt = Math.round(w * H / W), hf = new Float32Array(w * hgt), coat = new Float32Array(w * hgt), gel = new Float32Array(w * hgt);
  let max = 0;
  for (let j = 0; j < hgt; j++) for (let i = 0; i < w; i++) { const v = height(i / (w - 1), j / (hgt - 1)), o = j * w + i; hf[o] = v; coat[o] = v - DETAIL; gel[o] = GEL; if (v > max) max = v; }
  const normals = (f) => {
    const c = document.createElement("canvas"); c.width = w; c.height = hgt; const x = c.getContext("2d"), im = x.createImageData(w, hgt);
    const at = (a, b) => f[Math.min(hgt - 1, Math.max(0, b)) * w + Math.min(w - 1, Math.max(0, a))];
    for (let j = 0; j < hgt; j++) for (let i = 0; i < w; i++) {
      const dhdx = (at(i + 1, j) - at(i - 1, j)) / (2 * step), dhdy = (at(i, j + 1) - at(i, j - 1)) / (2 * step);
      let nx = -dhdx, ny = dhdy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (j * w + i) * 4; im.data[o] = (nx * 0.5 + 0.5) * 255; im.data[o + 1] = (ny * 0.5 + 0.5) * 255; im.data[o + 2] = (nz * 0.5 + 0.5) * 255; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); return new THREE.CanvasTexture(c);
  };
  // where the gel is, and how thick (for the print: the pads read a little milky, with a darker refracting edge)
  GEL_MAP = document.createElement("canvas"); GEL_MAP.width = w; GEL_MAP.height = hgt;
  { const x = GEL_MAP.getContext("2d"), im = x.createImageData(w, hgt);
    for (let o = 0; o < gel.length; o++) { const v = Math.min(1, gel[o] / GEL_FULL); im.data[o * 4] = im.data[o * 4 + 1] = im.data[o * 4 + 2] = 255; im.data[o * 4 + 3] = v * 255; }
    x.putImageData(im, 0, 0); }
  // and where its surface is steep (the pads' edges): there the gel bends the light, a thin darker line
  EDGE_MAP = document.createElement("canvas"); EDGE_MAP.width = w; EDGE_MAP.height = hgt;
  { const x = EDGE_MAP.getContext("2d"), im = x.createImageData(w, hgt), st = W / (w - 1);
    for (let j = 1; j < hgt - 1; j++) for (let i = 1; i < w - 1; i++) {
      const o = j * w + i, sl = Math.hypot(gel[o + 1] - gel[o - 1], gel[o + w] - gel[o - w]) / (2 * st);
      im.data[o * 4] = 70; im.data[o * 4 + 1] = 78; im.data[o * 4 + 2] = 92; im.data[o * 4 + 3] = Math.min(1, Math.max(0, sl * 5 - 0.3)) * 255;
    }
    x.putImageData(im, 0, 0); }
  const disp = document.createElement("canvas"); disp.width = w; disp.height = hgt;
  const nrm = document.createElement("canvas"); nrm.width = w; nrm.height = hgt;
  const dctx = disp.getContext("2d"), nctx = nrm.getContext("2d");
  const di = dctx.createImageData(w, hgt), ni = nctx.createImageData(w, hgt);
  const step = W / (w - 1);
  for (let j = 0; j < hgt; j++) for (let i = 0; i < w; i++) {
    const at = (a, b) => hf[Math.min(hgt - 1, Math.max(0, b)) * w + Math.min(w - 1, Math.max(0, a))];
    const dhdx = (at(i + 1, j) - at(i - 1, j)) / (2 * step), dhdy = (at(i, j + 1) - at(i, j - 1)) / (2 * step);
    let nx = -dhdx, ny = dhdy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const o = (j * w + i) * 4;
    ni.data[o] = (nx * 0.5 + 0.5) * 255; ni.data[o + 1] = (ny * 0.5 + 0.5) * 255; ni.data[o + 2] = (nz * 0.5 + 0.5) * 255; ni.data[o + 3] = 255;
    const g = (hf[j * w + i] / max) * 255; di.data[o] = di.data[o + 1] = di.data[o + 2] = g; di.data[o + 3] = 255;
  }
  dctx.putImageData(di, 0, 0); nctx.putImageData(ni, 0, 0);
  const dt = new THREE.CanvasTexture(disp), nt = new THREE.CanvasTexture(nrm);
  return { disp: dt, normal: nt, coatNormal: normals(coat), max };
}

// ------------------------------------------------------------------ print (per project)
const INK = "#1d2038", INK_SOFT = "#353954";
function roundRectPath(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function productPath(ctx, inset = 0) {
  const k = PX, i = inset * k;
  ctx.save(); ctx.translate(PRODUCT.cx * TEX_W, PRODUCT.cy * TEX_H); ctx.rotate(PRODUCT.rot);
  roundRectPath(ctx, -PRODUCT.hw * k + i, -PRODUCT.hh * TEX_H + i, 2 * PRODUCT.hw * k - 2 * i, 2 * PRODUCT.hh * TEX_H - 2 * i, Math.max(4, PRODUCT.r * k - i));
  ctx.restore();
}
function outlinePath(ctx) {
  // the pouch silhouette: rounded corners and two tear notches in the side seals
  const k = TEX_W, r = 0.045 * PX, ny = 0.105 * TEX_H, nd = 0.026 * PX, nh = 0.018 * TEX_H;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(k - r, 0); ctx.quadraticCurveTo(k, 0, k, r);
  ctx.lineTo(k, ny - nh); ctx.lineTo(k - nd, ny); ctx.lineTo(k, ny + nh);
  ctx.lineTo(k, TEX_H - r); ctx.quadraticCurveTo(k, TEX_H, k - r, TEX_H); ctx.lineTo(r, TEX_H); ctx.quadraticCurveTo(0, TEX_H, 0, TEX_H - r);
  ctx.lineTo(0, ny + nh); ctx.lineTo(nd, ny); ctx.lineTo(0, ny - nh);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.closePath();
}
// the print's text, in card units (300 per world unit, from the top left): emit(str, x, y (baseline), size, weight, color, tracking)
function layoutPrint(p, emit) {
  const k = 0.86, x = 54;   // well inside the tray's flat top, clear of its rounded edge
  let y = 94;
  for (const line of p.name) { emit(line, x - 1, y, p.nameSize * k, 800, INK, -0.035); y += p.nameSize * k * 0.92; }
  y += 3;
  for (const line of p.sub) { emit(line, x, y, 16 * k, 400, INK_SOFT, -0.01); y += 16.5 * k; }
  emit(p.claim, x, 300, 15.5 * k, 700, INK, -0.01);
  p.spec.forEach((line, n) => emit(line, x, 313 + n * 11.6, 13 * k, 400, INK_SOFT, -0.005));
  p.fine.forEach((line, n) => emit(line, x, 335 + n * 8.4, 7, 400, INK_SOFT, 0));
}
function setFont(ctx, px, weight, track) { ctx.font = `${weight} ${px}px Geist, "Helvetica Neue", Arial, sans-serif`; ctx.letterSpacing = `${track * px}px`; }
// where the text of all these prints lies, as boxes in pouch coordinates (1 card unit = 1/300 world unit)
function textBoxes(prints) {
  const ctx = document.createElement("canvas").getContext("2d"), out = [];
  for (const p of prints) layoutPrint(p, (str, x, y, size, weight, _c, track) => {
    setFont(ctx, size, weight, track); const mt = ctx.measureText(str);
    out.push({ x0: x / 300, x1: (x + mt.width) / 300, y0: (y - (mt.actualBoundingBoxAscent || size * 0.75)) / 300, y1: (y + (mt.actualBoundingBoxDescent || size * 0.22)) / 300 });
  });
  return out;
}
function trayPath(ctx, inset = 0) {
  const i = inset * PX;
  roundRectPath(ctx, TRAY.x0 * TEX_W + i, TRAY.y0 * TEX_H + i, (TRAY.x1 - TRAY.x0) * TEX_W - 2 * i, (TRAY.y1 - TRAY.y0) * TEX_H - 2 * i, TRAY.r * PX);
}
function printLayers(p, shot) {
  const k = PX / 300;   // the print is laid out in card units
  // colour: silver foil, navy ink, the screenshot under the film
  const col = document.createElement("canvas"); col.width = TEX_W; col.height = TEX_H;
  const c = col.getContext("2d");
  c.save(); outlinePath(c); c.clip();
  const g = c.createLinearGradient(0, 0, TEX_W, TEX_H); g.addColorStop(0, "#fbfbfc"); g.addColorStop(0.5, "#eef0f3"); g.addColorStop(1, "#f6f7f9");
  c.fillStyle = g; c.fillRect(0, 0, TEX_W, TEX_H);
  // the screenshot, cropped into the product's shape
  c.save(); productPath(c, SHOT_INSET); c.clip();
  const pw = 2 * PRODUCT.hw * PX * 1.06, ph = pw * shot.height / shot.width;
  c.translate(PRODUCT.cx * TEX_W, PRODUCT.cy * TEX_H); c.rotate(PRODUCT.rot);
  c.filter = "saturate(.9) contrast(.96)";
  c.drawImage(shot, -pw / 2, -Math.max(ph, 2 * PRODUCT.hh * TEX_H * 1.1) / 2, pw, Math.max(ph, 2 * PRODUCT.hh * TEX_H * 1.1));
  c.filter = "none"; c.restore();
  if (GEL_MAP) {
    // the pads: lighter, milky — and a thin darker line where their edge bends the light
    const g = document.createElement("canvas"); g.width = TEX_W; g.height = TEX_H; const gx = g.getContext("2d");
    gx.drawImage(GEL_MAP, 0, 0, TEX_W, TEX_H);
    c.save(); c.globalAlpha = 0.85; c.drawImage(g, 0, 0); c.restore();
    c.save(); c.globalAlpha = 0.45; c.globalCompositeOperation = "multiply"; c.drawImage(EDGE_MAP, 0, 0, TEX_W, TEX_H); c.restore();
  }
  for (const b of BUBBLES) { c.beginPath(); c.ellipse(b.x * PX, b.y * PX, b.a * PX, b.b * PX, b.rot, 0, Math.PI * 2); c.fillStyle = "rgba(255,255,255,.22)"; c.fill(); }
  // the print
  const mask = document.createElement("canvas"); mask.width = TEX_W; mask.height = TEX_H;
  const m = mask.getContext("2d"); m.fillStyle = "#fff"; m.strokeStyle = "#fff"; m.lineWidth = 2.2; m.lineJoin = "round";
  layoutPrint(p, (str, x, y, size, weight, color, track) => {
    for (const ctx of [c, m]) setFont(ctx, size * k, weight, track);
    c.fillStyle = color; c.fillText(str, x * k, y * k); m.fillText(str, x * k, y * k); m.strokeText(str, x * k, y * k);
  });
  c.restore();
  // material: R = occlusion (unused), G = roughness, B = metalness
  const orm = document.createElement("canvas"); orm.width = TEX_W; orm.height = TEX_H;
  const o = orm.getContext("2d");
  o.fillStyle = "rgb(255, 22, 255)"; o.fillRect(0, 0, TEX_W, TEX_H);                     // the seals: mirror-polished chrome
  o.save(); o.filter = `blur(${0.006 * TEX_W}px)`; trayPath(o, 0.012); o.fillStyle = "rgb(255, 70, 255)"; o.fill(); o.restore();   // under the gel: satin foil
  // the ink is not metal, and satin
  const md = m.getImageData(0, 0, TEX_W, TEX_H), od = o.getImageData(0, 0, TEX_W, TEX_H);
  for (let i = 0; i < md.data.length; i += 4) {
    const ink = md.data[i + 3] / 255;
    od.data[i + 1] = od.data[i + 1] + ink * (175 - od.data[i + 1]);
    od.data[i + 2] = 255 * (1 - ink);
  }
  o.putImageData(od, 0, 0);
  // the screenshot sits under glossy film: not metal, smooth
  // (feathered, so the seam between print and foil never shows as a hard line)
  o.save(); o.filter = `blur(${0.004 * TEX_W}px)`; productPath(o, SHOT_INSET + 0.003); o.fillStyle = "rgb(255, 34, 0)"; o.fill(); o.restore();
  // gloss: only the film pulled over the product
  const cc = document.createElement("canvas"); cc.width = TEX_W; cc.height = TEX_H;
  const ccx = cc.getContext("2d"); ccx.fillStyle = "#000"; ccx.fillRect(0, 0, TEX_W, TEX_H); ccx.filter = `blur(${0.008 * TEX_W}px)`; trayPath(ccx, 0.004); ccx.fillStyle = "#fff"; ccx.fill(); productPath(ccx, -0.012); ccx.fill();
  ccx.filter = `blur(${0.003 * TEX_W}px)`; for (const b of BUBBLES) { ccx.beginPath(); ccx.ellipse(b.x * PX, b.y * PX, b.a * PX * 1.2, b.b * PX * 1.2, b.rot, 0, Math.PI * 2); ccx.fill(); }
  // alpha: the silhouette
  const a = document.createElement("canvas"); a.width = TEX_W; a.height = TEX_H;
  const ac = a.getContext("2d"); ac.fillStyle = "#000"; ac.fillRect(0, 0, TEX_W, TEX_H); outlinePath(ac); ac.fillStyle = "#fff"; ac.fill();
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const ormT = new THREE.CanvasTexture(orm), alphaT = new THREE.CanvasTexture(a);
  return { map, orm: ormT, alpha: alphaT, clear: new THREE.CanvasTexture(cc) };
}


// ------------------------------------------------------------------ renderer (one for all cards)
// Each card's canvas has room above the pouch (HEAD) so the torn-off strip can fly up into it.
const CSS_H = 476, CSS_W = Math.round(CSS_H * W / H), HEAD = 170, CV_H = CSS_H + HEAD;
export const HEADROOM = HEAD / CSS_H;   // for the CSS: the canvas starts this many card-heights above the card
let TEAR_H = 0.147;
let renderer, scene, camera, material, stripMat, pouch, body, strip, stripPivot, cut, flare, lineMat, spill, burst, sparks = [], stripBase, STRIP_Y, TEAR_Y;
function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  // a photo studio: a few big soft light panels in a dark room, so the foil gets chrome-like bright streaks and deep falloffs
  function studio() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x0c0d10);
    const panel = (w, h, x, y, z, ry, rx, intensity, color = 0xffffff) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m);
    };
    // the big one: a softbox behind the camera that the flat foil mirrors (bright at the top, falling off down, with a streak)
    const g = document.createElement("canvas"); g.width = 256; g.height = 256;
    const gc = g.getContext("2d"), lg = gc.createLinearGradient(0, 0, 0, 256);
    lg.addColorStop(0, "#ffffff"); lg.addColorStop(0.3, "#a9adb5"); lg.addColorStop(0.62, "#3c3f45"); lg.addColorStop(1, "#121316");
    gc.fillStyle = lg; gc.fillRect(0, 0, 256, 256);
    // dark gaps and bright bars across the softbox: chrome is mostly what it mirrors
    gc.fillStyle = "rgba(10,11,13,.55)"; gc.fillRect(0, 62, 256, 14); gc.fillRect(0, 150, 256, 22); gc.fillRect(96, 0, 10, 256);
    gc.globalCompositeOperation = "lighter"; gc.translate(128, 128); gc.rotate(-0.5);
    gc.fillStyle = "rgba(255,255,255,.75)"; gc.fillRect(-300, -12, 600, 22); gc.fillStyle = "rgba(255,255,255,.4)"; gc.fillRect(-300, 38, 600, 8); gc.fillRect(-300, -64, 600, 5); gc.fillRect(-300, 92, 600, 4);
    const front = new THREE.CanvasTexture(g); front.colorSpace = THREE.SRGBColorSpace;
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ map: front, color: new THREE.Color(1, 1, 1).multiplyScalar(1.6), side: THREE.DoubleSide }));
    fm.position.set(0, 0.5, 7); fm.rotation.set(0, Math.PI, 0); s.add(fm);
    panel(9, 3.2, 0, 4.5, 2, 0, Math.PI / 2.4, 4.5);            // overhead softbox, tilted toward the front
    panel(2.2, 7, -5.5, 0.5, 2.5, Math.PI / 2.6, 0, 3.4);        // tall strip, left
    panel(1.4, 7, 5.5, 0, 1.5, -Math.PI / 2.4, 0, 2.2, 0xe8eeff);// thinner strip, right, slightly cool
    panel(10, 2, 0, -4.5, 3, 0, -Math.PI / 2.2, 0.9);            // floor bounce
    panel(8, 5, 0, 1, -6, 0, 0, 0.55);                            // faint back wall
    // behind and to the sides: what a pack turned away in the carousel mirrors, so its chrome stays bright
    panel(5, 8, -6, 0.5, -3, Math.PI / 4, 0, 1.6);
    panel(5, 8, 6, 0.5, -3, -Math.PI / 4, 0, 1.6, 0xeef3ff);
    panel(0.4, 8, -4.2, 0.5, -4.5, Math.PI / 6, 0, 5);
    panel(0.4, 8, 4.2, 0.5, -4.5, -Math.PI / 6, 0, 5);
    panel(0.35, 8, -2.6, 0.5, 5.5, Math.PI * 0.9, 0, 6);          // two thin tubes in front, left and right: sharp streaks across the foil
    panel(0.22, 8, 2.9, 0.5, 5.2, -Math.PI * 0.88, 0.2, 4.5, 0xeef3ff);
    panel(6, 0.25, 0, -1.6, 5.5, Math.PI, 0, 3.5);                // a low horizontal bar
    return s;
  }
  scene.environment = pmrem.fromScene(studio(), 0.02).texture;
  const key = new THREE.DirectionalLight(0xffffff, 0.7); key.position.set(-1.5, 2.2, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe6ff, 0.6); rim.position.set(2, -1, 1.5); scene.add(rim);
  const DIST = 4.55, VIS = 2 * DIST * Math.tan((20 / 2) * Math.PI / 180) * CV_H / CSS_H;
  camera = new THREE.PerspectiveCamera(2 * Math.atan(VIS / 2 / DIST) * 180 / Math.PI, CSS_W / CV_H, 0.1, 20);
  camera.position.set(0, (HEAD / 2) / CV_H * VIS, DIST);
  const surface = buildSurface();
  material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 1, roughness: 1,
    normalMap: surface.normal, normalScale: new THREE.Vector2(1, 1),
    displacementMap: surface.disp, displacementScale: (DISP_MAX = surface.max),
    clearcoat: 1, clearcoatRoughness: 0.035, clearcoatNormalMap: surface.coatNormal, clearcoatNormalScale: new THREE.Vector2(1, 1), envMapIntensity: 1.25, alphaTest: 0.5, side: THREE.FrontSide,
  });
  // the pouch in two pieces: the body, and the strip above the tear line (at the notches)
  const TEAR = 0.105;
  const part = (v0, v1, segY) => {
    const g = new THREE.PlaneGeometry(W, (v1 - v0) * H, Math.round((TOUCH ? 150 : 220) * W), segY), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
    return g;
  };
  pouch = new THREE.Group(); scene.add(pouch);
  body = new THREE.Mesh(part(0, 1 - TEAR, TOUCH ? 190 : 276), material); body.position.y = -H / 2 + (1 - TEAR) * H / 2;
  stripMat = material.clone(); stripMat.transparent = true; stripMat.alphaTest = 0.1;
  strip = new THREE.Mesh(part(1 - TEAR, 1, TOUCH ? 24 : 34), stripMat);
  stripPivot = new THREE.Group(); stripPivot.add(strip); pouch.add(body, stripPivot);
  stripBase = strip.geometry.attributes.position.array.slice();   // the strip peels by bending these
  STRIP_Y = H / 2 - TEAR * H / 2; TEAR_Y = H / 2 - TEAR * H; TEAR_H = TEAR * H;
  // the cut: a bright line along the tear, growing with the finger, and a flare at its tip
  const glow = (inner) => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); const g = inner ? x.createRadialGradient(64, 64, 0, 64, 64, 64) : x.createLinearGradient(0, 0, 0, 128);
    if (inner) { g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(220,235,255,.65)"); g.addColorStop(1, "rgba(200,220,255,0)"); }
    else { g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); }
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  lineMat = new THREE.MeshBasicMaterial({ map: glow(false), color: new THREE.Color(1.6, 1.7, 1.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.03), lineMat); cut.position.set(0, TEAR_Y, 0.035); pouch.add(cut);
  flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(true), color: new THREE.Color(1.5, 1.6, 1.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  flare.scale.set(0.32, 0.32, 1); pouch.add(flare);
  // light spilling out of the opening, a burst when the strip comes off, and sparks from the blade
  spill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glow(false), color: new THREE.Color(1.3, 1.35, 1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  spill.position.set(0, TEAR_Y + 0.02, 0.03); pouch.add(spill);
  burst = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(true), color: new THREE.Color(1.8, 1.85, 2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  burst.position.set(0, TEAR_Y + 0.04, 0.08); pouch.add(burst);
  const sparkMap = glow(true);
  for (let i = 0; i < 40; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkMap, color: new THREE.Color(1.9, 1.9, 2.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    sp.visible = false; pouch.add(sp); sparks.push(sp);
  }
}
// render size follows the cards (grid and carousel differ): CSS width in px → renderer pixels, capped
let sizedFor = 0, stage = null;
function sizeTo(cssW) {
  const ratio = Math.min(devicePixelRatio || 1, TOUCH ? 1.5 : 2), px = Math.min(TOUCH ? 600 : 1100, Math.round(cssW * ratio));   // phones: lighter
  if (stage || Math.abs(px - sizedFor) < 8) return false;
  sizedFor = px;
  renderer.setPixelRatio(1); renderer.setSize(px, Math.round(px * CV_H / CSS_W), false);
  return true;
}

const ease = (t) => 1 - Math.pow(1 - t, 3);
const smooth01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// st: rx, ry (tilt) · p (0..1 how far the cut has run) · from (-1 left edge, 1 right edge) · shake · fly (0..1 the strip
// snapping off) · pop (the pack's bounce) · burst (0..1 the flash) · rise (0..1 the pack lifting toward you) · t (seconds) · sparks
// how far the vacuum-packed inside stands out (1 = as modelled): a little more in the grid, clearly in the carousel
let RELIEF = 1.35, DISP_MAX = 0, stripBent = true;
function draw(target, prints, st) {
  if (stage && target !== stage) return;   // the renderer is busy opening a pack
  for (const m of [material, stripMat]) { m.displacementScale = DISP_MAX * RELIEF; m.normalScale.setScalar(0.75 + 0.25 * RELIEF); }
  renderer.toneMappingExposure = 1 - 0.9 * (st.shade || 0);   // turned away in the carousel: in its shadow
  // (swapping one card's maps for another's needs no new shader: the material is flagged only the first time)
  for (const m of [material, stripMat]) { const first = !m.map; m.map = prints.map; m.metalnessMap = prints.orm; m.roughnessMap = prints.orm; m.alphaMap = prints.alpha; m.clearcoatMap = prints.clear; if (first) m.needsUpdate = true; }
  // the pack: tilt, a tremble while it's being cut, and at the end it lifts toward you
  const rise = ease(st.rise || 0), sh = st.shake || 0;
  pouch.rotation.set(st.rx * (1 - rise) + Math.sin(st.t * 51) * 0.01 * sh, (st.ry + (st.turn || 0)) * (1 - rise), Math.sin(st.t * 63) * 0.014 * sh);
  pouch.position.set(Math.sin(st.t * 71) * 0.006 * sh, 0.12 * rise, 0.9 * rise);
  const pop = st.pop || 0, squash = Math.sin(Math.PI * Math.min(1, pop)) * Math.exp(-2.5 * pop);
  body.scale.set(1 + 0.03 * squash, 1 - 0.05 * squash, 1);
  // the strip peels up toward you behind the blade (still attached ahead of it)
  const pos = strip.geometry.attributes.position, arr = pos.array, peelP = st.fly > 0 ? 1 : st.p, hs = TEAR_H;
  if (peelP > 0 || stripBent) { stripBent = peelP > 0;
  for (let i = 0; i < arr.length; i += 3) {
    const x = stripBase[i], y = stripBase[i + 1], u = st.from < 0 ? (x + W / 2) / W : (W / 2 - x) / W;
    const t = Math.max(0, peelP - u);
    arr[i] = x - st.from * 0.32 * t * t;                         // the free end curls back toward the blade
    arr[i + 1] = y + 0.2 * Math.pow(t, 1.3);                     // lifts
    arr[i + 2] = stripBase[i + 2] + 0.55 * Math.pow(t, 1.5) + ((y + hs / 2) / hs) * 0.07 * t;   // and leans toward you
  }
  pos.needsUpdate = true; strip.geometry.computeVertexNormals(); }
  // the cut: a bright seam, light spilling out of the opening, a flare at the blade
  const p = peelP, on = p > 0.001;
  cut.visible = flare.visible = spill.visible = on && st.fly < 0.6;
  if (cut.visible) {
    const fade = 1 - smooth01(st.fly / 0.6);
    cut.scale.set(p * W, 1.4 + 2 * p, 1); cut.position.x = st.from * (W / 2 - (p * W) / 2);
    spill.scale.set(p * W, 0.05 + 0.22 * p * p, 1); spill.position.x = cut.position.x;
    flare.position.set(st.from * (W / 2 - p * W), TEAR_Y, 0.06); flare.scale.setScalar(0.3 + 0.12 * Math.sin(st.t * 40) + 0.25 * sh);
    lineMat.opacity = flare.material.opacity = fade; spill.material.opacity = 0.55 * fade;
    if (st.fly > 0) flare.visible = false;
  }
  // the strip snaps off: a flick up and away with a spin, then gravity, then it's gone
  const f = st.fly || 0, e = ease(Math.min(1, f * 1.4)), d = -st.from;
  stripPivot.position.set(d * (0.7 * e + 0.5 * f), STRIP_Y + 1.1 * e - 1.4 * f * f, 0.7 * e);
  stripPivot.rotation.set(-2.4 * f, 0.9 * d * e, -2.2 * d * f);
  stripMat.opacity = 1 - smooth01((f - 0.55) / 0.45);
  stripPivot.visible = stripMat.opacity > 0.01;
  // the flash out of the open pack
  const b = st.burst || 0;
  burst.visible = b > 0 && b < 1;
  if (burst.visible) { burst.scale.setScalar(0.25 + 3.2 * ease(b)); burst.material.opacity = Math.pow(1 - b, 1.5); }
  // sparks
  let k = 0;
  for (const s of st.sparks || []) {
    if (k >= sparks.length) break;
    const sp = sparks[k++], life = s.age / s.max;
    sp.visible = life < 1; sp.position.set(s.x, s.y, s.z); sp.scale.setScalar(s.size * (1 - life)); sp.material.opacity = 1 - life;
  }
  for (; k < sparks.length; k++) sparks[k].visible = false;
  renderer.render(scene, camera);
  if (target.width !== renderer.domElement.width || target.height !== renderer.domElement.height) { target.width = renderer.domElement.width; target.height = renderer.domElement.height; }
  const ctx = target.getContext("2d"); ctx.clearRect(0, 0, target.width, target.height); ctx.drawImage(renderer.domElement, 0, 0);
}

// The opening moves to a full-screen stage (so the strip can fly off and the light can flood the page):
// the same camera, offset so the pack stays exactly where its card is.
function toStage(canvas) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(3.2e6 / (innerWidth * innerHeight)));   // keep the full-screen frame affordable
  stage = document.createElement("canvas"); stage.className = "pouch-stage"; stage.setAttribute("aria-hidden", "true");
  document.body.append(stage);
  renderer.setPixelRatio(1); renderer.setSize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr), false);
  camera.setViewOffset(r.width, r.height, -r.left, -r.top, innerWidth, innerHeight);
  sizedFor = 0;
  return stage;
}
function fromStage() { stage?.remove(); stage = null; camera.clearViewOffset(); }

// ------------------------------------------------------------------ cards
const REST = { rx: -0.10, ry: 0.08 };
export async function mountPouches({ cards, projects, still = false, tearAllowed = () => true }) {
  await Promise.all(["800 40px Geist", "400 20px Geist", "700 20px Geist"].map((f) => document.fonts.load(f).catch(() => {})));
  makeBubbles(textBoxes(projects.map((p) => p.print)));   // before the surface is built: it carries them
  setup();
  sizeTo(cards[0].offsetWidth || 300);
  const units = [];
  for (const [k, a] of cards.entries()) {
    const p = projects[k];
    const img = new Image(); img.src = `/img/projects/${p.id}.webp`;
    try { await img.decode(); } catch { continue; }
    const cv = document.createElement("canvas"); cv.className = "pouch-canvas"; cv.setAttribute("aria-hidden", "true");
    a.append(cv);
    const prints = printLayers(p.print, img);
    const st = { ...REST, p: 0, from: -1, fly: 0, pop: 0, burst: 0, rise: 0, shake: 0, t: 0, sparks: [], turn: 0, shade: 0 };
    const render = () => draw(cv, prints, st);
    render();
    a.classList.add("is-sealed");
    units.push({ a, render, st });
    // let the page breathe between pouches (each print takes a moment to make)
    await new Promise((r) => requestAnimationFrame(() => r()));

    // ---- opening: a click follows the link; a finished tear opens it after the strip has flown
    const open = () => {
      if (p.ext) { const w = window.open(p.href, "_blank", "noopener"); if (!w) location.href = p.href; }
      else location.href = p.href;
    };
    // one loop per pack while anything moves: tweens, sparks, the tremble
    const tweens = new Map();
    let raf = 0, last = 0, target = cv;
    const tween = (key, to, ms, done) => {
      if (still) { st[key] = to; done?.(); kick(); return; }
      tweens.set(key, { from: st[key] || 0, to, ms, t0: performance.now(), done });
      kick();
    };
    const loop = (now) => {
      raf = 0;
      const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; st.t += dt;
      for (const [key, tw] of tweens) {
        const k = Math.min(1, (now - tw.t0) / tw.ms); st[key] = tw.from + (tw.to - tw.from) * k;
        if (k >= 1) { tweens.delete(key); tw.done?.(); }
      }
      st.sparks = st.sparks.filter((s) => (s.age += dt) < s.max);
      for (const s of st.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vy -= 2.2 * dt; s.vx *= 0.98; }
      st.shake *= Math.exp(-dt * (drag ? 3 : 7));
      draw(target, prints, st);
      if (tweens.size || st.sparks.length || st.shake > 0.01 || drag) raf = requestAnimationFrame(loop);
      else last = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const spray = (n, power = 1) => {
      const bx = st.from * (W / 2 - st.p * W);
      for (let i = 0; i < n && st.sparks.length < 40; i++) {
        const ang = Math.random() * Math.PI * 2, v = (0.4 + Math.random() * 1.1) * power;
        st.sparks.push({ x: bx, y: TEAR_Y, z: 0.06, vx: Math.cos(ang) * v * 0.7 - st.from * 0.4 * power, vy: Math.abs(Math.sin(ang)) * v + 0.3, vz: Math.random() * 0.6, age: 0, max: 0.35 + Math.random() * 0.4, size: 0.04 + Math.random() * 0.06 });
      }
    };
    let pending = 0, drag = null, suppress = false, opened = false;
    a.draggable = false; a.addEventListener("dragstart", (e) => e.preventDefault());
    // opened: the strip snaps off, light bursts out, the pack bounces, lifts toward you, the page fills with light
    const finish = () => {
      if (opened) return;
      opened = true; drag = null; a.classList.add("is-opening"); a.classList.remove("is-tearing");
      st.p = 1;
      target = toStage(cv); cv.style.visibility = "hidden";
      const r = cv.getBoundingClientRect();
      const light = document.createElement("div"); light.className = "pack-light";
      light.style.setProperty("--x", `${r.left + r.width / 2}px`); light.style.setProperty("--y", `${r.top + r.height * 0.33}px`);
      document.body.append(light);
      st.shake = 1; spray(26, 1.6);
      tween("fly", 1, 900); tween("burst", 1, 700); tween("pop", 1, 700);
      setTimeout(() => tween("rise", 1, 750), still ? 0 : 300);
      setTimeout(() => light.classList.add("on"), still ? 0 : 560);
      setTimeout(() => { open(); setTimeout(() => reset(light), 900); }, still ? 50 : 1200);
    };
    // back in the page (an external project opened in a new tab, or restored from cache): a fresh, sealed pack
    const reset = (light) => {
      if (stage) { fromStage(); sizeTo(a.offsetWidth || 300); }
      light?.remove(); document.querySelectorAll(".pack-light").forEach((l) => l.remove());
      opened = false; a.classList.remove("is-opening"); cv.style.visibility = ""; target = cv; tweens.clear();
      Object.assign(st, REST, { p: 0, fly: 0, pop: 0, burst: 0, rise: 0, shake: 0, sparks: [] });
      units.forEach((u) => u.render());
    };
    // hover (mouse): the pouch turns toward the pointer and catches the light
    a.addEventListener("pointermove", (e) => {
      const r = a.getBoundingClientRect();
      if (drag && e.pointerId === drag.id) {
        const x = (e.clientX - r.left) / r.width;
        if (!drag.moved && Math.abs(e.clientX - drag.x0) > 8) { drag.moved = true; a.classList.add("is-tearing"); kick(); }
        if (drag.moved) {
          const np = Math.max(st.p, Math.min(1, drag.from < 0 ? x : 1 - x)), dp = np - st.p;
          st.p = np; e.preventDefault();
          if (dp > 0) { spray(Math.ceil(dp * 70)); st.shake = Math.min(1, st.shake + dp * 2.2); }
          if (st.p >= 0.97) finish();   // cut all the way across: it opens right away
          kick();
        }
        return;
      } else if (e.pointerType === "mouse" && !opened && !a.classList.contains("dragging") && !still) {
        st.rx = REST.rx + ((e.clientY - r.top) / r.height - 0.5) * 0.35; st.ry = REST.ry + ((e.clientX - r.left) / r.width - 0.5) * 0.45;
      } else return;
      if (!pending) pending = requestAnimationFrame(() => { pending = 0; if (!raf) draw(target, prints, st); });
    });
    a.addEventListener("pointerleave", () => { if (!drag && !opened && !still) { Object.assign(st, REST); if (!raf) render(); } });
    // a press near the top, from one side, begins a cut (it doesn't start a drag or turn the carousel)
    a.addEventListener("pointerdown", (e) => {
      if (opened || e.button > 0 || !tearAllowed(a)) return;
      const r = a.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      if (y > 0.26 || (x > 0.38 && x < 0.62)) return;
      e.stopPropagation();
      drag = { id: e.pointerId, x0: e.clientX, from: x < 0.5 ? -1 : 1, moved: false };
      st.from = drag.from; st.p = 0;
      try { a.setPointerCapture(e.pointerId); } catch {}
    });
    const release = () => {
      if (!drag) return;
      const was = drag; drag = null; a.classList.remove("is-tearing");
      if (!was.moved) return;
      suppress = true; setTimeout(() => { suppress = false; }, 0);
      if (opened) return;
      // most of the way: the blade finishes the cut by itself; not far enough: the cut closes again
      if (st.p >= 0.7) tween("p", 1, 140, finish);
      else tween("p", 0, 260);
    };
    a.addEventListener("pointerup", release); a.addEventListener("pointercancel", release);
    a.addEventListener("click", (e) => { if (suppress || opened) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    // back from the project (page restored from cache): a fresh, sealed pouch
    addEventListener("pageshow", (e) => { if (e.persisted && (opened || stage)) reset(); });
  }
  // the cards changed size (grid ⇄ carousel, window resized): re-render at the new size
  const resize = () => { if (sizeTo(cards[0].offsetWidth || 300)) units.forEach((u) => u.render()); };
  const BUDGET = TOUCH ? 2 : 4;
  let flushing = 0, settle = 0;
  const exact = (u) => { u.st.turn = u.want.turn; u.st.shade = u.want.shade; u.render(); };
  function flush() {
    flushing = 0;
    const late = []; let behind = false;
    for (const u of units) {
      if (!u.want) continue;
      const err = Math.abs(u.want.turn - u.st.turn) + Math.abs(u.want.shade - u.st.shade) * 0.5;
      if (err === 0) continue;
      const enough = u.want.far ? (TOUCH ? 0.1 : 0.04) : (TOUCH ? 0.012 : 0.004);   // radians: the far side may lag a few degrees
      if (err < enough) { behind = true; continue; }
      late.push({ u, score: err * (u.want.far ? 0.35 : 1) });
    }
    late.sort((a, b) => b.score - a.score);
    late.slice(0, BUDGET).forEach(({ u }) => exact(u));
    if (late.length > BUDGET) flushing = requestAnimationFrame(flush);
    // once the turning stops, the small leftovers are drawn exactly (a few per frame)
    clearTimeout(settle);
    if (behind || late.length > BUDGET) settle = setTimeout(function rest() {
      const left = units.filter((u) => u.want && (u.want.turn !== u.st.turn || u.want.shade !== u.st.shade));
      left.slice(0, BUDGET).forEach(exact);
      if (left.length > BUDGET) settle = setTimeout(rest, 16);
    }, 140);
  }
  new ResizeObserver(resize).observe(cards[0]);
  return {
    resize, refresh: () => units.forEach((u) => u.render()),
    // the carousel: draw this card turned by `deg` (a real 3D turn), darkened by `shade`; null = face on.
    // Each pouch render is real GPU work (and a copy into the card's canvas), so per frame only a few are
    // drawn: those furthest behind where they should be, the near side before the far side (which is dim,
    // mostly hidden, and only needs to keep roughly up). Phones get a smaller budget.
    turn(card, deg, shade = 0) {
      const u = units.find((x) => x.a === card); if (!u) return;
      u.want = { turn: deg == null ? 0 : deg * Math.PI / 180, shade, far: deg != null && Math.abs(deg) > 90 };
      if (!flushing) flushing = requestAnimationFrame(flush);
    },
    relief(k) { if (k !== RELIEF) { RELIEF = k; units.forEach((u) => u.render()); } },
  };
}
