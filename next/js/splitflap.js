// Split-flap text, ported from React Bits "SplitFlapText" (reactbits.dev,
// MIT + Commons Clause, © David Haz) to plain DOM. Same tiles, flap timing and
// CSS; one phrase that clacks in from blank tiles.

const toCss = (v) => (typeof v === "number" ? `${v}px` : v);
const round = (v) => Number(v.toFixed(3));
const sample = (set) => set.charAt(Math.floor(Math.random() * set.length)) || " ";
const glyph = (c) => (c === " " ? " " : c);

export function splitFlap(root, {
  text,
  charset = "abcdefghijklmnopqrstuvwxyz.",
  flipDuration = 0.12,
  stagger = 0.06,
  flipsPerChar = 8,
  tileColor = "#26272b",
  textColor = "#f2f2f0",
  tileRadius = 8,
  gap = 6,
  fontSize = 52,
  depth = 0.5,
  order = "left",
} = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const level = Math.min(1, Math.max(0, depth));
  const flat = Math.min(1, level * 2), deep = Math.max(0, level - 0.5) * 2;
  root.classList.add("split-flap-text");
  Object.entries({
    "--split-flap-tile-color": tileColor,
    "--split-flap-text-color": textColor,
    "--split-flap-radius": toCss(tileRadius),
    "--split-flap-gap": toCss(gap),
    "--split-flap-font-size": toCss(fontSize),
    "--split-flap-flip-duration": `${flipDuration}s`,
    "--split-flap-front-from": round(1 + 0.08 * flat),
    "--split-flap-front-to": round(1 - 0.48 * flat - 0.3 * deep),
    "--split-flap-back-from": round(1 - 0.42 * flat - 0.3 * deep),
    "--split-flap-hinge": `calc(1px + ${round(deep * 0.05)}em)`,
    "--split-flap-hinge-shade": round(0.25 + 0.39 * flat + 0.21 * deep),
    "--split-flap-drop": round(0.28 * flat + 0.2 * deep),
    "--split-flap-lift": round(0.4 + 0.6 * flat + 0.7 * deep),
    "--split-flap-edge": `${round(deep * 0.035)}em`,
  }).forEach(([k, v]) => root.style.setProperty(k, v));

  const sr = document.createElement("span");
  sr.className = "split-flap-text__sr"; sr.textContent = text;
  root.replaceChildren(sr);

  const tiles = [...text].map(() => {
    const el = document.createElement("span");
    el.className = "split-flap-text__tile"; el.setAttribute("aria-hidden", "true");
    root.append(el);
    return el;
  });
  const paint = (el, current, next, flipping) => {
    el.classList.toggle("is-flipping", flipping);
    el.innerHTML =
      `<span class="split-flap-text__half split-flap-text__half--top"><span class="split-flap-text__char">${glyph(flipping ? next : current)}</span></span>` +
      `<span class="split-flap-text__half split-flap-text__half--bottom"><span class="split-flap-text__char">${glyph(current)}</span></span>` +
      (flipping
        ? `<span class="split-flap-text__flap split-flap-text__flap--front"><span class="split-flap-text__char">${glyph(current)}</span></span>` +
          `<span class="split-flap-text__flap split-flap-text__flap--back"><span class="split-flap-text__char">${glyph(next)}</span></span>`
        : "");
  };
  tiles.forEach((el) => paint(el, " ", " ", false));

  // resolves when every tile has landed on its letter
  return new Promise((done) => {
    if (still) { [...text].forEach((c, i) => paint(tiles[i], c, c, false)); return done(); }
    const flipMs = flipDuration * 1000, staggerMs = stagger * 1000, n = text.length;
    const plans = [...text].map((target, i) => ({
      i, target, step: -1, finished: false,
      seq: [...Array.from({ length: flipsPerChar }, () => sample(charset)), target],
      start: (order === "center" ? Math.floor(Math.abs(i - (n - 1) / 2)) : order === "right" ? n - 1 - i : i) * staggerMs,
    })).filter((p) => p.target !== " " || true);
    const t0 = performance.now();
    const tick = (now) => {
      const elapsed = now - t0;
      let running = false;
      for (const p of plans) {
        const local = elapsed - p.start;
        if (local < 0) { running = true; continue; }
        const step = Math.floor(local / flipMs);
        if (step < p.seq.length) {
          running = true;
          if (step !== p.step) { p.step = step; paint(tiles[p.i], step === 0 ? " " : p.seq[step - 1], p.seq[step], true); }
        } else if (!p.finished) {
          p.finished = true; paint(tiles[p.i], p.target, p.target, false);
        }
      }
      if (running) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  });
}
