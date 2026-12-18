// Project cards as vacuum-sealed chrome sachets: a real 3D pouch (three.js) with crimped seals, tear
// notches, a raised tray and the project's screenshot sealed under film; navy print on polished foil.
// One shared renderer draws every pouch once into its own canvas and again only while it is hovered
// or being opened. Open one with a click, or tear its top strip off like a pack of cards.
//
// mountPouches({ cards, projects, still }) → { resize(), refresh() }
//   cards: the card links (<a class="card">), projects: { id, href, ext, print: { name[], nameSize, sub[], claim, spec[], fine[] } }

import * as THREE from "./vendor/three.module.js";

// ------------------------------------------------------------------ layout
// The pouch is 1 wide and 1.4 tall (5:7). Layout in fractions of width (x) and height (y, top down).
const W = 1, H = 1.4;
const TOUCH = matchMedia("(pointer: coarse)").matches;
const TEX_W = TOUCH ? 768 : 1024, TEX_H = Math.round(TEX_W * H);   // the print's resolution (lighter on phones)
const SEAL_TB = 0.075, SEAL_SIDE = 0.07;
const TRAY = { x0: 0.09, x1: 0.91, y0: 0.105, y1: 0.86, r: 0.07 };
const PRODUCT = { cx: 0.60, cy: 0.525, hw: 0.27, hh: 0.155, r: 0.13, rot: -4 * Math.PI / 180 };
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
// height in world units at (x, y) — x across 0..1, y down 0..1
function height(x, y) {
  const X = x, Y = y * H;                       // isotropic coordinates
  // pouch body: the inside of the seals puffs up softly
  const body = -sdRoundRect(X, Y, 0.5, H / 2, 0.5 - SEAL_SIDE, H * (0.5 - SEAL_TB), 0.03);
  let h = 0;
  if (body > 0) {
    h += 0.026 * smooth(0, 0.2, body);
    h += 0.0024 * fbm(X * 4.2, Y * 4.2, 3) * (0.45 + 0.55 * Math.exp(-body / 0.06));      // soft foil ripples, stronger near the seals
  } else {
    // seals: fine crimp ribs (top/bottom) and a dotted knurl (sides)
    const inTB = y < SEAL_TB || y > 1 - SEAL_TB;
    if (inTB) h += 0.0009 * (0.5 + 0.5 * Math.sin(X * Math.PI * 2 * 92));
    else h += 0.0005 * (Math.sin(X * Math.PI * 2 * 140) * Math.sin(Y * Math.PI * 2 * 140));
    h += 0.0006 * fbm(X * 30, Y * 30, 2);
  }
  // the tray: a raised plateau with a thick rounded rim just inside its edge
  const t = -sdRoundRect(X, Y, (TRAY.x0 + TRAY.x1) / 2, (TRAY.y0 + TRAY.y1) / 2 * H, (TRAY.x1 - TRAY.x0) / 2, (TRAY.y1 - TRAY.y0) / 2 * H, TRAY.r);
  if (t > -0.02) {
    h += 0.004 * smooth(-0.004, 0.01, t);
    h += 0.0065 * Math.exp(-((t - 0.011) ** 2) / (2 * 0.0055 ** 2));
  }
  // the product (the screenshot): a thick rounded object, film pulled tight over it
  const c = Math.cos(-PRODUCT.rot), s = Math.sin(-PRODUCT.rot);
  const dx = X - PRODUCT.cx, dy = Y - PRODUCT.cy * H;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const p = -sdRoundRect(lx, ly, 0, 0, PRODUCT.hw, PRODUCT.hh * H, PRODUCT.r);
  if (p > 0) {
    // continuous with the film skirt outside (no crease at the edge), then an S-shaped shoulder up to the top
    h += 0.006 + 0.019 * smooth(0, 0.085, p) + 0.003 * smooth(0.06, 0.25, p);
    h += 0.0012 * fbm(lx * 11 + 7, ly * 11, 2);                                          // the film is never perfectly flat on top
  } else if (t > 0) {
    h += 0.006 * Math.exp(p / 0.022);                                                    // the film tents down from its edge
  }
  if (t > 0) h += 0.0028 * fbm(lx * 6 + 3, ly * 16, 3) * Math.exp(-Math.abs(p) / 0.03);  // creases where the film pulls round it
  if (t > 0 && p < 0) h += 0.0016 * Math.abs(fbm(Math.atan2(ly, lx) * 3.2, Math.hypot(lx, ly) * 2, 2)) * Math.exp(p / 0.07); // a few radiating folds in the tray film
  return h;
}

// height field → displacement (geometry) and a normal map (all the fine slopes)
function buildSurface() {
  const w = TOUCH ? 384 : 512, hgt = Math.round(w * H), hf = new Float32Array(w * hgt);
  let max = 0;
  for (let j = 0; j < hgt; j++) for (let i = 0; i < w; i++) { const v = height(i / (w - 1), j / (hgt - 1)); hf[j * w + i] = v; if (v > max) max = v; }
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
  return { disp: dt, normal: nt, max };
}

// ------------------------------------------------------------------ print (per project)
const INK = "#1d2038", INK_SOFT = "#353954";
function roundRectPath(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function productPath(ctx, inset = 0) {
  const k = TEX_W, i = inset * k;
  ctx.save(); ctx.translate(PRODUCT.cx * k, PRODUCT.cy * TEX_H); ctx.rotate(PRODUCT.rot);
  roundRectPath(ctx, -PRODUCT.hw * k + i, -PRODUCT.hh * TEX_H + i, 2 * PRODUCT.hw * k - 2 * i, 2 * PRODUCT.hh * TEX_H - 2 * i, Math.max(4, PRODUCT.r * k - i));
  ctx.restore();
}
function outlinePath(ctx) {
  // the pouch silhouette: rounded corners and two tear notches in the side seals
  const k = TEX_W, r = 0.045 * k, ny = 0.105 * TEX_H, nd = 0.026 * k, nh = 0.018 * TEX_H;
  ctx.beginPath();
  ctx.moveTo(r, 0); ctx.lineTo(k - r, 0); ctx.quadraticCurveTo(k, 0, k, r);
  ctx.lineTo(k, ny - nh); ctx.lineTo(k - nd, ny); ctx.lineTo(k, ny + nh);
  ctx.lineTo(k, TEX_H - r); ctx.quadraticCurveTo(k, TEX_H, k - r, TEX_H); ctx.lineTo(r, TEX_H); ctx.quadraticCurveTo(0, TEX_H, 0, TEX_H - r);
  ctx.lineTo(0, ny + nh); ctx.lineTo(nd, ny); ctx.lineTo(0, ny - nh);
  ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0); ctx.closePath();
}
function printLayers(p, shot) {
  const k = TEX_W / 300;   // the print is laid out in 300px card units
  // colour: silver foil, navy ink, the screenshot under the film
  const col = document.createElement("canvas"); col.width = TEX_W; col.height = TEX_H;
  const c = col.getContext("2d");
  c.save(); outlinePath(c); c.clip();
  const g = c.createLinearGradient(0, 0, TEX_W, TEX_H); g.addColorStop(0, "#fbfbfc"); g.addColorStop(0.5, "#eef0f3"); g.addColorStop(1, "#f6f7f9");
  c.fillStyle = g; c.fillRect(0, 0, TEX_W, TEX_H);
  // the screenshot, cropped into the product's shape
  c.save(); productPath(c, SHOT_INSET); c.clip();
  const pw = 2 * PRODUCT.hw * TEX_W * 1.06, ph = pw * shot.height / shot.width;
  c.translate(PRODUCT.cx * TEX_W, PRODUCT.cy * TEX_H); c.rotate(PRODUCT.rot);
  c.filter = "saturate(.9) contrast(.96)";
  c.drawImage(shot, -pw / 2, -Math.max(ph, 2 * PRODUCT.hh * TEX_H * 1.1) / 2, pw, Math.max(ph, 2 * PRODUCT.hh * TEX_H * 1.1));
  c.filter = "none"; c.restore();
  // the print
  const mask = document.createElement("canvas"); mask.width = TEX_W; mask.height = TEX_H;
  const m = mask.getContext("2d"); m.fillStyle = "#fff"; m.strokeStyle = "#fff"; m.lineWidth = 2.2; m.lineJoin = "round";
  const text = (str, x, y, size, weight, color, track = -0.02) => {
    for (const ctx of [c, m]) { ctx.font = `${weight} ${size * k}px Geist, "Helvetica Neue", Arial, sans-serif`; ctx.letterSpacing = `${track * size * k}px`; }
    c.fillStyle = color; c.fillText(str, x * k, y * k); m.fillText(str, x * k, y * k); m.strokeText(str, x * k, y * k);
  };
  let y = 84;   // below the tray's rim, inside the rectangle
  for (const line of p.name) { text(line, 38, y, p.nameSize, 800, INK, -0.035); y += p.nameSize * 0.92; }
  y += 4;
  for (const line of p.sub) { text(line, 39, y, 16, 400, INK_SOFT, -0.01); y += 16.5; }
  text(p.claim, 39, 298, 15.5, 700, INK, -0.01);
  p.spec.forEach((line, n) => text(line, 39, 313 + n * 13.5, 13, 400, INK_SOFT, -0.005));
  p.fine.forEach((line, n) => text(line, 39, 337 + n * 9.2, 7.4, 400, INK_SOFT, 0));
  c.restore();
  // material: R = occlusion (unused), G = roughness, B = metalness
  const orm = document.createElement("canvas"); orm.width = TEX_W; orm.height = TEX_H;
  const o = orm.getContext("2d");
  o.fillStyle = "rgb(255, 52, 255)"; o.fillRect(0, 0, TEX_W, TEX_H);                     // foil: polished metal
  // the ink is not metal, and satin
  const md = m.getImageData(0, 0, TEX_W, TEX_H), od = o.getImageData(0, 0, TEX_W, TEX_H);
  for (let i = 0; i < md.data.length; i += 4) {
    const ink = md.data[i + 3] / 255;
    od.data[i + 1] = 52 + ink * (175 - 52);
    od.data[i + 2] = 255 * (1 - ink);
  }
  o.putImageData(od, 0, 0);
  // the screenshot sits under glossy film: not metal, smooth
  // (feathered, so the seam between print and foil never shows as a hard line)
  o.save(); o.filter = `blur(${0.004 * TEX_W}px)`; productPath(o, SHOT_INSET + 0.003); o.fillStyle = "rgb(255, 34, 0)"; o.fill(); o.restore();
  // gloss: only the film pulled over the product
  const cc = document.createElement("canvas"); cc.width = TEX_W; cc.height = TEX_H;
  const ccx = cc.getContext("2d"); ccx.fillStyle = "#000"; ccx.fillRect(0, 0, TEX_W, TEX_H); ccx.filter = `blur(${0.012 * TEX_W}px)`; productPath(ccx, -0.012); ccx.fillStyle = "#fff"; ccx.fill();
  // alpha: the silhouette
  const a = document.createElement("canvas"); a.width = TEX_W; a.height = TEX_H;
  const ac = a.getContext("2d"); ac.fillStyle = "#000"; ac.fillRect(0, 0, TEX_W, TEX_H); outlinePath(ac); ac.fillStyle = "#fff"; ac.fill();
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const ormT = new THREE.CanvasTexture(orm), alphaT = new THREE.CanvasTexture(a);
  return { map, orm: ormT, alpha: alphaT, clear: new THREE.CanvasTexture(cc) };
}


// ------------------------------------------------------------------ renderer (one for all cards)
// Each card's canvas has room above the pouch (HEAD) so the torn-off strip can fly up into it.
const CSS_W = 340, CSS_H = 476, HEAD = 170, CV_H = CSS_H + HEAD;
export const HEADROOM = HEAD / CSS_H;   // for the CSS: the canvas starts this many card-heights above the card
let renderer, scene, camera, material, stripMat, pouch, body, strip, stripPivot, cut, flare, lineMat, STRIP_Y, TEAR_Y;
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
    lg.addColorStop(0, "#ffffff"); lg.addColorStop(0.35, "#b9bcc3"); lg.addColorStop(0.7, "#55585f"); lg.addColorStop(1, "#1f2024");
    gc.fillStyle = lg; gc.fillRect(0, 0, 256, 256);
    gc.globalCompositeOperation = "lighter"; gc.fillStyle = "rgba(255,255,255,.55)"; gc.translate(128, 128); gc.rotate(-0.5); gc.fillRect(-300, -14, 600, 28); gc.fillStyle = "rgba(255,255,255,.25)"; gc.fillRect(-300, 40, 600, 10);
    const front = new THREE.CanvasTexture(g); front.colorSpace = THREE.SRGBColorSpace;
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ map: front, color: new THREE.Color(1, 1, 1).multiplyScalar(1.6), side: THREE.DoubleSide }));
    fm.position.set(0, 0.5, 7); fm.rotation.set(0, Math.PI, 0); s.add(fm);
    panel(9, 3.2, 0, 4.5, 2, 0, Math.PI / 2.4, 4.5);            // overhead softbox, tilted toward the front
    panel(2.2, 7, -5.5, 0.5, 2.5, Math.PI / 2.6, 0, 3.4);        // tall strip, left
    panel(1.4, 7, 5.5, 0, 1.5, -Math.PI / 2.4, 0, 2.2, 0xe8eeff);// thinner strip, right, slightly cool
    panel(10, 2, 0, -4.5, 3, 0, -Math.PI / 2.2, 0.9);            // floor bounce
    panel(8, 5, 0, 1, -6, 0, 0, 0.55);                            // faint back wall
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
    displacementMap: surface.disp, displacementScale: surface.max,
    clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1, alphaTest: 0.5, side: THREE.FrontSide,
  });
  // the pouch in two pieces: the body, and the strip above the tear line (at the notches)
  const TEAR = 0.105;
  const part = (v0, v1, segY) => {
    const g = new THREE.PlaneGeometry(W, (v1 - v0) * H, TOUCH ? 150 : 220, segY), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
    return g;
  };
  pouch = new THREE.Group(); scene.add(pouch);
  body = new THREE.Mesh(part(0, 1 - TEAR, TOUCH ? 190 : 276), material); body.position.y = -H / 2 + (1 - TEAR) * H / 2;
  stripMat = material.clone(); stripMat.transparent = true; stripMat.alphaTest = 0.1;
  strip = new THREE.Mesh(part(1 - TEAR, 1, TOUCH ? 24 : 34), stripMat);
  stripPivot = new THREE.Group(); stripPivot.add(strip); pouch.add(body, stripPivot);
  STRIP_Y = H / 2 - TEAR * H / 2; TEAR_Y = H / 2 - TEAR * H;
  // the cut: a bright line along the tear, growing with the finger, and a flare at its tip
  const glow = (inner) => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); const g = inner ? x.createRadialGradient(64, 64, 0, 64, 64, 64) : x.createLinearGradient(0, 0, 0, 128);
    if (inner) { g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(220,235,255,.65)"); g.addColorStop(1, "rgba(200,220,255,0)"); }
    else { g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,1)"); g.addColorStop(1, "rgba(255,255,255,0)"); }
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  lineMat = new THREE.MeshBasicMaterial({ map: glow(false), color: new THREE.Color(1.6, 1.7, 1.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  cut = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.03), lineMat); cut.position.set(0, TEAR_Y, 0.035); pouch.add(cut);
  flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(true), color: new THREE.Color(1.5, 1.6, 1.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  flare.scale.set(0.32, 0.32, 1); pouch.add(flare);
}
// render size follows the cards (grid and carousel differ): CSS width in px → renderer pixels, capped
let sizedFor = 0;
function sizeTo(cssW) {
  const ratio = Math.min(devicePixelRatio || 1, TOUCH ? 2 : 2), px = Math.min(TOUCH ? 760 : 1100, Math.round(cssW * ratio));
  if (Math.abs(px - sizedFor) < 8) return false;
  sizedFor = px;
  renderer.setPixelRatio(1); renderer.setSize(px, Math.round(px * CV_H / CSS_W), false);
  return true;
}

const ease = (t) => 1 - Math.pow(1 - t, 3);
// st: { rx, ry, p (0..1 how far the cut has run), from (-1 from the left edge, 1 from the right), fly (0..1 the strip leaving), pop }
function draw(target, prints, st) {
  for (const m of [material, stripMat]) { m.map = prints.map; m.metalnessMap = prints.orm; m.roughnessMap = prints.orm; m.alphaMap = prints.alpha; m.clearcoatMap = prints.clear; m.needsUpdate = true; }
  pouch.rotation.set(st.rx, st.ry, 0);
  const pop = 1 + 0.025 * Math.sin(Math.PI * Math.min(1, st.pop));
  body.scale.set(pop, pop, 1);
  // the cut
  const p = st.fly > 0 ? 1 : st.p, on = p > 0.001 && st.fly < 0.35;
  cut.visible = flare.visible = on;
  if (on) {
    cut.scale.x = p * W; cut.position.x = st.from * (W / 2 - (p * W) / 2);
    flare.position.set(st.from * (W / 2 - p * W), TEAR_Y, 0.05);
    lineMat.opacity = flare.material.opacity = 1 - st.fly / 0.35;
  }
  // the strip: rips away from the side the cut finished on, curls up and over, and fades
  const e = ease(st.fly), d = -st.from;
  stripPivot.position.set(d * 0.2 * e, STRIP_Y + 0.72 * e, 0.3 * e);
  stripPivot.rotation.set(-0.5 * e, 0.25 * e * d, -0.42 * e * d);
  stripMat.opacity = 1 - Math.max(0, (st.fly - 0.4) / 0.5);
  stripPivot.visible = stripMat.opacity > 0.01;
  renderer.render(scene, camera);
  if (target.width !== renderer.domElement.width || target.height !== renderer.domElement.height) { target.width = renderer.domElement.width; target.height = renderer.domElement.height; }
  const ctx = target.getContext("2d"); ctx.clearRect(0, 0, target.width, target.height); ctx.drawImage(renderer.domElement, 0, 0);
}


// ------------------------------------------------------------------ cards
const REST = { rx: -0.10, ry: 0.08 };
export async function mountPouches({ cards, projects, still = false, tearAllowed = () => true }) {
  await Promise.all(["800 40px Geist", "400 20px Geist", "700 20px Geist"].map((f) => document.fonts.load(f).catch(() => {})));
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
    const st = { ...REST, p: 0, from: -1, fly: 0, pop: 0 };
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
    const tween = (key, to, ms, done) => {
      if (still) { st[key] = to; render(); done?.(); return; }
      const from = st[key], t0 = performance.now();
      const step = (now) => { const t = Math.min(1, (now - t0) / ms); st[key] = from + (to - from) * t; render(); if (t < 1) requestAnimationFrame(step); else done?.(); };
      requestAnimationFrame(step);
    };
    let pending = 0, drag = null, suppress = false, opened = false;
    a.draggable = false; a.addEventListener("dragstart", (e) => e.preventDefault());
    // hover (mouse): the pouch turns toward the pointer and catches the light
    a.addEventListener("pointermove", (e) => {
      const r = a.getBoundingClientRect();
      if (drag && e.pointerId === drag.id) {
        const x = (e.clientX - r.left) / r.width;
        if (!drag.moved && Math.abs(e.clientX - drag.x0) > 8) { drag.moved = true; a.classList.add("is-tearing"); }
        if (drag.moved) { st.p = Math.max(st.p, Math.min(1, drag.from < 0 ? x : 1 - x)); e.preventDefault(); }
      } else if (e.pointerType === "mouse" && !opened && !a.classList.contains("dragging") && !still) {
        st.rx = REST.rx + ((e.clientY - r.top) / r.height - 0.5) * 0.35; st.ry = REST.ry + ((e.clientX - r.left) / r.width - 0.5) * 0.45;
      } else return;
      if (!pending) pending = requestAnimationFrame(() => { pending = 0; render(); });
    });
    a.addEventListener("pointerleave", () => { if (!drag && !opened && !still) { Object.assign(st, REST); render(); } });
    // a press near the top, from one side, begins a tear (it doesn't start a drag or turn the carousel)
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
      if (st.p >= 0.78) {
        opened = true; a.classList.add("is-opening");
        tween("p", 1, 110, () => { tween("pop", 1, 520); tween("fly", 1, 760, () => setTimeout(open, 120)); });
      } else tween("p", 0, 220);
    };
    a.addEventListener("pointerup", release); a.addEventListener("pointercancel", release);
    a.addEventListener("click", (e) => { if (suppress || opened) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    // back from the project (page restored from cache): a fresh, sealed pouch
    addEventListener("pageshow", (e) => { if (e.persisted) { opened = false; a.classList.remove("is-opening"); Object.assign(st, REST, { p: 0, fly: 0, pop: 0 }); render(); } });
  }
  // the cards changed size (grid ⇄ carousel, window resized): re-render at the new size
  const resize = () => { if (sizeTo(cards[0].offsetWidth || 300)) units.forEach((u) => u.render()); };
  new ResizeObserver(resize).observe(cards[0]);
  return { resize, refresh: () => units.forEach((u) => u.render()) };
}
