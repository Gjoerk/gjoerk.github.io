// Picture effects on the graphics card. All sizes are in millimetres of the finished poster, so the
// screen and the print file look alike. Big pictures are worked on in tiles, so that a print file
// needs no more graphics memory than the screen does.

const TILE = 2048;

const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D src; uniform vec2 origin; uniform vec2 tile; uniform vec2 full; uniform float ppm;
out vec4 color;
// pos: pixel position in the whole picture, from the top left
vec2 here() { return vec2(gl_FragCoord.x, tile.y - gl_FragCoord.y) + origin; }
vec4 at(vec2 pos) { pos = clamp(pos, vec2(.5), full - .5); return texture(src, (pos - origin) / tile); }
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(ivec2 c, uint seed) { return float(pcg(uint(c.x + 40000) + pcg(uint(c.y + 40000) + pcg(seed)))) / 4294967295.; }
float noise(vec2 v, uint seed) { ivec2 i = ivec2(floor(v)); vec2 f = fract(v); f = f*f*(3.-2.*f);
  return mix(mix(rnd(i, seed), rnd(i+ivec2(1,0), seed), f.x), mix(rnd(i+ivec2(0,1), seed), rnd(i+ivec2(1,1), seed), f.x), f.y); }
uniform int stops; uniform vec3 stopColor[12]; uniform float stopAt[12];
float gammaIn(float c) { return c <= .04045 ? c / 12.92 : pow((c + .055) / 1.055, 2.4); }
vec3 toLinear(vec3 c) { return vec3(gammaIn(c.r), gammaIn(c.g), gammaIn(c.b)); }
vec3 toScreen(vec3 c) { c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
// colours are mixed in OKLab, which keeps the steps between them clean
vec3 lab(vec3 c) { c = toLinear(c);
  vec3 l = pow(vec3(dot(c, vec3(.4122214708,.5363325363,.0514459929)), dot(c, vec3(.2119034982,.6806995451,.1073969566)), dot(c, vec3(.0883024619,.2817188376,.6299787005))), vec3(1./3.));
  return vec3(dot(l, vec3(.2104542553,.7936177850,-.0040720468)), dot(l, vec3(1.9779984951,-2.4285922050,.4505937099)), dot(l, vec3(.0259040371,.7827717662,-.8086757660))); }
vec3 unlab(vec3 c) { vec3 l = vec3(c.x + .3963377774*c.y + .2158037573*c.z, c.x - .1055613458*c.y - .0638541728*c.z, c.x - .0894841775*c.y - 1.2914855480*c.z); l = l*l*l;
  return toScreen(vec3(dot(l, vec3(4.0767416621,-3.3077115913,.2309699292)), dot(l, vec3(-1.2684380046,2.6097574011,-.3413193965)), dot(l, vec3(-.0041960863,-.7034186147,1.7076147010)))); }
vec3 ramp(float t) {
  if (t <= stopAt[0]) return stopColor[0];
  for (int i = 1; i < stops; i++) if (t <= stopAt[i]) {
    float f = (t - stopAt[i-1]) / max(stopAt[i] - stopAt[i-1], 1e-5);
    return clamp(unlab(mix(lab(stopColor[i-1]), lab(stopColor[i]), f)), 0., 1.);
  }
  return stopColor[stops-1];
}
`;

const PROGRAMS = {
  gradient: `uniform int kind; uniform float angle, curve; uniform vec2 middle; uniform vec4 box;
    void main() {
      vec2 pos = here(), size = box.zw, p = pos - box.xy - size * middle;
      vec2 dir = vec2(sin(angle), cos(angle));
      float length_ = abs(dir.x) * size.x + abs(dir.y) * size.y, t;
      if (kind == 2) t = length(p) / (length(size) * .5);
      else if (curve > .002) { float r = length_ / (curve * 1.6); t = .5 + (r - length(p - dir * r)) / length_; }
      else t = .5 + dot(p, dir) / length_;
      vec3 c = ramp(t) + (rnd(ivec2(pos), 7u) - .5) / 255. + (rnd(ivec2(pos), 8u) - .5) / 255.;
      color = vec4(clamp(c, 0., 1.), 1.);
    }`,
  blur: `uniform vec2 dir; uniform float sigma;
    void main() {
      vec2 pos = here(); vec4 sum = at(pos); float total = 1.; int n = int(ceil(sigma * 2.8));
      for (int i = 1; i <= n; i++) { float w = exp(-float(i*i) / (2. * sigma * sigma)); sum += (at(pos + dir * float(i)) + at(pos - dir * float(i))) * w; total += 2. * w; }
      color = sum / total + (rnd(ivec2(pos), 9u) - .5) / 255. * step(.002, sum.a);
      color.rgb = clamp(color.rgb, 0., color.a);
    }`,
  motion: `uniform vec2 dir;
    void main() {
      vec2 pos = here(); vec4 sum = vec4(0.); float total = 0., shift = rnd(ivec2(pos), 5u) - .5;
      for (int i = -32; i <= 32; i++) { float t = (float(i) + shift) / 32., w = 1. - abs(t) * .6; sum += at(pos + dir * t) * w; total += w; }
      color = sum / total;
    }`,
  main: `uniform float exposure, contrast, saturation, mapAmount, pixel, split, scan, scanSize, grain, grainSize, fade, fadeAngle, fadeSoft, waves, dust, hue; uniform int parts; uniform vec3 partFrom[6], partTo[6];
    uniform int mapOn, tone, toneInk, toneFill; uniform float toneSize, toneAngle, toneAmount; uniform vec3 toneColor; uniform vec4 box;
    vec4 pick(vec2 pos) {
      if (waves > 0.) { float y = pos.y / ppm; pos.x += waves * ppm * (noise(vec2(3.5, y / 1.1), 21u) - .5 + 1.6 * (noise(vec2(9.5, y / 14.), 22u) - .5)); }
      if (pixel > 0.) { float s = pixel * ppm; pos = (floor((pos - box.xy) / s) + .5) * s + box.xy;
        vec4 c = vec4(0.); for (int i = 0; i < 9; i++) c += at(pos + (vec2(i % 3, i / 3) - 1.) * s * .33); return c / 9.; }
      return at(pos);
    }
    // moves each main colour of a picture to its new colour and keeps light and shade
    // compares by the colour itself, so that the lit and the dark side of one part count as one
    vec3 kind_(vec3 v) { vec2 s = v.yz / (v.x + .03) * .55; return vec3(v.x * mix(.5, .06, smoothstep(.04, .14, length(s))), s); }
    float body(float l, float own) { return l < own ? l / max(own, .05) : 1. - .75 * smoothstep(own, 1.03, l); }
    vec3 repaint(vec3 c) {
      vec3 v = lab(c), k = kind_(v), sum = vec3(0.); float total = 0., best = 1e9;
      for (int i = 0; i < parts; i++) { vec3 d = k - kind_(partFrom[i]); best = min(best, dot(d, d)); }
      for (int i = 0; i < parts; i++) {
        vec3 d = k - kind_(partFrom[i]), a = partFrom[i], b = partTo[i]; float w = exp(-(dot(d, d) - best) / .0022);
        float l = b.x < a.x ? v.x * b.x / max(a.x, .05) : 1. - (1. - v.x) * (1. - b.x) / max(1. - a.x, .05);
        if (b.x > a.x && v.x < a.x) l = mix(v.x * b.x / max(a.x, .05), l, .25);
        // a coloured part hands its own share of colour to the new one, so that highlights stay as pale as they were
        float strong = length(a.yz); vec2 way = a.yz / max(strong, 1e-4); float share = dot(v.yz, way);
        vec2 grey = v.yz - a.yz * body(v.x, a.x) + b.yz * body(l, b.x), full_ = (v.yz - way * share) * .5 + b.yz * clamp(share / max(strong, .02), 0., 1.5);
        sum += w * vec3(l, mix(grey, full_, smoothstep(.02, .06, strong))); total += w;
      }
      return clamp(unlab(sum / total), 0., 1.);
    }
    void main() {
      vec2 pos = here(), mm = (pos - box.xy) / ppm;
      vec4 c = pick(pos);
      if (split > 0.) { vec2 o = vec2(split * ppm, 0.); vec4 a = pick(pos - o), b = pick(pos + o); c = vec4(a.r, c.g, b.b, max(c.a, max(a.a, b.a))); }
      float alpha = c.a; vec3 rgb = alpha > .0001 ? min(c.rgb / alpha, 1.) : vec3(0.);
      if (parts > 0 && alpha > .001) rgb = repaint(rgb);
      if (hue != 0.) { vec3 v = lab(rgb); v.yz = mat2(cos(hue), sin(hue), -sin(hue), cos(hue)) * v.yz; rgb = clamp(unlab(v), 0., 1.); }
      rgb *= exp2(exposure);
      rgb = (rgb - .5) * (contrast < 0. ? 1. + contrast : 1. + contrast * 3.) + .5;
      float l = dot(rgb, vec3(.2126, .7152, .0722));
      rgb = clamp(mix(vec3(l), rgb, 1. + saturation), 0., 1.);
      if (mapOn > 0) { l = clamp(dot(rgb, vec3(.2126, .7152, .0722)), 0., 1.); rgb = mix(rgb, ramp(l), mapAmount); }
      if (tone > 0) {
        l = dot(rgb, vec3(.2126, .7152, .0722)); float ink = toneInk == 1 ? l : 1. - l;
        float s = sin(toneAngle), k = cos(toneAngle); vec2 v = mat2(k, -s, s, k) * mm / toneSize; float field;
        if (tone == 1) field = .5 + .25 * (cos(6.28318 * v.x) + cos(6.28318 * v.y));
        else if (tone == 2) field = .5 + .5 * cos(6.28318 * v.y);
        else { float blurL = 0.; for (int i = 0; i < 9; i++) { vec4 q = pick(pos + (vec2(i % 3, i / 3) - 1.) * toneSize * ppm * .5); blurL += q.a > .001 ? dot(q.rgb / q.a, vec3(.2126,.7152,.0722)) : 0.; }
          field = .5 + .5 * cos(6.28318 * (v.y + blurL / 9. * 5.)); }
        float w = clamp(1.6 / (toneSize * ppm), .02, .6);
        float mask = smoothstep(1. - ink - w, 1. - ink + w, field * (1. - 2. * w) + w) ;
        if (toneFill == 1) rgb = mix(rgb, mix(toneColor, rgb, mask), toneAmount); else alpha *= mix(1., mask, toneAmount);
      }
      if (scan > 0.) { float line = .5 + .5 * cos(6.28318 * mm.y / scanSize); line = mix(.5, line, clamp(scanSize * ppm / 2. - .5, 0., 1.)); rgb *= 1. - scan * line * .85; }
      if (grain > 0.) {
        float cell = max(grainSize * ppm, .001), soft = min(1., cell); vec2 g = pos / max(cell, 1.);
        float n = noise(g, 1u) + noise(g * 1.9 + 7.3, 2u) - 1.; float m = noise(g + 31.7, 3u) + noise(g * 1.9 + 3.1, 4u) - 1.;
        l = dot(rgb, vec3(.2126, .7152, .0722)); float body = mix(.55, 1., 4. * l * (1. - l));
        rgb = clamp(rgb + (n + vec3(m, 0., -m) * .18) * grain * .85 * soft * body, 0., 1.);
      }
      if (dust > 0.) {
        vec2 cellMm = vec2(9.), id = floor(mm / cellMm); float spot = 0., edge = max(1. / ppm, .03);
        for (int i = 0; i < 9; i++) { ivec2 c2 = ivec2(id) + ivec2(i % 3, i / 3) - 1; if (rnd(c2, 41u) > dust * .55) continue;
          vec2 at2 = (vec2(c2) + vec2(rnd(c2, 42u), rnd(c2, 43u))) * cellMm; float r = .08 + .5 * pow(rnd(c2, 44u), 6.); vec2 d = mm - at2; float turn = rnd(c2, 45u) * 6.28;
          d = vec2(d.x * cos(turn) + d.y * sin(turn), (d.y * cos(turn) - d.x * sin(turn)) * (1. + 2.5 * rnd(c2, 46u)));
          d.y += rnd(c2, 47u) > .8 ? d.x * d.x * .25 : 0.; r *= rnd(c2, 47u) > .8 ? 4. : 1.; float thin = rnd(c2, 47u) > .8 ? max(abs(d.x) / r, abs(d.y) / .07) * r : length(d);
          spot = max(spot, 1. - smoothstep(r - edge, r + edge, thin)); }
        for (int i = 0; i < 6; i++) { ivec2 c3 = ivec2(i, 77); if (rnd(c3, 51u) > dust) continue; float x0 = rnd(c3, 52u) * box.z / ppm + (noise(vec2(mm.y / 60., float(i)), 53u) - .5) * 5.;
          float on = smoothstep(.45, .6, noise(vec2(mm.y / 45., float(i) + 9.), 54u)); spot = max(spot, on * .6 * (1. - smoothstep(.05, .05 + edge, abs(mm.x - x0)))); }
        rgb = mix(rgb, vec3(1., .98, .94), spot * .85);
      }
      if (fade > 0.) { vec2 size = box.zw, dir = vec2(sin(fadeAngle), -cos(fadeAngle)); float len = abs(dir.x) * size.x + abs(dir.y) * size.y;
        float t = .5 + dot(pos - box.xy - size * .5, dir) / len; float edge = 1. - fade; alpha *= 1. - smoothstep(edge - .001, edge + max(fadeSoft, .002), t); }
      color = vec4(rgb * alpha, alpha);
    }`,
};

let gl, surface, texture;
const programs = {};

function setUp() {
  if (gl && !gl.isContextLost()) return;
  surface = document.createElement("canvas");
  gl = surface.getContext("webgl2", { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) throw new Error("This browser cannot run the picture effects (WebGL 2 is off).");
  for (const name in programs) delete programs[name];
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const [name, value] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
}

function program(name) {
  if (programs[name]) return programs[name];
  const made = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, HEAD + PROGRAMS[name]]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, "p");
  gl.linkProgram(made);
  const types = {};
  for (let i = 0; i < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i++) {
    const { name: uniform, type } = gl.getActiveUniform(made, i);
    types[uniform.replace("[0]", "")] = [gl.getUniformLocation(made, uniform), type];
  }
  return (programs[name] = { made, types });
}

export function canvas(width, height) {
  const made = document.createElement("canvas");
  made.width = Math.max(1, Math.round(width));
  made.height = Math.max(1, Math.round(height));
  return made;
}

// Runs one program over a picture. reach: how many pixels around itself a pixel looks at.
function run(name, source, width, height, uniforms, reach = 0) {
  setUp();
  const { made, types } = program(name);
  gl.useProgram(made);
  const out = canvas(width, height);
  const pen = out.getContext("2d");
  reach = Math.min(Math.ceil(reach) + 2, 900);
  const small = out.width + 2 * reach <= TILE * 2 && out.height + 2 * reach <= TILE * 2;
  const step = small ? Math.max(out.width, out.height) : TILE;
  const cut = source && canvas(1, 1);
  for (let y = 0; y < out.height; y += step) for (let x = 0; x < out.width; x += step) {
    const w = Math.min(step, out.width - x), h = Math.min(step, out.height - y);
    const tw = w + 2 * reach, th = h + 2 * reach;
    if (surface.width !== tw || surface.height !== th) { surface.width = tw; surface.height = th; }
    if (source) {
      cut.width = tw; cut.height = th;
      cut.getContext("2d").drawImage(source, reach - x, reach - y);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cut);
    }
    gl.viewport(0, 0, tw, th);
    const all = { origin: [x - reach, y - reach], tile: [tw, th], full: [out.width, out.height], ...uniforms };
    for (const [key, value] of Object.entries(all)) {
      const [place, type] = types[key] || [];
      if (!place) continue;
      if (type === gl.INT) gl.uniform1i(place, value);
      else if (type === gl.FLOAT) Array.isArray(value) ? gl.uniform1fv(place, value) : gl.uniform1f(place, value);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(place, value);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(place, value);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(place, value);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    pen.drawImage(surface, reach, reach, w, h, x, y, w, h);
  }
  return out;
}

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hex = (color) => `#${color.map((part) => Math.round(Math.min(1, Math.max(0, part)) * 255).toString(16).padStart(2, "0")).join("")}`;
const mix = (a, b, part) => hex(rgb(a).map((value, i) => value + (rgb(b)[i] - value) * part));

// one colour for a whole picture: flat like ink, or with its light and shade kept
const paintStops = ({ color, flat }) => (flat ? [{ at: 0, color }, { at: 1, color }] : [{ at: 0, color: mix(color, "#000000", .94) }, { at: .55, color }, { at: 1, color: mix(color, "#ffffff", .88) }]);

function lab([r, g, b]) {
  [r, g, b] = [r, g, b].map((c) => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4));
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function partUniforms(parts) {
  const list = parts?.some((part) => part.from !== part.to) ? parts.slice(0, 6) : [];
  const fill = (name) => Array.from({ length: 6 }, (_, i) => lab(rgb(list[i]?.[name] || "#000000"))).flat();
  return { parts: list.length, partFrom: fill("from"), partTo: fill("to") };
}

// same measure as kind_ in the program above
function kind([l, a, b]) {
  const x = a / (l + .03) * .55, y = b / (l + .03) * .55, t = Math.min(1, Math.max(0, (Math.hypot(x, y) - .04) / .1)), s = t * t * (3 - 2 * t);
  return [l * (.5 + (.06 - .5) * s), x, y];
}

// The main colours of a picture, most common first.
export function mainColors(picture) {
  const sheet = canvas(72, 72), pen = sheet.getContext("2d", { willReadFrequently: true });
  pen.drawImage(picture, 0, 0, 72, 72);
  const { data } = pen.getImageData(0, 0, 72, 72), points = [];
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200) { const color = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255], [l, a, b] = lab(color); points.push({ color, at: [l * .45, a, b] }); }
  if (!points.length) return [];
  const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const average = (list, name) => [0, 1, 2].map((i) => list.reduce((sum, one) => sum + one[name][i], 0) / list.length);
  let centres = [average(points, "at")];
  while (centres.length < 6) {  // start from the colours that differ most
    const next = points.reduce((best, one) => { const d = Math.min(...centres.map((centre) => far(one.at, centre))); return d > best.d ? { d, at: one.at } : best; }, { d: .012 });
    if (!next.at) break;
    centres.push(next.at);
  }
  let groups = [];
  for (let round = 0; round < 8; round++) {
    groups = centres.map(() => []);
    for (const one of points) groups[centres.reduce((best, centre, i) => (far(one.at, centre) < far(one.at, centres[best]) ? i : best), 0)].push(one);
    groups = groups.filter((group) => group.length);
    centres = groups.map((group) => average(group, "at"));
  }
  return groups.filter((group) => group.length > points.length * .012).sort((a, b) => b.length - a.length).map((group) => hex(average(group, "color")));
}

const radians = (degrees) => degrees * Math.PI / 180;

function stopUniforms(stops) {
  const sorted = [...stops].sort((a, b) => a.at - b.at).slice(0, 12);
  const list = Array.from({ length: 12 }, (_, i) => sorted[Math.min(i, sorted.length - 1)]);
  return { stops: sorted.length, stopColor: list.flatMap((stop) => rgb(stop.color)), stopAt: list.map((stop) => stop.at) };
}

// fill: { kind: "linear" | "radial", angle, curve, x, y, stops }, box: where the shape lies in the picture, in pixels
export const gradient = (fill, width, height, box = [0, 0, width, height]) => run("gradient", null, width, height, {
  kind: fill.kind === "radial" ? 2 : 1, angle: radians(fill.angle || 0), curve: fill.curve || 0,
  middle: [fill.x ?? .5, fill.y ?? .5], box, ...stopUniforms(fill.stops),
});

function blur(source, sigma) {
  if (sigma < .3) return source;
  const shrink = Math.max(1, sigma / 7);
  let small = source;
  if (shrink > 1) {
    small = canvas(source.width / shrink, source.height / shrink);
    const pen = small.getContext("2d");
    pen.imageSmoothingQuality = "high";
    pen.drawImage(source, 0, 0, small.width, small.height);
  }
  const s = sigma / shrink;
  for (const dir of [[1, 0], [0, 1]]) small = run("blur", small, small.width, small.height, { dir, sigma: s }, s * 2.8);
  if (shrink === 1) return small;
  const out = canvas(source.width, source.height);
  const pen = out.getContext("2d");
  pen.imageSmoothingQuality = "high";
  pen.drawImage(small, 0, 0, out.width, out.height);
  return out;
}

const MAIN = ["exposure", "contrast", "saturation", "map", "pixel", "split", "scan", "grain", "fade", "waves", "tone", "dust", "hue", "paint", "parts"];

// How far effects reach outside the picture, in millimetres.
export const reachOf = (fx = {}) => (fx.blur || 0) * 2.8 + (fx.motion || 0) + (fx.split || 0) + (fx.waves || 0) * 1.4 + (fx.pixel || 0)
  + (fx.glow ? (fx.glowSize ?? 8) * 2.8 : 0) + (fx.shadow ? (fx.shadowSize ?? 6) * 2.8 + (fx.shadowDrop ?? 4) : 0);

export function apply(source, fx = {}, ppm, box = [0, 0, source.width, source.height]) {
  let result = source;
  const { width, height } = source;
  if (fx.gradient) {  // colours across the layer; shade keeps the light and dark of the picture under them
    const colors = gradient(fx.gradient, width, height, box), out = canvas(width, height), pen = out.getContext("2d");
    pen.drawImage(source, 0, 0);
    if (fx.gradient.shade) pen.globalCompositeOperation = "color"; else pen.globalCompositeOperation = "source-in";
    pen.drawImage(colors, 0, 0);
    pen.globalCompositeOperation = "destination-in";
    pen.drawImage(source, 0, 0);
    result = out;
  }
  if (fx.motion > 0) {
    const reach = fx.motion * ppm;
    result = run("motion", result, width, height, { dir: [Math.cos(radians(fx.motionAngle || 0)) * reach, Math.sin(radians(fx.motionAngle || 0)) * reach] }, reach);
  }
  if (fx.blur > 0) result = blur(result, fx.blur * ppm);
  if (MAIN.some((name) => fx[name])) {
    const toneSize = fx.toneSize ?? 2, map = fx.paint ? paintStops(fx.paint) : fx.map;
    result = run("main", result, width, height, {
      ppm, box,
      exposure: fx.exposure || 0, contrast: fx.contrast || 0, saturation: fx.saturation || 0,
      hue: radians(fx.hue || 0), ...partUniforms(fx.parts),
      mapOn: map ? 1 : 0, mapAmount: fx.mapAmount ?? 1, ...stopUniforms(map || [{ at: 0, color: "#000000" }]),
      pixel: fx.pixel || 0, split: fx.split || 0, waves: fx.waves || 0, dust: fx.dust || 0,
      tone: ["", "dots", "lines", "contours"].indexOf(fx.tone || ""), toneInk: fx.toneInk === "light" ? 1 : 0, toneSize,
      toneAngle: radians(fx.toneAngle ?? 45), toneAmount: fx.toneAmount ?? 1, toneFill: fx.toneFill ? 1 : 0, toneColor: rgb(fx.toneFill || "#000000"),
      scan: fx.scan || 0, scanSize: fx.scanSize ?? 1.2,
      grain: fx.grain || 0, grainSize: fx.grainSize ?? .35,
      fade: fx.fade || 0, fadeAngle: radians(fx.fadeAngle ?? 180), fadeSoft: fx.fadeSoft ?? .5,
    }, ((fx.pixel || 0) + (fx.split || 0) + (fx.waves || 0) * 1.4 + (fx.tone === "contours" ? toneSize : 0)) * ppm);
  }
  for (const [on, size, color, drop] of [[fx.glow, fx.glowSize ?? 8, fx.glowColor, 0], [fx.shadow, fx.shadowSize ?? 6, fx.shadowColor || "#000000", fx.shadowDrop ?? 4]]) {
    if (!on) continue;
    let halo = result;
    if (color) {
      halo = canvas(width, height);
      const pen = halo.getContext("2d");
      pen.drawImage(result, 0, 0);
      pen.globalCompositeOperation = "source-in";
      pen.fillStyle = color;
      pen.fillRect(0, 0, width, height);
    }
    halo = blur(halo, size * ppm);
    const out = canvas(width, height);
    const pen = out.getContext("2d");
    for (let left = on * 2; left > .001; left--) { pen.globalAlpha = Math.min(1, left); pen.drawImage(halo, 0, drop * ppm); }
    pen.globalAlpha = 1;
    pen.drawImage(result, 0, 0);
    result = out;
  }
  return result;
}

/* ---------- presets ---------- */

const stops = (...list) => list.map(([at, color]) => ({ at, color }));

export const MAPS = {
  Black: stops([0, "#050505"], [1, "#050505"]),
  White: stops([0, "#f4f2ec"], [1, "#f4f2ec"]),
  Mono: stops([0, "#050505"], [1, "#f7f6f2"]),
  Negative: stops([0, "#f7f6f2"], [1, "#050505"]),
  Chrome: stops([0, "#040506"], [.18, "#2a2f36"], [.3, "#e9eef3"], [.4, "#14171b"], [.58, "#8b95a1"], [.7, "#ffffff"], [.8, "#3a414a"], [1, "#fbfdff"]),
  Spectrum: stops([0, "#07050f"], [.2, "#2a2bff"], [.38, "#00d5ff"], [.52, "#f4fff4"], [.66, "#ffd21f"], [.8, "#ff3b1f"], [1, "#fff3f8"]),
  Thermal: stops([0, "#0a0014"], [.22, "#4b0b8a"], [.45, "#d81e5b"], [.68, "#ff7a00"], [.86, "#ffd84a"], [1, "#fffbe6"]),
  Ember: stops([0, "#0b0301"], [.4, "#a01705"], [.72, "#ff6a13"], [1, "#ffe9c9"]),
  Signal: stops([0, "#0a0a0a"], [.5, "#e0201b"], [1, "#fff1ea"]),
  Orange: stops([0, "#ff7a1a"], [.55, "#ffb06a"], [1, "#fff4df"]),
  Deep: stops([0, "#01060f"], [.45, "#0c3f8f"], [.8, "#6db7ff"], [1, "#f3fbff"]),
  Night: stops([0, "#020604"], [.45, "#1f5a3c"], [.8, "#9fdcb1"], [1, "#f2fff4"]),
};

export const SKIES = {
  Orbit: { kind: "linear", angle: 25, curve: .55, x: .5, y: .5, stops: stops([0, "#050507"], [.28, "#0a1a3c"], [.42, "#2f7fd6"], [.52, "#eef6ff"], [.58, "#ffb35c"], [.63, "#d8410f"], [.7, "#140806"], [1, "#050505"]) },
  Dawn: { kind: "linear", angle: 0, curve: .12, x: .5, y: .5, stops: stops([0, "#07070f"], [.3, "#1a2263"], [.47, "#5f8fe0"], [.55, "#fff0d8"], [.6, "#ff8a2a"], [.65, "#8a1a08"], [.72, "#0d0809"], [1, "#070708"]) },
  Ember: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#0b0303"], [.45, "#8c1305"], [.75, "#ff5a10"], [1, "#ffc56b"]) },
  Thermal: { kind: "radial", angle: 0, curve: 0, x: .5, y: .45, stops: stops([0, "#fff3b0"], [.2, "#ffb400"], [.42, "#ff3d1a"], [.68, "#8a0f6a"], [1, "#0b0420"]) },
  Water: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#02060d"], [.4, "#0b3a86"], [.7, "#0a2457"], [1, "#020916"]) },
  Glacier: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#1d5fa8"], [.6, "#8ec4ea"], [1, "#eef7fb"]) },
  Aurora: { kind: "linear", angle: 60, curve: .4, x: .5, y: .5, stops: stops([0, "#030504"], [.35, "#04120c"], [.5, "#58e07c"], [.56, "#d8ffd9"], [.62, "#3b7a4a"], [.8, "#0a120d"], [1, "#030403"]) },
  Alpenglow: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#1c2350"], [.35, "#7a5a9e"], [.62, "#f08a8c"], [.82, "#ffc59a"], [1, "#ffe9cf"]) },
  "Blue hour": { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#050a1c"], [.45, "#12307a"], [.8, "#5c86cf"], [1, "#c9d8ef"]) },
  Bluebird: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#0b3f94"], [.55, "#2f86dc"], [1, "#bfe2f7"]) },
  Sundown: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#160a26"], [.35, "#6b1648"], [.62, "#e2402c"], [.82, "#ff9d2e"], [1, "#ffe08a"]) },
  "Low sun": { kind: "radial", angle: 0, curve: 0, x: .5, y: .72, stops: stops([0, "#fffbe8"], [.12, "#ffe08a"], [.34, "#ff8a3c"], [.62, "#a8324a"], [1, "#1a0f2e"]) },
  Whiteout: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#dfe6ec"], [.5, "#f7f9fa"], [1, "#e9edf0"]) },
  Haze: { kind: "linear", angle: 0, curve: 0, x: .5, y: .5, stops: stops([0, "#cfd3d8"], [1, "#f4f3ef"]) },
};

export const FINISHES = {
  None: {},
  "Fine grain": { grain: .16, grainSize: .25 },
  "35 mm film": { grain: .3, grainSize: .4, contrast: .06, saturation: -.08 },
  "Pushed film": { grain: .65, grainSize: .55, contrast: .16, saturation: -.15 },
  "Old film": { grain: .45, grainSize: .5, dust: .5, saturation: -.25, contrast: .04 },
  Halftone: { tone: "dots", toneSize: 1.6, toneAngle: 45, toneInk: "dark", toneFill: "#f4f2ec", toneAmount: .85, grain: .15 },
  Broadcast: { scan: .45, scanSize: 1.4, split: .8, waves: 1.2, grain: .2 },
  Soft: { blur: .5, grain: .35, grainSize: .4 },
};
