// The project carousel, ported from React Bits "FlexCarousel" (reactbits.dev, MIT + Commons Clause,
// © David Haz) to plain WebGL 2: the same endless strip, spring, flick and "liquid" lens that bends the
// cards towards the edges. The cards are our own: a polished chrome frame around the project's
// screenshot, its name engraved in the metal; the light on the chrome runs along as the cards move.
//
// flexCarousel(container, { items: [{ src, name, pos }], onChange(i), onSelect(i), onMotion(on) }) → { goTo(i), step(d), index, reset() }
// The strip is drawn once, flat out, before it is ever seen; the container then gets "is-ready", and "is-in"
// when it is on screen. Appearing is a CSS transition (a rise from below) of the finished picture, so it costs no drawing at all.

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const wrap = (v, size) => ((((v + size / 2) % size) + size) % size) - size / 2;
const easeInOut = (v) => { const t = clamp01(v); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const LENS = { width: 0.74, height: 1.18, tilt: 62, bend: 0.34, reach: 0.38, dispersion: 0.45 };   // the "liquid" preset
const SQUEEZE = 0.07;

// the card, as shares of its width
const ASPECT = 0.8, TEX_W = 880, TEX_H = TEX_W / ASPECT, RIM = 0.034, LIP = 0.135, RADIUS = 0.075;

const cardVertex = `#version 300 es
in vec3 position;
in vec2 uv;
uniform vec4 uRect;
uniform vec2 uResolution;
out vec2 vUv;
out vec2 vLocal;
void main() {
  vUv = uv;
  vLocal = vec2(position.x, -position.y) * uRect.zw;
  vec2 px = uRect.xy + vLocal;
  gl_Position = vec4(px.x / uResolution.x * 2.0 - 1.0, 1.0 - px.y / uResolution.y * 2.0, 0.0, 1.0);
}
`;

const cardFragment = `#version 300 es
precision highp float;
uniform sampler2D tMap;
uniform vec2 uSize;
uniform float uAlpha;
uniform float uReady;
uniform float uDpr;
uniform float uLight;     // where the card is on screen, -1 … 1: moves the light on the metal
in vec2 vUv;
in vec2 vLocal;
out vec4 fragColor;

float roundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// one lamp above, one below: two opposite bright wedges, as on the record
float lamp(float a) {
  float w = pow(0.5 + 0.5 * cos(2.0 * a), 5.0), s = pow(0.5 + 0.5 * cos(2.0 * a + 2.1), 3.0);
  return 0.17 + 0.8 * w + 0.24 * s;
}

void main() {
  float w = uSize.x, rim = w * ${RIM.toFixed(4)}, lip = w * ${LIP.toFixed(4)}, rad = w * ${RADIUS.toFixed(4)};
  float sd = roundedBox(vLocal, uSize * 0.5, rad);
  float mask = clamp(0.5 - sd * uDpr, 0.0, 1.0);
  // the window for the screenshot: rim on three sides, the engraved lip below (vLocal.y runs down)
  vec2 half_ = vec2(uSize.x * 0.5 - rim, (uSize.y - rim - lip) * 0.5);
  float inner = roundedBox(vLocal - vec2(0.0, (rim - lip) * 0.5), half_, rad - rim);
  vec4 tex = texture(tMap, vec2(vLocal.x / uSize.x + 0.5, 0.5 - vLocal.y / uSize.y));

  // chrome: light by direction from the middle of the card, plus how each edge is bevelled
  vec2 dir = vLocal / uSize;
  float a = atan(dir.x, -dir.y) - 0.55 + uLight * 1.5;
  float metal = lamp(a);
  float outer = smoothstep(rim * 0.42, 0.0, -sd);                 // rolled outer edge
  float roll = smoothstep(rim * 0.36, 0.0, inner);                // and the step down to the glass
  metal = mix(metal, lamp(a + 0.95) * 1.1, outer * 0.75);
  metal = mix(metal, lamp(a + 1.7) * 0.6, roll * 0.85);
  metal += (hash(floor(vec2(vLocal.y * 1.6, 3.0))) - 0.5) * 0.022; // a trace of brushing
  vec3 chrome = clamp(metal, 0.0, 1.0) * vec3(0.965, 0.98, 1.0);
  // the name: cut into the metal, with a lit lower edge
  float cut = 1.0 - tex.r, lit = 1.0 - texture(tMap, vec2(vLocal.x / uSize.x + 0.5, 0.5 - (vLocal.y - 1.2) / uSize.y)).r;
  chrome = mix(chrome + vec3(max(lit - cut, 0.0) * 0.4), vec3(0.055, 0.058, 0.065), cut * 0.94);

  vec3 shot = mix(vec3(0.085, 0.09, 0.1), tex.rgb, uReady);
  shot *= 1.0 - 0.42 * smoothstep(w * 0.022, 0.0, -inner);        // it sits below the frame
  float glass = smoothstep(0.16, 0.0, abs(dot(dir, vec2(0.8, 0.6)) + 0.2 - uLight * 0.9));
  shot += glass * 0.045;
  vec3 color = mix(shot, chrome, clamp(inner * uDpr + 0.5, 0.0, 1.0));
  float alpha = mask * uAlpha;
  fragColor = vec4(color * alpha, alpha);
}
`;

const lensVertex = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const lensFragment = `#version 300 es
precision highp float;
uniform sampler2D tScene;
uniform vec2 uResolution;
uniform float uDpr;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uAngle;
uniform float uExponent;
uniform float uInner;
uniform float uOuter;
uniform float uFlow;
uniform float uCurl;
uniform float uDispersion;
uniform float uStrength;
uniform float uSceneAlpha;
out vec4 fragColor;

void main() {
  vec2 frag = gl_FragCoord.xy / uDpr;
  vec2 uv = frag / uResolution;
  vec2 rel = frag - vec2(uCenter.x, uResolution.y - uCenter.y);
  float ca = cos(uAngle);
  float sa = sin(uAngle);
  vec2 local = vec2(ca * rel.x + sa * rel.y, -sa * rel.x + ca * rel.y);
  vec2 k = max(abs(local) / uHalf, vec2(1e-5));
  float nd = pow(pow(k.x, uExponent) + pow(k.y, uExponent), 1.0 / uExponent);
  vec2 grad = pow(k, vec2(uExponent - 1.0)) * sign(local) / uHalf * pow(nd, 1.0 - uExponent);
  float glen = max(length(grad), 1e-6);
  float edge = (nd - 1.0) / glen;
  vec2 outward = grad / glen;
  vec2 normal = vec2(ca * outward.x - sa * outward.y, sa * outward.x + ca * outward.y);
  vec2 along = vec2(-normal.y, normal.x);

  float t = clamp((edge + uInner) / (uInner + uOuter), 0.0, 1.0);
  float ramp = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float slope = 16.0 * t * t * (1.0 - t) * (1.0 - t);
  float reachX = rel.x / (uResolution.x * 0.5);
  float side = smoothstep(0.02, 0.3, abs(reachX)) * (uCurl == 0.0 ? sign(reachX) : uCurl);
  float lift = ramp * side * uFlow * uStrength;
  vec2 swirl = along * along.y * side * slope * uFlow * uStrength * 0.35;
  vec2 drift = vec2(0.0, -lift) - swirl;
  vec2 shifted = uv + drift / uResolution;

  vec2 texels = uResolution * uDpr;
  vec2 gx = dFdx(shifted);
  vec2 gy = dFdy(shifted);
  gx *= min(1.0, 3.0 / max(length(gx * texels), 1e-4));
  gy *= min(1.0, 3.0 / max(length(gy * texels), 1e-4));

  vec4 color = textureGrad(tScene, shifted, gx, gy);
  vec2 spread = vec2(0.0, side * slope * uFlow * uStrength) / uResolution * uDispersion;
  float spreadPx = length(spread * texels);
  if (color.a > 0.002 && spreadPx > 0.25) {
    vec3 base = color.rgb / color.a;
    vec3 sumColor = vec3(0.0);
    vec3 sumWeight = vec3(0.0);
    for (int i = 0; i < 12; i++) {
      float s = (float(i) + 0.5) / float(12);
      vec4 c = textureGrad(tScene, shifted + spread * (s - 0.5), gx, gy);
      vec3 w = max(1.0 - abs(vec3(s) - vec3(0.15, 0.5, 0.85)) * 2.6, 0.0) * c.a;
      sumColor += c.rgb * (w / max(c.a, 0.002));
      sumWeight += w;
    }
    vec3 split = mix(base, sumColor / max(sumWeight, vec3(1e-4)), clamp(sumWeight * 2.0, 0.0, 1.0));
    color.rgb = mix(color.rgb, clamp(split, 0.0, 1.0) * color.a, smoothstep(0.25, 1.5, spreadPx));
  }

  fragColor = color * uSceneAlpha;
}
`;


function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, source.trim()); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s); gl.deleteShader(s);
  }
  gl.bindAttribLocation(p, 0, "position"); gl.bindAttribLocation(p, 1, "uv"); gl.linkProgram(p);
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

export function flexCarousel(container, { items, cardHeight = 0.58, maxWidth = 0.34, gap = 26, onChange, onSelect, onMotion } = {}) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, coarse = matchMedia("(pointer: coarse)").matches;
  const canvas = document.createElement("canvas"); canvas.className = "flex__canvas"; canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) return null;
  container.prepend(canvas);

  let cardP, lensP, quad, tri, target, fbo;
  const MIP = gl.LINEAR_MIPMAP_LINEAR;
  const params = (min) => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const buffer = (rows, stride) => {
    const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, stride === 5 ? 3 : 2, gl.FLOAT, false, stride * 4, 0);
    if (stride === 5) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12); }
    return vao;
  };
  function build() {
    cardP = program(gl, cardVertex, cardFragment); lensP = program(gl, lensVertex, lensFragment);
    quad = buffer([-0.5, 0.5, 0, 0, 1, -0.5, -0.5, 0, 0, 0, 0.5, 0.5, 0, 1, 1, 0.5, -0.5, 0, 1, 0], 5); tri = buffer([-1, -1, 3, -1, -1, 3], 2);
    target = gl.createTexture(); fbo = gl.createFramebuffer();
    gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
  }

  // ---------------------------------------------------------------- the cards' pictures
  // drawn once per card: the screenshot cropped into its window, the name on white below (white = metal)
  const slots = items.map((item) => ({ item, ready: 0, loaded: false, failed: false, art: null, tex: null }));
  function paint(slot, image) {
    const c = document.createElement("canvas"); c.width = TEX_W; c.height = TEX_H; const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, TEX_W, TEX_H);
    const rim = RIM * TEX_W, lip = LIP * TEX_W, w = TEX_W - rim * 2, h = TEX_H - rim - lip;
    const [px, py, zoom = 1] = slot.item.pos || [0.5, 0.5], k = Math.max(w / image.naturalWidth, h / image.naturalHeight) * zoom, sw = w / k, sh = h / k;
    g.imageSmoothingQuality = "high";
    g.drawImage(image, (image.naturalWidth - sw) * px, (image.naturalHeight - sh) * py, sw, sh, rim - 2, rim - 2, w + 4, h + 4);
    g.fillStyle = "#000"; g.font = `500 ${Math.round(TEX_W * 0.052)}px Geist, sans-serif`; g.letterSpacing = "-0.8px"; g.textBaseline = "middle"; g.textAlign = "center";
    g.fillText(slot.item.name, TEX_W / 2, TEX_H - lip * 0.48);
    return c;
  }
  function upload(slot) {
    slot.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, slot.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, slot.art); params(MIP); gl.generateMipmap(gl.TEXTURE_2D);
    const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  const font = document.fonts?.load ? Promise.race([document.fonts.load("500 46px Geist"), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}) : Promise.resolve();
  // one card at a time, each in a quiet moment, so preparing them never holds up a frame
  const quiet = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 400 }) : setTimeout(r, 30)));
  const pictures = slots.map((slot) => { const image = new Image(); image.decoding = "async"; image.src = slot.item.src; return image.decode().then(() => image); });
  pictures.forEach((p) => p.catch(() => {}));
  (async () => {
    await font;
    for (const [i, slot] of slots.entries()) {
      try { const image = await pictures[i]; await quiet(); slot.art = paint(slot, image); await quiet(); if (!lost) upload(slot); slot.loaded = true; } catch { slot.failed = true; }
      if (container.classList.contains("is-in")) { dirty = true; start(); }
    }
    await quiet(); prime();
  })();
  setTimeout(() => prime(), 4000);   // a slow connection: show what's there, the rest fades in

  // ---------------------------------------------------------------- state
  let width = 1, height = 1, dpr = 1, pos = 0, vel = 0, goal = 0, wheeling = false, wheelAt = 0, raf = 0, last = 0, visible = false, shown = false, primed = false, lost = false, dirty = true, resizing = true;
  let active = -1, layout = null, energy = 0, lastPos = 0, turning = false, instances = [];
  const pointer = { x: 0, y: 0, over: false, down: false, id: -1, startX: 0, startY: 0, startPos: 0, want: 0, dragging: false, touch: false, samples: [] };
  const focus = { index: -1, t: 0, v: 0, target: 0 };   // the picked card grows, the others make way

  function metrics() {
    const portrait = width < height, cardW = Math.min(height * cardHeight * ASPECT, width * (portrait ? 0.7 : maxWidth)), g = portrait ? Math.min(gap, 18) : gap;
    return { cardW, cardH: cardW / ASPECT, pitch: cardW + g, loop: (cardW + g) * slots.length };
  }
  const nearest = (m, at) => ((Math.round(at / m.pitch) % slots.length) + slots.length) % slots.length;
  const snap = (m, at) => Math.round(at / m.pitch) * m.pitch;
  const start = () => { if (!raf && visible && !lost) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const step = (d) => { const m = metrics(); goal = snap(m, goal) + d * m.pitch; wheeling = false; dirty = true; start(); };
  const goTo = (i) => { const m = metrics(); goal += wrap(i * m.pitch - goal, m.loop); wheeling = false; dirty = true; if (!visible) { pos = goal; vel = 0; } start(); };
  const reset = () => { focus.target = 0; dirty = true; start(); };

  function applySize() {
    resizing = false;
    width = Math.max(1, container.clientWidth); height = Math.max(1, container.clientHeight);
    dpr = Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2, Math.sqrt((coarse ? 1.5e6 : 3.7e6) / (width * height)));
    canvas.width = Math.max(2, Math.round(width * dpr)); canvas.height = Math.max(2, Math.round(height * dpr));
    gl.bindTexture(gl.TEXTURE_2D, target); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); params(MIP);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    dirty = true;
  }

  // the first picture, drawn while nobody is looking
  function prime() {
    if (primed || lost) return; primed = true;
    for (const s of slots) if (s.loaded) s.ready = 1;
    if (resizing) applySize(); draw(metrics(), slots.length);
    container.classList.add("is-ready"); enter();
  }
  const enter = () => { if (primed && shown) container.classList.add("is-in"); };

  function frame(now) {
    raf = 0; if (lost) return;
    if (resizing) applySize();
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    const m = metrics(), n = slots.length; let moving = false;
    if (layout && layout.loop !== m.loop) { const k = m.pitch / layout.pitch; pos *= k; goal *= k; }
    layout = m;

    if (wheeling && now - wheelAt > 150) { goal = snap(m, goal); wheeling = false; }
    if (!pointer.dragging) {
      const k = wheeling ? 80 : 55, c = 2 * Math.sqrt(k), steps = Math.ceil(dt * 240), h = dt / steps;
      if (reduce) { pos = goal; vel = 0; }
      for (let i = 0; i < steps; i++) { vel += (k * (goal - pos) - c * vel) * h; pos += vel * h; }
      if (Math.abs(goal - pos) < 0.05 && Math.abs(vel) < 0.5) { pos = goal; vel = 0; } else moving = true;
      if (wheeling) moving = true;
    } else { pos += (pointer.want - pos) * (1 - Math.exp(-dt / 0.045)); goal = pos; moving = true; }   // a touch of weight evens out the pointer's uneven steps
    if (Math.abs(pos) > m.loop * 8) { const s = Math.round(pos / m.loop) * m.loop; pos -= s; goal -= s; pointer.startPos -= s; pointer.want -= s; }
    const cur = nearest(m, pos); if (cur !== active) { active = cur; onChange?.(cur); }

    const speed = reduce ? 0 : Math.min(Math.abs(pos - lastPos) / dt / 2600, 1); lastPos = pos;
    energy += (speed - energy) * (1 - Math.exp(-dt / (speed > energy ? 0.22 : 0.4))); if (energy > 0.001) moving = true;
    focus.v += (64 * (focus.target - focus.t) - 16 * focus.v) * dt; focus.t += focus.v * dt;
    if (Math.abs(focus.target - focus.t) < 0.0005 && Math.abs(focus.v) < 0.001) { focus.t = focus.target; focus.v = 0; } else moving = true;
    for (const s of slots) if (s.loaded && s.ready < 1) { s.ready = Math.min(1, s.ready + dt / 0.45); moving = true; }

    if (moving !== turning) { turning = moving; onMotion?.(moving); }
    if (moving || dirty) { dirty = false; draw(m, n); }
    const hit = pointer.over && !pointer.dragging && at(pointer.x, pointer.y);
    container.classList.toggle("is-over", !!hit);
    if (visible && (moving || pointer.down)) raf = requestAnimationFrame(frame);
  }

  function draw(m, n) {
    const fe = easeInOut(clamp01(focus.t)), grow = Math.max(1, Math.min(1.3, (height * 0.88) / m.cardH, (width * 0.92) / m.cardW)), shrink = 1 - SQUEEZE * energy, draws = [];
    for (let i = 0; i < n; i++) for (let k = -3; k <= 3; k++) {
      const rel = wrap(i * m.pitch - pos, m.loop) + k * m.loop; if (Math.abs(rel) - m.cardW / 2 > width + 40) continue;
      const y = height / 2; let x = width / 2 + rel, scale = shrink, alpha = 1;
      if (fe > 0) { if (i === focus.index && Math.abs(rel) < m.cardW) scale *= 1 + (grow - 1) * fe; else { const part = easeInOut(clamp01(focus.t) * 1.25 - Math.min(Math.abs(rel) / width, 1) * 0.25); x += Math.sign(rel) * part * width * 0.7; alpha *= 1 - part; } }
      const w = m.cardW * scale; if (alpha <= 0.001 || x + w / 2 < -40 || x - w / 2 > width + 40) continue;
      draws.push({ i, rel, x, y, w, h: m.cardH * scale, alpha });
    }
    draws.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel)); instances = draws;
    gl.activeTexture(gl.TEXTURE0); gl.viewport(0, 0, canvas.width, canvas.height);
    // the flat strip …
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(cardP.p); gl.bindVertexArray(quad); gl.uniform2f(cardP.u.uResolution, width, height); gl.uniform1f(cardP.u.uDpr, dpr); gl.uniform1i(cardP.u.tMap, 0);
    for (const d of draws) {
      const s = slots[d.i]; if (s.tex) gl.bindTexture(gl.TEXTURE_2D, s.tex); else gl.bindTexture(gl.TEXTURE_2D, null);
      gl.uniform4f(cardP.u.uRect, d.x, d.y, d.w + 2, d.h + 2); gl.uniform2f(cardP.u.uSize, d.w, d.h); gl.uniform1f(cardP.u.uAlpha, s.tex ? d.alpha : 0); gl.uniform1f(cardP.u.uReady, s.ready); gl.uniform1f(cardP.u.uLight, (d.x / width - 0.5) * 2);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // … then bent by the lens
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, target); gl.generateMipmap(gl.TEXTURE_2D);
    const portrait = width < height, hw = (LENS.width * width * (portrait ? 2.1 : 1)) / 2, hh = (LENS.height * width * (portrait ? 1.7 : 1)) / 2, inner = Math.max(4, LENS.reach * (hw + hh) * 0.5), u = lensP.u;
    gl.useProgram(lensP.p); gl.bindVertexArray(tri); gl.uniform1i(u.tScene, 0); gl.uniform2f(u.uResolution, width, height); gl.uniform1f(u.uDpr, dpr); gl.uniform2f(u.uCenter, width / 2, height / 2); gl.uniform2f(u.uHalf, hw, hh);
    gl.uniform1f(u.uAngle, (LENS.tilt * Math.PI) / 180); gl.uniform1f(u.uExponent, 2); gl.uniform1f(u.uInner, inner); gl.uniform1f(u.uOuter, inner * 1.6); gl.uniform1f(u.uFlow, LENS.bend * (hw + hh) * 0.45); gl.uniform1f(u.uCurl, 0);
    gl.uniform1f(u.uDispersion, LENS.dispersion * 0.12); gl.uniform1f(u.uStrength, 1 - fe); gl.uniform1f(u.uSceneAlpha, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  }

  // ---------------------------------------------------------------- the hand
  const at = (x, y) => instances.findLast((d) => Math.abs(x - d.x) <= d.w / 2 && Math.abs(y - d.y) <= d.h / 2);
  const local = (e) => { const r = container.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  container.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return; const [x, y] = local(e);
    Object.assign(pointer, { down: true, id: e.pointerId, touch: e.pointerType === "touch", startX: x, startY: y, x, y, startPos: pos, dragging: false, samples: [{ x, t: performance.now() }] });
    if (Math.abs(vel) > 40) { goal = pos; vel = 0; }
    dirty = true; start();
  });
  container.addEventListener("pointermove", (e) => {
    const [x, y] = local(e); pointer.x = x; pointer.y = y; pointer.over = e.pointerType === "mouse";
    if (pointer.down && e.pointerId === pointer.id) {
      const dx = x - pointer.startX, dy = y - pointer.startY, slop = pointer.touch ? 10 : 5;
      if (!pointer.dragging) {
        if (pointer.touch && Math.abs(dy) > slop && Math.abs(dy) > Math.abs(dx)) { pointer.down = false; goal = snap(metrics(), pos); return; }   // that's a page scroll
        if (Math.abs(dx) > slop) { pointer.dragging = true; pointer.startX = x; pointer.startPos = pointer.want = pos; focus.target = 0; try { container.setPointerCapture(e.pointerId); } catch {} container.classList.add("is-dragging"); }
      }
      if (pointer.dragging) { pointer.want = pointer.startPos - (x - pointer.startX); vel = 0; const now = performance.now(); pointer.samples.push({ x, t: now }); while (pointer.samples.length > 2 && now - pointer.samples[0].t > 100) pointer.samples.shift(); }
    }
    start();
  });
  container.addEventListener("pointerup", (e) => {
    if (!pointer.down || e.pointerId !== pointer.id) return;
    pointer.down = false; container.classList.remove("is-dragging"); const m = metrics();
    if (pointer.dragging) {
      pointer.dragging = false; const now = performance.now(), a = pointer.samples[0], b = pointer.samples[pointer.samples.length - 1];
      const v = b.t > a.t && now - b.t < 70 ? (-(b.x - a.x) / (b.t - a.t)) * 1000 : 0;
      vel = v; goal = snap(m, pos + v * 0.32); if (Math.abs(v) > 400 && Math.abs(goal - pos) < 1) step(v > 0 ? 1 : -1);
      wheeling = false; start(); return;
    }
    const [x, y] = local(e), hit = at(x, y);
    if (!hit) { goal = snap(m, goal); start(); return; }
    // the card in the middle opens; one beside it comes to the middle
    if (hit.i === active && Math.abs(hit.x - width / 2) < m.cardW / 2) select(hit.i);
    else { goal = snap(m, pos + hit.rel); wheeling = false; start(); }
  });
  function select(i) { focus.index = i; if (!reduce) focus.target = 1; dirty = true; start(); onSelect?.(i); }
  container.addEventListener("pointerleave", () => { pointer.over = false; start(); });
  container.addEventListener("pointercancel", () => { pointer.down = pointer.dragging = false; container.classList.remove("is-dragging"); goal = snap(metrics(), pos); start(); });
  // sideways scrolling turns it; up and down stays the page's
  container.addEventListener("wheel", (e) => {
    if (e.ctrlKey) return; const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX, dy = e.shiftKey ? 0 : e.deltaY; if (Math.abs(dx) <= Math.abs(dy)) return;
    e.preventDefault(); const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1;
    goal += Math.max(-120, Math.min(120, dx * unit)) * 1.25; wheeling = true; wheelAt = performance.now(); start();
  }, { passive: false });

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; });
  canvas.addEventListener("webglcontextrestored", () => { lost = false; build(); slots.forEach((s) => s.art && upload(s)); resizing = dirty = true; start(); });
  build();
  new ResizeObserver(() => { resizing = true; start(); }).observe(container);
  new IntersectionObserver((es) => { const e = es[es.length - 1]; visible = e.isIntersecting; if (e.intersectionRatio > 0.3) { shown = true; enter(); } else if (e.intersectionRatio < 0.01) { shown = false; container.classList.remove("is-in"); }   // out of sight: ready to rise again, after the waves
    start(); }, { threshold: [0, 0.01, 0.32] }).observe(container);
  return { goTo, step, reset, select, get index() { return active; } };
}
