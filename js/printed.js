// The MakerWorld screen: a polished chrome knot printed from the bed up, layer by layer. A rising cut
// shows where the printer is, its open section glowing, a spark of light running round it like the nozzle.
// It turns slowly, a little faster under the pointer; the model is the link.
//
// printed(container, { href, label }) → { set({ speed }) }   (speed 0 holds it still)

import * as THREE from "./vendor/three.module.js";

export function printed(container, { href, label = "3D prints on MakerWorld" } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = matchMedia("(pointer: coarse)").matches;

  const cv = document.createElement("canvas");
  cv.className = "printed__canvas"; cv.setAttribute("aria-hidden", "true");
  const link = Object.assign(document.createElement("a"), { className: "printed", href, target: "_blank", rel: "noopener" });
  link.setAttribute("aria-label", label); link.draggable = false;
  container.append(cv, link);

  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(touch ? 1.5 : 2, devicePixelRatio || 1));
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);

  // a studio for the chrome to mirror: chrome is only what it reflects, so hard white strips in a dark room
  {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x0b0c0e);
    // a sky with a hard horizon: bright above, a dark ground below — the classic chrome look
    { const c = document.createElement("canvas"); c.width = 4; c.height = 256; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#e6e9ef"); g.addColorStop(0.32, "#9a9fa8"); g.addColorStop(0.49, "#3d4148"); g.addColorStop(0.51, "#0d0e10"); g.addColorStop(0.7, "#1a1c20"); g.addColorStop(1, "#2b2e33");
      x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      s.add(new THREE.Mesh(new THREE.SphereGeometry(12, 32, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide }))); }
    const panel = (w, h, x, y, z, ry, rx, i, c = 0xffffff) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m);
    };
    panel(10, 2.4, 0, 5, 1, 0, Math.PI / 2.3, 5);                 // overhead softbox
    panel(1.6, 9, -6, 0.5, 2, Math.PI / 2.6, 0, 4);                // tall strip, left
    panel(0.9, 9, 6, 0, 1, -Math.PI / 2.4, 0, 3, 0xeef3ff);        // thinner strip, right, cool
    panel(12, 3, 0, 2.2, 7, Math.PI, 0, 1.8);                     // behind the camera: a broad, soft fill
    panel(0.25, 9, -2.4, 0.5, 6, Math.PI * 0.9, 0, 7);             // two thin tubes in front: crisp streaks
    panel(0.18, 9, 2.8, 0.5, 6, -Math.PI * 0.88, 0.2, 6, 0xeef3ff);
    panel(8, 0.3, 0, -1.2, 6, Math.PI, 0, 4);                     // a low bar
    panel(10, 3, 0, -4.5, 2, 0, -Math.PI / 2.2, 1.2);              // floor bounce
    panel(0.3, 8, -4, 0.5, -5, Math.PI / 6, 0, 6); panel(0.3, 8, 4, 0.5, -5, -Math.PI / 6, 0, 6);   // behind it: rims
    panel(7, 5, 0, 1, -7, 0, 0, 0.5);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(s, 0.01).texture; pm.dispose();
  }

  // the model: a knot, stood on the bed
  const geo = new THREE.TorusKnotGeometry(0.62, 0.21, touch ? 260 : 400, touch ? 36 : 56, 2, 3); geo.rotateX(0.35);
  geo.computeBoundingBox();
  const yMin = geo.boundingBox.min.y, yMax = geo.boundingBox.max.y; geo.translate(0, -yMin - (yMax - yMin) / 2, 0);
  const lo = -(yMax - yMin) / 2, hi = (yMax - yMin) / 2;
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), lo);
  // mirror-polished chrome under a clear lacquer
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.035, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, clippingPlanes: [plane] });
  // inside, seen through the open cut: lit up, like the hot layer being laid
  const inside = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.65, 1.8), clippingPlanes: [plane], side: THREE.BackSide, toneMapped: false });
  const model = new THREE.Mesh(geo, chrome);
  const obj = new THREE.Group(); obj.add(model, new THREE.Mesh(geo, inside)); scene.add(obj);
  // its shadow on the bed
  const soft = (stops) => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: soft([[0, "rgba(0,0,0,.6)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = lo - 0.01; scene.add(shadow);
  // the nozzle: a spark running round the cut
  const nozzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft([[0, "rgba(255,255,255,1)"], [0.3, "rgba(215,228,255,.35)"], [1, "rgba(200,215,255,0)"]]), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, toneMapped: false }));
  nozzle.scale.setScalar(0.45); scene.add(nozzle);

  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), dir = new THREE.Vector3();
  function size() {
    const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 46 : 26;   // phones: step back so it fits the width
    camera.position.set(0, 1.45, 7.2); camera.lookAt(0, 0.04, 0); camera.updateProjectionMatrix();
    if (!raf) draw();
  }

  // build up, hold it finished, then the cut sinks back down and it prints again
  const BUILD = 12, HOLD = 3, DROP = 1.4, CYCLE = BUILD + HOLD + DROP, LAYERS = 260;
  let t = 0, spin = 0, last = 0, raf = 0, visible = false, held = false, hover = 0, hoverTo = 0;
  const smooth = (x) => x * x * (3 - 2 * x);
  function progress() {
    if (still) return 1;
    const u = t % CYCLE;
    return u < BUILD ? u / BUILD : u < BUILD + HOLD ? 1 : 1 - smooth((u - BUILD - HOLD) / DROP);
  }
  function draw() {
    const p = progress(), h = lo + Math.floor(p * LAYERS) / LAYERS * (hi - lo) + 0.002;
    plane.constant = p >= 1 ? hi + 1 : h;
    obj.rotation.y = spin;
    nozzle.visible = false;
    if (p > 0 && p < 1) {
      // where the cut meets the outside, in a slowly turning direction
      const a = t * 3.2; dir.set(Math.cos(a), 0, Math.sin(a));
      from.set(0, h - 0.003, 0).addScaledVector(dir, 3);
      ray.set(from, dir.negate());
      const hit = ray.intersectObject(model, false)[0];
      if (hit) { nozzle.visible = true; nozzle.position.copy(hit.point); }
    }
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    hover += (hoverTo - hover) * (1 - Math.exp(-dt / 0.5));
    t += dt; spin += dt * (0.18 + 0.9 * hover);
    draw();
    if (visible && !held) raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!raf && visible && !held) { last = 0; raf = requestAnimationFrame(frame); } };
  new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) still ? draw() : go(); }, { rootMargin: "10% 0px" }).observe(container);

  new ResizeObserver(size).observe(container);
  link.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !still) hoverTo = 1; });
  link.addEventListener("pointerleave", () => { hoverTo = 0; });

  return {
    set({ speed } = {}) { if (speed == null) return; const h = speed === 0 && !still; if (h === held) return; held = h; if (!held) go(); },
  };
}
