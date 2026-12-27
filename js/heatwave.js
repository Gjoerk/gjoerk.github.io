// Heatwave, ported from React Bits "Heatwave" (reactbits.dev, MIT + Commons Clause, © David Haz)
// to a plain function. The shader, cursor heat and click waves are unchanged.
//
// heatwave(container, { colors, ... }) → { set(next) }   (paused: true holds it still; reveal: 0 … 1 spreads the waves out from their source)

const MAX_COLORS = 8, MAX_WAVES = 3, MAX_RENDER_DIM = 2400, INTRO_SECONDS = 3.4, WAVE_SECONDS = 2.8;

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform vec3 uColors[8];
uniform float uColorCount;
uniform vec4 uBackground;
uniform vec2 uOrigin;
uniform float uScale;
uniform float uAngle;
uniform float uSpacing;
uniform float uSpread;
uniform float uStretch;
uniform float uSharpness;
uniform float uHeat;
uniform float uFill;
uniform float uHaze;
uniform float uGrain;
uniform float uSeed;
uniform float uShimmer;
uniform float uFlow;
uniform vec4 uCursor;
uniform vec2 uDrag;
uniform vec2 uWaves[3];
uniform vec2 uIntro;
uniform float uFade;
uniform float uOpacity;
out vec4 outColor;

uint hashu(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu;
  x ^= x >> 16u; return x;
}
float hash12(vec2 p) {
  ivec2 c = ivec2(floor(p));
  uint h = hashu(uint(c.x) * 0x9e3779b9u ^ hashu(uint(c.y) + 0x7f4a7c15u));
  return float(h) / 4294967295.0;
}
float speckle(vec2 p) {
  ivec2 c = ivec2(floor(p));
  uint h = hashu(uint(c.x) * 0x9e3779b9u ^ hashu(uint(c.y) + 0x7f4a7c15u + uint(uSeed) * 0x632be5abu));
  return float(h) / 4294967295.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

vec4 ramp(float v) {
  float x = clamp(v, 0.0, 1.0) * uColorCount;
  vec3 c = vec3(0.0);
  float keep = 1.0;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= uColorCount) break;
    float w = smoothstep(float(i), float(i) + 1.0, x);
    c = mix(c, uColors[i], w);
    keep *= 1.0 - w;
  }
  return vec4(c, 1.0 - keep);
}

float feather(float x, float w) {
  if (w <= 0.0) return 1.0;
  float t = clamp(min(x, 1.0 - x) / w, 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

void main() {
  vec2 R  = max(uRes, vec2(1.0));
  vec2 uv = gl_FragCoord.xy / R;
  float t = uTime;

  vec2 P = (uv - uOrigin) * vec2(R.x / R.y, 1.0) * uScale;
  vec2 toCursor = P - uCursor.xy;
  float spot = dot(toCursor, toCursor);
  float near = exp(-spot / 0.035);
  P -= toCursor * uCursor.w * near + uDrag * exp(-spot / 0.07);
  if (uShimmer > 0.0) {
    vec2 drift = vec2(0.0, -uFlow);
    float n1 = noise(P * vec2(6.0, 4.0) + drift) + 0.5 * noise(P * vec2(13.0, 9.0) + drift * 1.7 + 17.0);
    float n2 = noise(P * vec2(5.0, 7.0) + drift * 1.3 + 31.0);
    P += uShimmer * vec2(0.02 * (n1 - 0.75), 0.01 * (n2 - 0.5));
  }
  float ca = cos(uAngle);
  float sa = sin(uAngle);
  P = vec2(ca * P.x - sa * P.y, sa * P.x + ca * P.y);
  vec2 Q = P * vec2(uStretch, 1.0);
  float r  = length(Q);
  float th = atan(Q.x, Q.y);

  float rise = pow(max(r, 1e-4), 0.65) * 6.5;
  float u = rise / uSpacing - t * 0.15;
  float f = fract(u);

  float sp = f < 0.6 ? 0.5 * f / 0.6 : 0.5 + 0.5 * (f - 0.6) / 0.4;

  float ang  = exp(-pow(abs(th) / (0.68 * uSpread), 2.4));
  float wave = pow(sin(3.14159265 * sp), (1.6 + 2.6 * (1.0 - ang)) * uSharpness);

  float amp = 0.55 + 0.10 * smoothstep(0.14, 0.28, r)
                   + 0.10 * smoothstep(0.28, 0.43, r)
                   + 0.13 * smoothstep(0.43, 0.63, r)
                   + 0.12 * smoothstep(0.63, 0.85, r);
  float core = smoothstep(0.02, 0.12, r);
  amp *= core;

  float floorv = uFill * smoothstep(0.45, 0.85, r);
  float v = amp * ang * mix(wave, 1.0, floorv);
  v += uHaze * exp(-pow(th / uSpread, 2.0)) * smoothstep(0.03, 0.3, r);
  v *= uHeat;

  for (int k = 0; k < 3; k++) {
    vec2 pulse = uWaves[k];
    if (pulse.y <= 0.0) continue;
    float band = rise - pulse.x;
    v += pulse.y * exp(-band * band / 0.2) * ang * core * mix(0.35, 1.0, wave);
  }
  v *= 1.0 + uCursor.z * near;
  v += uCursor.z * near * 0.05 * ang;
  v *= 1.0 - smoothstep(uIntro.x - 1.1, uIntro.x, rise);
  v += uIntro.y * exp(-pow((rise - uIntro.x + 0.45) / 0.4, 2.0)) * ang * core * mix(0.3, 1.0, wave) * 0.5;

  vec4 ink = ramp(v);
  ink *= feather(uv.x, uFade * 0.34) * feather(uv.y, uFade * 0.44);
  float speck = (speckle(gl_FragCoord.xy) - 0.5) * uGrain + (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  if (uBackground.a > 0.5) {
    vec3 col = ink.rgb + uBackground.rgb * (1.0 - ink.a) + speck;
    outColor = vec4(clamp(col, 0.0, 1.0), 1.0) * uOpacity;
    return;
  }
  vec3 col = ink.rgb + speck * ink.a;
  outColor = vec4(clamp(col, 0.0, ink.a), ink.a) * uOpacity;
}`;

const NAMES = ["uRes", "uTime", "uColors", "uColorCount", "uBackground", "uOrigin", "uScale", "uAngle", "uSpacing", "uSpread", "uStretch", "uSharpness", "uHeat", "uFill", "uHaze", "uGrain", "uSeed", "uShimmer", "uFlow", "uCursor", "uDrag", "uWaves", "uIntro", "uFade", "uOpacity"];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const placeSource = (source, aspect) => {
  if (source === "top") return { x: 0.5, y: 0.92, angle: Math.PI, scale: 1 };
  if (source === "left") return { x: 0.08, y: 0.5, angle: Math.PI / 2, scale: 1 / aspect };
  if (source === "right") return { x: 0.92, y: 0.5, angle: -Math.PI / 2, scale: 1 / aspect };
  if (source === "center") return { x: 0.5, y: 0.5, angle: 0, scale: 1.84 };
  return { x: 0.5, y: 0.08, angle: 0, scale: 1 };
};
function createProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s); gl.deleteShader(s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  return { program, uniforms: Object.fromEntries(NAMES.map((n) => [n, gl.getUniformLocation(program, n)])) };
}

export function heatwave(container, options = {}) {
  const settings = Object.assign({
    colors: ["#4a3a9c", "#8eb2ea", "#6e8c3c", "#d6f2ef", "#f2d48c"], backgroundColor: "transparent", source: "bottom", tilt: 0, spacing: 1, spread: 1, stretch: 1,
    sharpness: 1, heat: 1, fill: 0.3, haze: 0.25, shimmer: 0, speed: 1, grain: 0.25, fade: 0, opacity: 1, intro: true, mouseInteraction: true, mouseStrength: 1, clickWave: true, paused: false, dpr: undefined,
    reveal: null,   // 0 … 1: how far the waves have spread, set from outside (scrolling) instead of the timed intro
  }, options);
  const settingsRef = { current: settings };
  const canvas = document.createElement("canvas");
  canvas.className = "heatwave"; canvas.setAttribute("aria-hidden", "true"); container.append(canvas);
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "default" });
  let scene = gl && createProgram(gl);
  if (!scene) { canvas.remove(); return { set() {} }; }
  let vao = gl.createVertexArray();
  const probe = document.createElement("canvas"); probe.width = probe.height = 1;
  const probeContext = probe.getContext("2d", { willReadFrequently: true });
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const colorData = new Float32Array(MAX_COLORS * 3);
  const waveData = new Float32Array(MAX_WAVES * 2);
  const background = [0, 0, 0, 0];
  const state = {
    time: 0,
    flow: 0,
    clock: 0,
    reveal: 0,
    frame: 0,
    surge: 0,
    intro: settingsRef.current.intro && !reduce && !settingsRef.current.paused ? 0 : INTRO_SECONDS + 1,
    width: 1,
    height: 1,
    paletteKey: '',
    backgroundKey: '',
    colorCount: 1,
    pointer: { x: 0, y: 0, inside: false, placed: false },
    cursor: { x: 0.5, y: 0.5, glow: 0, energy: 0 },
    trail: { x: 0.5, y: 0.5 },
    drag: { x: 0, y: 0 },
    waves: []
  };
  let raf = 0;
  let last = 0;
  let visible = false;
  const alive = true;
  let lost = false;

  const toRgba = value => {
    if (!probeContext || !value) return [0, 0, 0, 0];
    const css = /^[0-9a-f]{3,8}$/i.test(value) ? `#${value}` : value;
    probeContext.clearRect(0, 0, 1, 1);
    probeContext.fillStyle = 'rgba(0, 0, 0, 0)';
    probeContext.fillStyle = css;
    probeContext.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probeContext.getImageData(0, 0, 1, 1).data;
    return [r / 255, g / 255, b / 255, a / 255];
  };

  const syncColors = s => {
    const key = s.colors.join('|');
    if (key !== state.paletteKey) {
      state.paletteKey = key;
      colorData.fill(0);
      s.colors.forEach((color, index) => colorData.set(toRgba(color).slice(0, 3), index * 3));
      state.colorCount = s.colors.length;
    }
    if (s.backgroundColor !== state.backgroundKey) {
      state.backgroundKey = s.backgroundColor;
      const [r, g, b, a] = toRgba(s.backgroundColor);
      background[0] = r;
      background[1] = g;
      background[2] = b;
      background[3] = a > 0.5 ? 1 : 0;
    }
  };

  const render = () => {
    if (lost) return;
    const s = settingsRef.current;
    syncColors(s);
    const w = canvas.width;
    const h = canvas.height;
    const aspect = state.width / state.height;
    const place = placeSource(s.source, aspect);
    const u = scene.uniforms;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(scene.program);
    gl.bindVertexArray(vao);
    gl.uniform2f(u.uRes, w, h);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform3fv(u.uColors, colorData);
    gl.uniform1f(u.uColorCount, state.colorCount);
    gl.uniform4f(u.uBackground, background[0], background[1], background[2], background[3]);
    gl.uniform2f(u.uOrigin, place.x, place.y);
    gl.uniform1f(u.uScale, place.scale);
    gl.uniform1f(u.uAngle, place.angle + (s.tilt * Math.PI) / 180);
    gl.uniform1f(u.uSpacing, s.spacing);
    gl.uniform1f(u.uSpread, s.spread);
    gl.uniform1f(u.uStretch, 0.68 / s.stretch);
    gl.uniform1f(u.uSharpness, s.sharpness);
    gl.uniform1f(u.uHeat, s.heat);
    gl.uniform1f(u.uFill, s.fill);
    gl.uniform1f(u.uHaze, s.haze * 0.1);
    gl.uniform1f(u.uGrain, s.grain);
    gl.uniform1f(u.uSeed, state.frame);
    gl.uniform1f(u.uShimmer, s.shimmer);
    gl.uniform1f(u.uFlow, state.flow);
    const { cursor } = state;
    const lens = cursor.glow * Math.min(0.3, 0.1 * s.mouseStrength);
    const warmth = cursor.glow * s.mouseStrength * (0.28 + 0.5 * cursor.energy);
    gl.uniform4f(
      u.uCursor,
      (cursor.x - place.x) * aspect * place.scale,
      (cursor.y - place.y) * place.scale,
      warmth,
      lens
    );
    gl.uniform2f(u.uDrag, state.drag.x * aspect * place.scale, state.drag.y * place.scale);
    waveData.fill(0);
    state.waves.forEach((pulse, index) => {
      const age = state.clock - pulse.start;
      const life = clamp(1 - age / WAVE_SECONDS, 0, 1);
      waveData[index * 2] = -0.4 + age * 3.8;
      waveData[index * 2 + 1] = 0.7 * Math.pow(life, 1.6) * pulse.strength;
    });
    gl.uniform2fv(u.uWaves, waveData);
    const scrubbed = s.reveal !== null, ramp = scrubbed ? state.reveal : clamp(state.intro / INTRO_SECONDS, 0, 1);
    const eased = scrubbed ? ramp : 1 - (1 - ramp) * (1 - ramp);
    gl.uniform2f(u.uIntro, ramp >= 1 ? 1000 : -0.6 + eased * 10.6, ramp >= 1 ? 0 : 1 - eased);
    gl.uniform1f(u.uFade, s.fade);
    gl.uniform1f(u.uOpacity, s.opacity * (scrubbed ? Math.min(1, ramp * 3) : 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  };

  const resize = () => {
    const s = settingsRef.current;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const base = Math.min(s.dpr || window.devicePixelRatio || 1, 2);
    const longest = Math.max(width, height) * base;
    const ratio = longest > MAX_RENDER_DIM ? (base * MAX_RENDER_DIM) / longest : base;
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    state.width = width;
    state.height = height;
    render();
  };

  const frame = now => {
    raf = 0;
    if (!alive || !visible || document.hidden || lost) return;
    const s = settingsRef.current;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const moving = !s.paused && !reduce;
    const { pointer, cursor, trail, drag } = state;
    if (moving) {
      state.clock += dt;
      state.frame = (state.frame + 1) % 4096;
      state.intro += dt;
      state.surge *= Math.exp(-dt / 0.6);
      state.time += dt * s.speed * (1 + state.surge * 2.5);
      state.flow += dt * (0.7 + Math.abs(s.speed) * 0.3);
      state.waves = state.waves.filter(pulse => state.clock - pulse.start < WAVE_SECONDS);
    } else if (state.intro < INTRO_SECONDS) {
      state.intro = INTRO_SECONDS + 1;
    }
    // follows the scroll with a little weight, so wheel notches don't show
    const revealGoal = s.reveal ?? 1;
    state.reveal = reduce ? revealGoal : state.reveal + (revealGoal - state.reveal) * (1 - Math.exp(-dt / 0.14));
    if (Math.abs(revealGoal - state.reveal) < 0.001) state.reveal = revealGoal;
    const active = s.mouseInteraction && pointer.inside && !reduce;
    const glowGoal = active ? 1 : 0;
    if (dt > 0) {
      if (active) {
        const px = pointer.x / state.width;
        const py = 1 - pointer.y / state.height;
        const follow = 1 - Math.exp(-dt / 0.06);
        const stepX = (px - cursor.x) * follow;
        const stepY = (py - cursor.y) * follow;
        cursor.x += stepX;
        cursor.y += stepY;
        const aspect = state.width / state.height;
        const pace = Math.hypot(stepX * aspect, stepY) / dt;
        cursor.energy += (Math.min(1, pace * 0.8) - cursor.energy) * (1 - Math.exp(-dt / 0.25));
      } else {
        cursor.energy *= Math.exp(-dt / 0.4);
      }
      const lag = 1 - Math.exp(-dt / 0.22);
      trail.x += (cursor.x - trail.x) * lag;
      trail.y += (cursor.y - trail.y) * lag;
      const limit = 0.035 * Math.min(s.mouseStrength, 2) * cursor.glow;
      const aspect = state.width / state.height;
      const pullX = (cursor.x - trail.x) * 0.7;
      const pullY = (cursor.y - trail.y) * 0.7;
      const pull = Math.hypot(pullX * aspect, pullY);
      const scale = pull > limit ? limit / pull : 1;
      drag.x = pullX * scale;
      drag.y = pullY * scale;
      cursor.glow += (glowGoal - cursor.glow) * (1 - Math.exp(-dt / (active ? 0.3 : 0.55)));
    }
    render();
    const settling =
      state.reveal !== revealGoal ||
      Math.hypot(cursor.x - trail.x, cursor.y - trail.y) > 0.0005 ||
      cursor.energy > 0.002 ||
      Math.abs(glowGoal - cursor.glow) > 0.002;
    if (moving || settling) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const wake = () => {
    if (!raf && alive && visible && !document.hidden && !lost) raf = requestAnimationFrame(frame);
  };

  const locate = event => {
    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return { x, y, inside: x >= 0 && y >= 0 && x <= rect.width && y <= rect.height };
  };

  const onPointerMove = event => {
    const spot = locate(event);
    const { pointer, cursor, trail } = state;
    if (spot.inside && !pointer.placed && cursor.glow < 0.05) {
      cursor.x = spot.x / Math.max(state.width, 1);
      cursor.y = 1 - spot.y / Math.max(state.height, 1);
      trail.x = cursor.x;
      trail.y = cursor.y;
    }
    pointer.x = spot.x;
    pointer.y = spot.y;
    pointer.inside = spot.inside;
    pointer.placed = spot.inside;
    wake();
  };

  const onPointerDown = event => {
    const s = settingsRef.current;
    if (!s.mouseInteraction || !s.clickWave || event.button !== 0 || reduce || s.paused) return;
    if (
      event.target instanceof Element &&
      event.target.closest('a, button, input, textarea, select, label, [role="button"]')
    )
      return;
    const spot = locate(event);
    if (!spot.inside) return;
    state.surge = Math.min(1.5, state.surge + 1);
    state.waves.push({ start: state.clock, strength: Math.min(1.5, 0.5 + 0.5 * s.mouseStrength) });
    while (state.waves.length > MAX_WAVES) state.waves.shift();
    wake();
  };

  const onPointerLeave = () => {
    state.pointer.inside = false;
    state.pointer.placed = false;
    wake();
  };

  const onVisibility = () => {
    last = 0;
    wake();
  };

  const onLost = event => {
    event.preventDefault();
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const onRestored = () => { scene = createProgram(gl); vao = gl.createVertexArray(); lost = !scene; state.width = 0; resize(); wake(); };

  new ResizeObserver(resize).observe(container);
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { last = 0; wake(); } }, { threshold: [0, 0.25] }).observe(container);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown);
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  document.addEventListener("visibilitychange", onVisibility);
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  resize();
  return { set(next) { Object.assign(settings, next); if (!raf && visible) render(); wake(); } };
}
