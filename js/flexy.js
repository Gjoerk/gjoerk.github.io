// The MakerWorld screen: a flexy ring (a print of mine), polished chrome, that you can grab, stretch,
// squash and throw. It's a soft body: a closed elastic rod of nodes (verlet + position constraints) that
// wants to be a circle; the printed model (a ring of thin fins) is bent along that rod in the vertex
// shader, so its fins fan out on the outside of a bend and pack together on the inside, like the real one.
// A quick click on it (no drag) opens MakerWorld.
//
// flexy(container, { href, src, label }) → { set({ speed }) }   (speed 0 holds it still)

import * as THREE from "./vendor/three.module.js";

const N = 48;                 // nodes along the ring
const HZ = 180;               // physics steps per second (fixed, whatever the display's refresh rate)

export function flexy(container, { href, src, label = "3D prints on MakerWorld" } = {}) {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touch = matchMedia("(pointer: coarse)").matches;

  const cv = document.createElement("canvas");
  cv.className = "flexy__canvas"; cv.setAttribute("aria-hidden", "true");
  const grip = document.createElement("div"); grip.className = "flexy__grip"; grip.setAttribute("aria-hidden", "true");   // on phones: the ring's area takes the touch, the rest scrolls
  const link = Object.assign(document.createElement("a"), { className: "flexy__link", href, target: "_blank", rel: "noopener", textContent: label });
  container.append(cv, grip, link);

  let renderer = null, scene, camera, mesh, uNodes, uUps, ready = false, visible = false, held = false, raf = 0, last = 0, acc = 0;

  // ---------------------------------------------------------------- the soft body
  const x = new Float32Array(N * 3), xp = new Float32Array(N * 3), up = new Float32Array(N * 3);
  let Rc = 0.97, L0 = 0, H0 = 0;                    // ring radius, rest segment length, rest sag (curvature)
  // home: seen from the top (the ring's axis toward you), slowly turning about that axis; a right-drag turns it
  const home = new THREE.Quaternion(), orient = new THREE.Quaternion();
  const spinQ = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), tmp = new THREE.Vector3();
  let spin = 0;
  const homeAt = (i, out) => out.set(Rc * Math.cos((i / N) * Math.PI * 2), Rc * Math.sin((i / N) * Math.PI * 2), 0).applyQuaternion(home);
  function resetBody() {
    L0 = 2 * Rc * Math.sin(Math.PI / N); H0 = Rc * (1 - Math.cos((2 * Math.PI) / N));
    home.copy(orient).multiply(spinQ.setFromAxisAngle(Z, spin));
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(home);
    for (let i = 0; i < N; i++) { homeAt(i, tmp); x[i * 3] = xp[i * 3] = tmp.x; x[i * 3 + 1] = xp[i * 3 + 1] = tmp.y; x[i * 3 + 2] = xp[i * 3 + 2] = tmp.z; up[i * 3] = z.x; up[i * 3 + 1] = z.y; up[i * 3 + 2] = z.z; }
  }
  const grab = { i: -1, target: new THREE.Vector3(), plane: new THREE.Plane(), moved: 0, x0: 0, y0: 0, t0: 0, id: 0 };
  function step(dt) {
    // home: the ring floats in its place, turning slowly; a weak pull, so it stretches when you drag it away
    if (!still) spin += dt * 0.12;
    home.copy(orient).multiply(spinQ.setFromAxisAngle(Z, spin));
    const kHome = grab.i >= 0 ? 0.0012 : 0.006, damp = 0.965;   // held: it follows the hand more than it stretches
    for (let i = 0; i < N; i++) {
      const o = i * 3; homeAt(i, tmp);
      for (let k = 0; k < 3; k++) { const v = (x[o + k] - xp[o + k]) * damp; xp[o + k] = x[o + k]; x[o + k] += v + (tmp.getComponent(k) - x[o + k]) * kHome; }
    }
    if (grab.i >= 0) { const o = grab.i * 3; x[o] += (grab.target.x - x[o]) * 0.55; x[o + 1] += (grab.target.y - x[o + 1]) * 0.55; x[o + 2] += (grab.target.z - x[o + 2]) * 0.55; }
    for (let it = 0; it < 10; it++) {
      // stretch: neighbours keep their spacing (softly: the fins let it stretch)
      for (let i = 0; i < N; i++) {
        const a = i * 3, b = ((i + 1) % N) * 3;
        const dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
        const c = ((d - L0) / d) * 0.5 * (d > L0 ? 0.42 : 0.85);   // firm: it stretches a little, squashes less
        x[a] += dx * c; x[a + 1] += dy * c; x[a + 2] += dz * c; x[b] -= dx * c; x[b + 1] -= dy * c; x[b + 2] -= dz * c;
      }
      // bend: every node keeps its curvature (how far it stands out from its neighbours' midpoint), in
      // whatever direction it bends — a closed rod like that wants to be a circle, but can twist into a saddle
      for (let i = 0; i < N; i++) {
        const a = ((i + N - 1) % N) * 3, o = i * 3, b = ((i + 1) % N) * 3;
        const mx = (x[a] + x[b]) / 2, my = (x[a + 1] + x[b + 1]) / 2, mz = (x[a + 2] + x[b + 2]) / 2;
        let ex = x[o] - mx, ey = x[o + 1] - my, ez = x[o + 2] - mz, e = Math.hypot(ex, ey, ez);
        if (e < 1e-5) continue;
        const c = ((H0 - e) / e) * 0.6, cx = ex * c, cy = ey * c, cz = ez * c;
        x[o] += cx * (2 / 3); x[o + 1] += cy * (2 / 3); x[o + 2] += cz * (2 / 3);
        x[a] -= cx / 3; x[a + 1] -= cy / 3; x[a + 2] -= cz / 3; x[b] -= cx / 3; x[b + 1] -= cy / 3; x[b + 2] -= cz / 3;
      }
    }
  }
  // the fins' orientation along the ring: carried along with the rod (no twist), nudged toward how it bends
  const T = new THREE.Vector3(), U = new THREE.Vector3(), K = new THREE.Vector3(), B = new THREE.Vector3();
  function frames() {
    const nu = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = ((i + N - 1) % N) * 3, o = i * 3, b = ((i + 1) % N) * 3;
      T.set(x[b] - x[a], x[b + 1] - x[a + 1], x[b + 2] - x[a + 2]).normalize();
      K.set((x[a] + x[b]) / 2 - x[o], (x[a + 1] + x[b + 1]) / 2 - x[o + 1], (x[a + 2] + x[b + 2]) / 2 - x[o + 2]);
      U.set(up[a] + 2 * up[o] + up[b], up[a + 1] + 2 * up[o + 1] + up[b + 1], up[a + 2] + 2 * up[o + 2] + up[b + 2]);
      const k = K.length();
      if (k > H0 * 0.25) { B.crossVectors(T, K).normalize(); if (B.dot(U) < 0) B.negate(); U.addScaledVector(B, 0.35 * Math.min(1, k / H0)); }
      U.addScaledVector(T, -U.dot(T)).normalize();
      nu[o] = U.x; nu[o + 1] = U.y; nu[o + 2] = U.z;
    }
    up.set(nu);
  }

  // ---------------------------------------------------------------- the model
  async function load() {
    const buf = await (await fetch(src)).arrayBuffer();
    const head = new Uint32Array(buf, 0, 2), box = new Float32Array(buf, 8, 6), nv = head[0], nf = head[1];
    const q = new Uint16Array(buf, 32, nv * 3), idx = new Uint16Array(buf, 32 + nv * 6, nf * 3);
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < nv * 3; i++) { const k = i % 3; pos[i] = box[k] + (q[i] / 65535) * (box[k + 3] - box[k]); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    // where each vertex sits on the ring: angle → node parameter, and its offset across the tube (out, up)
    let rmin = Infinity, rmax = 0;
    for (let i = 0; i < nv; i++) { const r = Math.hypot(pos[i * 3], pos[i * 3 + 1]); rmin = Math.min(rmin, r); rmax = Math.max(rmax, r); }
    Rc = (rmin + rmax) / 2;
    const ring = new Float32Array(nv * 3), rn = new Float32Array(nv * 3), nrm = g.attributes.normal.array;
    for (let i = 0; i < nv; i++) {
      const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
      let th = Math.atan2(py, px); if (th < 0) th += Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      ring[i * 3] = (th / (Math.PI * 2)) * N; ring[i * 3 + 1] = Math.hypot(px, py) - Rc; ring[i * 3 + 2] = pz;
      const nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      rn[i * 3] = nx * c + ny * s; rn[i * 3 + 1] = nz; rn[i * 3 + 2] = -nx * s + ny * c;
    }
    g.setAttribute("aRing", new THREE.BufferAttribute(ring, 3)); g.setAttribute("aRingN", new THREE.BufferAttribute(rn, 3));
    return g;
  }

  function setup(geo) {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(touch ? 1.5 : 1.75, devicePixelRatio || 1));
    renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50); camera.position.set(0, 0, 6.5);
    // a studio for the chrome: a bright sky over a dark ground (a hard horizon), soft boxes and thin tubes
    {
      const s = new THREE.Scene(); s.background = new THREE.Color(0x0b0c0e);
      const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d"), lg = g.createLinearGradient(0, 0, 0, 256);
      lg.addColorStop(0, "#f2f4f8"); lg.addColorStop(0.3, "#a3a8b1"); lg.addColorStop(0.49, "#40444b"); lg.addColorStop(0.51, "#0c0d0f"); lg.addColorStop(0.72, "#1a1c20"); lg.addColorStop(1, "#30333a");
      g.fillStyle = lg; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      s.add(new THREE.Mesh(new THREE.SphereGeometry(12, 32, 24), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide })));
      const panel = (w, h, px, py, pz, ry, rx, i, col = 0xffffff) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(px, py, pz); m.rotation.set(rx, ry, 0); s.add(m); };
      panel(10, 2.4, 0, 5, 1, 0, Math.PI / 2.3, 6);                  // overhead softbox
      panel(1.6, 9, -6, 0.5, 2, Math.PI / 2.6, 0, 5);                 // tall strip, left
      panel(0.9, 9, 6, 0, 1, -Math.PI / 2.4, 0, 4, 0xeef3ff);         // thinner strip, right, cool
      panel(0.22, 9, -2.4, 0.5, 6, Math.PI * 0.9, 0, 9);              // thin tubes in front: crisp streaks on every fin
      panel(0.16, 9, 2.8, 0.5, 6, -Math.PI * 0.88, 0.2, 8, 0xeef3ff);
      panel(8, 0.25, 0, -1.2, 6, Math.PI, 0, 5);                     // a low bar
      panel(0.3, 8, -4, 0.5, -5, Math.PI / 6, 0, 7); panel(0.3, 8, 4, 0.5, -5, -Math.PI / 6, 0, 7);   // behind: rims
      const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(s, 0.005).texture; pm.dispose();
    }
    uNodes = Array.from({ length: N }, () => new THREE.Vector3()); uUps = Array.from({ length: N }, () => new THREE.Vector3());
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.015, envMapIntensity: 1.7 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uNodes = { value: uNodes }; sh.uniforms.uUps = { value: uUps };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>
          attribute vec3 aRing; attribute vec3 aRingN;
          uniform vec3 uNodes[${N}]; uniform vec3 uUps[${N}];
          vec3 crP(vec3 a, vec3 b, vec3 c, vec3 d, float t) { return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t); }
          vec3 crD(vec3 a, vec3 b, vec3 c, vec3 d, float t) { return 0.5 * ((c - a) + 2.0 * (2.0 * a - 5.0 * b + 4.0 * c - d) * t + 3.0 * (3.0 * b - a - 3.0 * c + d) * t * t); }`)
        .replace("#include <beginnormal_vertex>", `
          float rs = aRing.x, rf = floor(rs), rt = rs - rf; int i1 = int(rf) % ${N};
          int i0 = (i1 + ${N - 1}) % ${N}, i2 = (i1 + 1) % ${N}, i3 = (i1 + 2) % ${N};
          vec3 rC = crP(uNodes[i0], uNodes[i1], uNodes[i2], uNodes[i3], rt);
          vec3 rT = normalize(crD(uNodes[i0], uNodes[i1], uNodes[i2], uNodes[i3], rt));
          vec3 rU = mix(uUps[i1], uUps[i2], rt); rU = normalize(rU - dot(rU, rT) * rT);
          vec3 rN = cross(rT, rU);
          vec3 objectNormal = normalize(aRingN.x * rN + aRingN.y * rU + aRingN.z * rT);`)
        .replace("#include <begin_vertex>", "vec3 transformed = rC + aRing.y * rN + aRing.z * rU;");
    };
    mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
    resetBody(); size(); ready = true;
  }

  function size() {
    if (!renderer) return;
    const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // fit the ring (and room to stretch it) in the height, or on narrow screens in the width
    const need = 3.9, fitH = need, fitW = need / camera.aspect;
    camera.fov = (2 * Math.atan(Math.max(fitH, fitW * 0.92) / 2 / 6.5) * 180) / Math.PI; camera.updateProjectionMatrix();
    grip.style.setProperty("--grip", Math.round((2.9 / (2 * 6.5 * Math.tan((camera.fov * Math.PI) / 360))) * h) + "px");
    if (!raf) draw();
  }
  new ResizeObserver(size).observe(container);

  function draw() {
    if (!ready) return;
    frames();
    for (let i = 0; i < N; i++) { uNodes[i].fromArray(x, i * 3); uUps[i].fromArray(up, i * 3); }
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    acc = Math.min(acc + Math.min(0.05, (now - (last || now)) / 1000 || 1 / 60), 8 / HZ); last = now;
    while (acc >= 1 / HZ) { step(1 / HZ); acc -= 1 / HZ; }
    draw();
    if (visible && !held) raf = requestAnimationFrame(frame);
  }
  const go = () => { if (ready && !raf && visible && !held) { last = 0; raf = requestAnimationFrame(frame); } };

  // load when the screen comes near, run while it's on screen
  let loading = null;
  new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting) && !loading) loading = load().then(setup).then(go).catch(() => container.classList.add("flexy--failed"));
  }, { rootMargin: "120% 0px" }).observe(container);
  new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); go(); }, { rootMargin: "5% 0px" }).observe(container);

  // ---------------------------------------------------------------- the hand
  const ndc = new THREE.Vector2(), ray = new THREE.Raycaster(), P = new THREE.Vector3(), view = new THREE.Vector3();
  function pointerRay(e) { const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
  // the node under the pointer: nearest on screen, within the tube's width
  function pick(e) {
    if (!ready) return -1;
    const r = cv.getBoundingClientRect(), tube = (0.34 / (2 * 6.5 * Math.tan((camera.fov * Math.PI) / 360))) * r.height;
    let best = -1, bd = Infinity;
    for (let i = 0; i < N; i++) {
      P.fromArray(x, i * 3).project(camera);
      const sx = ((P.x + 1) / 2) * r.width + r.left, sy = ((1 - P.y) / 2) * r.height + r.top, d = Math.hypot(sx - e.clientX, sy - e.clientY);
      if (d < bd) { bd = d; best = i; }
    }
    return bd < Math.max(26, tube * 1.35) ? best : -1;
  }
  container.addEventListener("pointermove", (e) => {
    if (turn.id >= 0 && e.pointerId === turn.id) { rotateBy(e.clientX - turn.x, e.clientY - turn.y); turn.x = e.clientX; turn.y = e.clientY; return; }
    if (grab.i >= 0 && e.pointerId === grab.id) {
      pointerRay(e); ray.ray.intersectPlane(grab.plane, grab.target);
      grab.moved = Math.max(grab.moved, Math.hypot(e.clientX - grab.x0, e.clientY - grab.y0));
      return;
    }
    if (e.pointerType === "mouse") container.style.cursor = pick(e) >= 0 ? "grab" : "";
  });
  // right-drag (anywhere on the screen): turn the ring, like turning it in your fingers
  const turn = { id: -1, x: 0, y: 0 }, dq = new THREE.Quaternion(), qa = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Yw = new THREE.Vector3(0, 1, 0), cen = new THREE.Vector3();
  function rotateBy(dx, dy) {
    dq.setFromAxisAngle(Yw, dx * 0.007).multiply(qa.setFromAxisAngle(X, dy * 0.007));
    orient.premultiply(dq).normalize();
    cen.set(0, 0, 0); for (let i = 0; i < N; i++) { cen.x += x[i * 3] / N; cen.y += x[i * 3 + 1] / N; cen.z += x[i * 3 + 2] / N; }
    for (const arr of [x, xp]) for (let i = 0; i < N; i++) { tmp.fromArray(arr, i * 3).sub(cen).applyQuaternion(dq).add(cen).toArray(arr, i * 3); }
    for (let i = 0; i < N; i++) tmp.fromArray(up, i * 3).applyQuaternion(dq).toArray(up, i * 3);
  }
  container.addEventListener("contextmenu", (e) => { if (ready) e.preventDefault(); });
  container.addEventListener("pointerdown", (e) => {
    if (e.button === 2 && ready && turn.id < 0 && grab.i < 0) {
      e.preventDefault(); turn.id = e.pointerId; turn.x = e.clientX; turn.y = e.clientY;
      container.setPointerCapture?.(e.pointerId); container.style.cursor = "move"; held = false; go(); return;
    }
    if (e.button !== 0 || grab.i >= 0 || turn.id >= 0) return;
    const i = pick(e); if (i < 0) return;
    e.preventDefault();
    grab.i = i; grab.id = e.pointerId; grab.moved = 0; grab.x0 = e.clientX; grab.y0 = e.clientY; grab.t0 = performance.now();
    P.fromArray(x, i * 3); camera.getWorldDirection(view); grab.plane.setFromNormalAndCoplanarPoint(view, P); grab.target.copy(P);
    container.setPointerCapture?.(e.pointerId); container.style.cursor = "grabbing"; container.classList.add("is-holding");
    held = false; go();
  });
  const release = (e) => {
    if (turn.id >= 0 && e.pointerId === turn.id) { turn.id = -1; container.style.cursor = ""; return; }
    if (grab.i < 0 || e.pointerId !== grab.id) return;
    const click = e.type === "pointerup" && grab.moved < 6 && performance.now() - grab.t0 < 350;
    grab.i = -1; container.style.cursor = e.pointerType === "mouse" ? "grab" : ""; container.classList.remove("is-holding");
    if (click) window.open(href, "_blank", "noopener");
  };
  container.addEventListener("pointerup", release); container.addEventListener("pointercancel", release);

  return {
    set({ speed } = {}) { if (speed == null) return; const h = speed === 0 && grab.i < 0; if (h === held) return; held = h; go(); },
  };
}
