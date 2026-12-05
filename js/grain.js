// The hero's film grain as a plain layer for the other backgrounds. Same noise as Grainient's
// composite pass (hash + clump, grain size 1.2 per device pixel, a new frame 24 times a second),
// pre-rendered into a few tiles. Light grains lift the colour; dark grains take it down.

const hash = (x, y) => {
  let qx = (x * 0.1031) % 1, qy = (y * 0.1031) % 1, qz = (x * 0.1031) % 1;
  const d = qx * (qy + 33.33) + qy * (qz + 33.33) + qz * (qx + 33.33);
  qx += d; qy += d; qz += d;
  const v = ((qx + qy) * qz) % 1;
  return v < 0 ? v + 1 : v;
};
// the lattice wraps every `p` cells, so the tiles join without a seam
const clump = (x, y, p) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const w = (v) => ((v % p) + p) % p;
  const a = hash(w(ix), w(iy)), b = hash(w(ix + 1), w(iy)), c = hash(w(ix), w(iy + 1)), d = hash(w(ix + 1), w(iy + 1));
  return (a + (b - a) * ux) * (1 - uy) + (c + (d - c) * ux) * uy;
};

export function filmGrain({ amount = 0.07, size = 1.2, frames = 1, tile = 256, still = false } = {}) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const cells = Math.round(tile / Math.max(size * ratio, 1)), gs = tile / cells, coarseMix = Math.min(Math.max(gs - 1, 0), 1) * 0.8;
  // Grainient scales the grain by 0.45 + 2.2·luma·(1 − luma). Two sets of tiles: one for dark backgrounds
  // (about 11% grey: +d ≈ white at alpha d/0.89, −d ≈ black at alpha d/0.11), one for mid-tone ones like chrome.
  const tones = { dark: { k: 0.66, up: 1.12, down: 9 }, mid: { k: 1, up: 2, down: 2 } };
  const tileSize = `${tile / ratio}px`;
  // built after the intro has played, so it never stutters the logo animation
  const build = () => {
    const sets = {};
    for (const [tone, t] of Object.entries(tones)) {
      const urls = (sets[tone] = []);
      for (let f = 0; f < (still ? 1 : frames); f++) {
        const c = document.createElement("canvas"); c.width = c.height = tile;
        const g = c.getContext("2d"), img = g.createImageData(tile, tile), px = img.data;
        for (let y = 0; y < tile; y++) for (let x = 0; x < tile; x++) {
          const sx = x + 0.5 + f * 17, sy = y + 0.5 + f * 59;
          const fine = hash(sx, sy) + hash(sx + 7.13, sy + 7.13) - 1;
          const coarse = (clump((x + 0.5) / gs + f * 7, (y + 0.5) / gs + f * 3, cells) - 0.5) * 2;
          const d = (fine + (coarse - fine) * coarseMix) * amount * t.k;
          const i = (y * tile + x) * 4;
          px[i] = px[i + 1] = px[i + 2] = d > 0 ? 255 : 0;
          px[i + 3] = Math.round(Math.min(1, d > 0 ? d * t.up : -d * t.down) * 255);
        }
        g.putImageData(img, 0, 0);
        urls.push(`url(${c.toDataURL()})`);
      }
    }
    frames_ = sets;
    show();
  };
  // only the grain layers change each frame, nothing else on the page is restyled
  const layers = [];
  let frames_ = null, n = 0;
  const show = () => { if (frames_) for (const l of layers) l.style.backgroundImage = frames_[l.dataset.tone][n]; };
  setTimeout(build, 2600);
  return (container, tone = "dark") => {
    const layer = document.createElement("div");
    // one tile, and the layer jumps to a new spot 24 times a second (a CSS animation of its position, which the
    // GPU moves without repainting anything) instead of swapping images, which repainted whole screens
    layer.className = "film-grain" + (still ? "" : " film-grain--live"); layer.dataset.tone = tone;
    layer.style.backgroundSize = `${tileSize} ${tileSize}`; layer.style.setProperty("--tile", tileSize); layer.setAttribute("aria-hidden", "true");
    container.append(layer);
    layers.push(layer); show();
    return layer;
  };
}
