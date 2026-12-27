// Lets Claude in Chrome build posters: everything below is on window.posters in the page.
// Each change is one step that Gabriel can undo with Ctrl Z.
import * as store from "./store.js?v=3";
import * as editor from "./editor.js?v=3";
import * as render from "./render.js?v=3";
import * as fonts from "./fonts.js?v=3";
import * as fx from "./fx.js?v=3";

const HELP = `posters: build and change posters from code. Units are mm, x and y are the middle of a layer, 0 0 is the top left. Every call returns plain data; most are async.

LOOK
  await posters.assets("ski")          pictures that fit the words: { path, title, category, width, height, tags }
  await posters.colors(path)           main colours of a picture, for parts
  posters.fonts()                      font names with weights
  posters.presets()                    ready backgrounds, colour maps, finishes, shapes
  posters.read()                       the open poster as data
  await posters.check()                problems: missing pictures, soft print, text past the edge
  posters.list()                       saved posters; posters.open(id) opens one
BUILD
  await posters.create({ name, w: 500, h: 700, bg, layers, finish })   new poster, opens it
  await posters.add(layer or [layers]) on top; returns the ids
  await posters.change(id, { ... })    changes only what you name; fx is merged, null removes an effect
  posters.remove(id), posters.order([ids from bottom to top]), posters.undo(), posters.redo()
  await posters.poster({ name, bg, finish })   the poster itself
  await posters.save()                 waits until it is stored

BACKGROUND  { kind: "solid", color: "#0c0c0d" } or { kind: "linear" | "radial", angle, curve: 0-1, x: .5, y: .5, stops: [{ at: 0-1, color }] } or a name from presets
LAYER       all: x, y, rot, opacity 0-1, blend, flipX, flipY, locked, name, fx
  picture   { type: "image", path, w }             h follows; { full: true } covers the poster with 3 mm to cut
  text      { type: "text", text, font, weight, size, color, align, tracking (em, -.04), leading (.9), caps, italic, stretch, outline }   its w and h follow
  shape     { type: "shape", shape, w, h, fill: background as above, stroke, radius }
EFFECTS     fx of a layer, or finish of the poster; sizes in mm
  recolour  paint: { color, flat }, map: stops or a name, mapAmount, hue, exposure, contrast, saturation, parts: [{ from, to }] (list every colour of the picture, change some)
            gradient: a background without solid, plus shade: true to keep the light and dark of a picture (layers only)
            paint tints by one colour, map colours by brightness: a map on one flat colour stays one flat colour
  halftone  tone: "dots" | "lines" | "contours", toneSize, toneAngle, toneInk: "dark" | "light", toneFill, toneAmount
  blur      blur, motion, motionAngle
  film      grain 0-1, grainSize, dust 0-1, scan 0-1, scanSize, waves, split, pixel
  light     glow 0-1, glowSize, glowColor, shadow 0-1, shadowSize, shadowDrop, shadowColor
  fade      fade 0-1, fadeAngle, fadeSoft 0-1

Take a screenshot after each round and judge the poster by eye. Gabriel's taste: one iconic subject, a lot of empty space, one bold colour idea, visible film or print texture, and text only where it has a purpose.`;

const clone = (value) => JSON.parse(JSON.stringify(value));
const id = () => Math.random().toString(36).slice(2, 12);
const poster = () => { const found = editor.current(); if (!found) throw new Error("Open a poster first: posters.open(id) or posters.create({ ... })"); return found; };
const find = (wanted) => { const layer = poster().layers.find((one) => one.id === wanted); if (!layer) throw new Error(`No layer ${wanted}. posters.read() lists them.`); return layer; };
const preset = (group, value, what) => {
  if (typeof value !== "string") return clone(value);
  if (!group[value]) throw new Error(`No ${what} called ${value}. There are: ${Object.keys(group).join(", ")}`);
  return clone(group[value]);
};
const color = (value) => { if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`Colours look like #ff6a13, not ${value}`); };
function checkFill(fill) {
  if (fill.kind === "solid") color(fill.color);
  else if (["linear", "radial"].includes(fill.kind) && fill.stops?.length > 1) fill.stops.forEach((stop) => { color(stop.color); if (!(stop.at >= 0 && stop.at <= 1)) throw new Error("A stop needs at between 0 and 1"); });
  else throw new Error('A fill is { kind: "solid", color } or { kind: "linear" | "radial", stops: [{ at, color }, ...] }');
  return fill.kind === "solid" ? fill : { angle: 0, curve: 0, x: .5, y: .5, ...fill };
}
function effects(before, changes = {}) {
  const next = { ...before, ...clone(changes) };
  if (typeof next.map === "string") next.map = preset(fx.MAPS, next.map, "colour map");
  for (const [name, value] of Object.entries(next)) if (value === null) delete next[name];
  next.map?.forEach((stop) => color(stop.color));
  if (next.gradient) next.gradient = checkFill(next.gradient);
  if (next.paint) color(next.paint.color);
  for (const name of ["glowColor", "shadowColor", "toneFill"]) if (next[name]) color(next[name]);
  next.parts?.forEach((part) => { color(part.from); color(part.to); });
  return next;
}

const BASE = { rot: 0, opacity: 1, blend: "normal" };
async function complete(given, sheet) {
  const { full, ...layer } = { id: id(), x: sheet.w / 2, y: sheet.h / 2, ...BASE, ...clone(given), fx: effects({}, given.fx) };
  if (layer.type === "image") {
    if (!store.files.has(`${layer.path}/preview.webp`)) throw new Error(`No picture at ${layer.path}. Find one with posters.assets()`);
    const info = await store.readJson(`${layer.path}/asset.json`), shape = info.width / info.height;
    if (full) { const scale = Math.max((sheet.w + 6) / info.width, (sheet.h + 6) / info.height); layer.w = info.width * scale; layer.h = info.height * scale; }
    else { layer.w ??= layer.h ? layer.h * shape : sheet.w * .6; layer.h = given.h && given.w ? given.h : layer.w / shape; }
    layer.name ??= info.title;
    if (!given.blend && ["screen", "multiply"].includes(info.blend)) layer.blend = info.blend;
  } else if (layer.type === "text") {
    const whole = { font: "Inter Tight", weight: 500, size: 40, color: "#f4f2ec", align: "left", tracking: -.02, leading: 1, caps: false, italic: false, stretch: 1, ...layer, text: String(layer.text ?? "") };
    if (!fonts.FONTS.some((font) => font.name === whole.font)) throw new Error(`No font called ${whole.font}. posters.fonts() lists them.`);
    whole.weight = fonts.weightOf(fonts.fontOf(whole.font), whole.weight);
    color(whole.color);
    await fonts.load(whole);
    render.measure(whole);
    return whole;
  } else if (layer.type === "shape") {
    if (!render.SHAPES.includes(layer.shape)) throw new Error(`Shapes are: ${render.SHAPES.join(", ")}`);
    return { w: 100, h: 100, stroke: 0, radius: 0, name: layer.shape, ...layer, fill: checkFill(layer.fill || { kind: "solid", color: "#f4f2ec" }) };
  } else throw new Error('A layer needs type "image", "text" or "shape"');
  return layer;
}

export function offer({ refresh }) {
  const until = async (test) => { for (let i = 0; i < 100 && !test(); i++) await new Promise((resolve) => setTimeout(resolve, 100)); if (!test()) throw new Error("That took too long. Is Gabriel logged in on this page?"); };
  const show = async (wanted) => { location.hash = `#/p/${wanted}`; await until(() => editor.current()?.id === wanted); };
  const api = {
    help: () => HELP,
    async assets(words = "") {
      await refresh();
      const all = words.toLowerCase().split(/\s+/).filter(Boolean);
      const items = await Promise.all([...store.library(), ...store.library("uploads")].map(async (item) => ({ item, info: await store.readJson(`${item.path}/asset.json`).catch(() => ({})) })));
      return items.filter(({ item, info }) => all.every((word) => `${item.title} ${item.category} ${info.title} ${(info.tags || []).join(" ")}`.toLowerCase().includes(word)))
        .map(({ item, info }) => ({ path: item.path, title: info.title || item.title, category: item.category || "uploads", width: info.width, height: info.height, tags: info.tags }));
    },
    async colors(path) { return fx.mainColors(await createImageBitmap(await store.read(`${path}/thumb.webp`))); },
    fonts: () => fonts.FONTS.map(({ name, kind, weights, italic }) => `${name} (${kind}; ${weights.join(", ")}${italic ? "; italic" : ""})`),
    presets: () => ({ backgrounds: Object.keys(fx.SKIES), maps: Object.keys(fx.MAPS), finishes: Object.keys(fx.FINISHES), shapes: render.SHAPES }),
    list: () => [...store.files.keys()].map((path) => path.match(/^designs\/([^/]+)\/design\.json$/)?.[1]).filter(Boolean),
    open: async (wanted) => { await show(wanted); return api.read(); },
    read: () => clone(poster()),
    async create({ name = "Untitled", w = 500, h = 700, bg = { kind: "solid", color: "#0c0c0d" }, layers = [], finish = {} } = {}) {
      const sheet = { w, h }, made = [];
      const ground = checkFill(preset(fx.SKIES, bg, "background"));
      for (const layer of layers) made.push(await complete(layer, sheet));
      const next = editor.blank({ v: 1, name, w, h, bg: ground, layers: made, finish: effects({}, preset(fx.FINISHES, finish, "finish")) });
      editor.keep(next);
      await show(next.id);
      return { id: next.id, layers: made.map((layer) => ({ id: layer.id, type: layer.type, x: layer.x, y: layer.y, w: layer.w, h: layer.h })) };
    },
    async add(given) {
      const made = [];
      for (const layer of [given].flat()) made.push(await complete(layer, poster()));
      poster().layers.push(...made);
      editor.changedOutside();
      return made.map((layer) => ({ id: layer.id, x: layer.x, y: layer.y, w: layer.w, h: layer.h }));
    },
    async change(wanted, changes) {
      const layer = find(wanted), { fx: more, ...rest } = clone(changes);
      const next = { ...clone(layer), ...rest };
      if (layer.type === "image" && rest.w && !rest.h) next.h = layer.h * rest.w / layer.w;
      if (rest.path && !rest.h) delete next.h;
      const done = await complete({ ...next, fx: effects(layer.fx, more) }, poster());
      Object.assign(find(wanted), done, { id: wanted });
      editor.changedOutside();
      return { id: wanted, x: done.x, y: done.y, w: done.w, h: done.h };
    },
    remove(wanted) { find(wanted); poster().layers = poster().layers.filter((layer) => layer.id !== wanted); editor.changedOutside(); return api.read().layers.map((layer) => layer.id); },
    order(ids) { const rest = poster().layers.filter((layer) => !ids.includes(layer.id)); poster().layers = [...rest, ...ids.map(find)]; editor.changedOutside(); return poster().layers.map((layer) => layer.id); },
    async poster({ name, bg, finish } = {}) {
      const open = poster();
      if (name) { open.name = String(name); document.title = open.name; document.querySelector(".bar .title").value = open.name; }
      if (bg) open.bg = checkFill(preset(fx.SKIES, bg, "background"));
      if (finish) open.finish = typeof finish === "string" ? preset(fx.FINISHES, finish, "finish") : effects(open.finish, finish);
      editor.changedOutside();
      return { name: open.name, bg: clone(open.bg), finish: clone(open.finish) };
    },
    undo() { editor.travel(-1); return api.read(); },
    redo() { editor.travel(1); return api.read(); },
    async check() {
      const open = poster(), found = [];
      for (const layer of open.layers) {
        const name = layer.type === "text" ? `"${layer.text.slice(0, 30)}"` : layer.name;
        if (layer.type === "image") {
          if (!store.files.has(`${layer.path}/preview.webp`)) { found.push(`${layer.id} ${name}: the picture is missing`); continue; }
          const info = await store.readJson(`${layer.path}/asset.json`), dpi = Math.round(info.width / (layer.w / 25.4));
          if (dpi < 120) found.push(`${layer.id} ${name}: only ${dpi} dpi, soft in print`);
        } else if (layer.type === "text") {
          const turn = layer.rot * Math.PI / 180, c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn)), w = (layer.w * c + layer.h * s) / 2, h = (layer.w * s + layer.h * c) / 2;
          if (layer.x - w < 0 || layer.x + w > open.w || layer.y - h < 0 || layer.y + h > open.h) found.push(`${layer.id} ${name}: runs over the edge (fine if you want it cropped)`);
        }
      }
      return found;
    },
    async save() { await editor.save(); return "Saved"; },
  };
  window.posters = Object.freeze(api);
}
