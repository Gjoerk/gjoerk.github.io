// The MakerWorld screen: a flexy ring (a print of mine), polished chrome, that you can grab, stretch,
// squash and throw. It's a soft body: a closed elastic rod of nodes (verlet + position constraints) that
// wants to be a circle; the printed model (a ring of thin fins) is bent along that rod in the vertex
// shader, so its fins fan out on the outside of a bend and pack together on the inside, like the real one.
// A quick click on it (no drag) opens MakerWorld.
//
// flexy(container, { href, label }) → { prepare(), set({ speed }) }   (speed 0 holds it still)

import * as THREE from "./vendor/three.module.js";

const N = 48;                 // nodes along the ring
const HZ = 180;               // physics steps per second (fixed, whatever the display's refresh rate)

export function flexy(container, { href, label = "3D prints on MakerWorld" } = {}) {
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
    fit.copy(home);
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(home);
    for (let i = 0; i < N; i++) { homeAt(i, tmp); x[i * 3] = xp[i * 3] = tmp.x; x[i * 3 + 1] = xp[i * 3 + 1] = tmp.y; x[i * 3 + 2] = xp[i * 3 + 2] = tmp.z; up[i * 3] = z.x; up[i * 3 + 1] = z.y; up[i * 3 + 2] = z.z; }
  }
  const grab = { i: -1, target: new THREE.Vector3(), plane: new THREE.Plane(), moved: 0, x0: 0, y0: 0, t0: 0, id: 0 };
  // the best-fitting plain circle (shape matching: the rotation R and centre that lie closest to the nodes).
  // Pulling toward it means no fold or twist can hold: let go and the ring always opens back up
  const fit = new THREE.Quaternion(), fc = new THREE.Vector3(), c0 = new THREE.Vector3(), c1 = new THREE.Vector3(), a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), w = new THREE.Vector3(), wq = new THREE.Quaternion(), axis = new THREE.Vector3(0, 0, 1);
  const RX = Float32Array.from({ length: N }, (_, i) => Math.cos((i / N) * Math.PI * 2)), RY = Float32Array.from({ length: N }, (_, i) => Math.sin((i / N) * Math.PI * 2));
  function fitCircle(iters) {
    fc.set(0, 0, 0); a0.set(0, 0, 0); a1.set(0, 0, 0);
    for (let i = 0; i < N; i++) { const o = i * 3; fc.x += x[o] / N; fc.y += x[o + 1] / N; fc.z += x[o + 2] / N; }
    for (let i = 0; i < N; i++) {
      const o = i * 3, dx = x[o] - fc.x, dy = x[o + 1] - fc.y, dz = x[o + 2] - fc.z;
      a0.x += dx * RX[i]; a0.y += dy * RX[i]; a0.z += dz * RX[i]; a1.x += dx * RY[i]; a1.y += dy * RY[i]; a1.z += dz * RY[i];
    }
    for (let k = 0; k < iters; k++) {
      c0.set(1, 0, 0).applyQuaternion(fit); c1.set(0, 1, 0).applyQuaternion(fit);
      const den = Math.abs(c0.dot(a0) + c1.dot(a1)) + 1e-6;
      w.crossVectors(c0, a0).add(tmp.crossVectors(c1, a1)).divideScalar(den);
      const ang = w.length(); if (ang < 1e-6) break;
      fit.premultiply(wq.setFromAxisAngle(w.divideScalar(ang), Math.min(ang, 0.5))).normalize();
    }
    c0.set(1, 0, 0).applyQuaternion(fit); c1.set(0, 1, 0).applyQuaternion(fit); axis.set(0, 0, 1).applyQuaternion(fit);
  }
  const FAT = 0.66, NEAR = 7;                       // the tube's thickness: other parts of the ring can't come closer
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
    fitCircle(3);
    const kShape = grab.i >= 0 ? 0.012 : 0.035;
    for (let i = 0; i < N; i++) {
      const o = i * 3, u = RX[i] * Rc, v = RY[i] * Rc;
      x[o] += (fc.x + c0.x * u + c1.x * v - x[o]) * kShape; x[o + 1] += (fc.y + c0.y * u + c1.y * v - x[o + 1]) * kShape; x[o + 2] += (fc.z + c0.z * u + c1.z * v - x[o + 2]) * kShape;
    }
    for (let i = 0; i < N; i++) for (let j = i + NEAR; j < N && j - i <= N - NEAR; j++) {
      const a = i * 3, b = j * 3, dx = x[b] - x[a], dy = x[b + 1] - x[a + 1], dz = x[b + 2] - x[a + 2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= FAT * FAT || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), c = ((FAT - d) / d) * 0.25;
      x[a] -= dx * c; x[a + 1] -= dy * c; x[a + 2] -= dz * c; x[b] += dx * c; x[b + 1] += dy * c; x[b + 2] += dz * c;
    }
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
      U.addScaledVector(axis, 0.6);                 // and the ring's own axis, so the fins never wind up along it
      U.addScaledVector(T, -U.dot(T)).normalize();
      nu[o] = U.x; nu[o + 1] = U.y; nu[o + 2] = U.z;
    }
    up.set(nu);
  }

  // ---------------------------------------------------------------- the model
  // Built here rather than downloaded: 86 thin round fins, each a disc tilted ~29° about the ring's
  // radius like on the printed part, threaded on a core. The discs are slightly domed with rounded rims,
  // so every one carries its own sweep of reflection, and being exact curves they stay smooth up close.
  function build() {
    const FINS = 86, TILT = 0.5, R = 0.357, H = 0.03, M = 56, CORE = 0.1, Rr = 0.97, DOME = 0.42;
    const pos = [], nrm = [], idx = [];
    const er = new THREE.Vector3(), et = new THREE.Vector3(), eu = new THREE.Vector3(), en = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
    const put = (P, Nn) => { pos.push(P.x, P.y, P.z); nrm.push(Nn.x, Nn.y, Nn.z); };
    const quad = (a, b, d, e) => idx.push(a, b, d, a, d, e);
    // a disc's profile, from the core over the rim and back: [radius, height, normal out, normal along]
    const prof = [], r0 = R - H / 2, face = [CORE * 0.8, 0.2, 0.28, r0];
    for (const r of face) { const t = DOME * (r / r0) ** 2; prof.push([r, H / 2, Math.sin(t), Math.cos(t)]); }
    for (let i = 1; i < 6; i++) { const t = DOME + ((Math.PI - 2 * DOME) * i) / 6, q = (Math.PI * i) / 6; prof.push([r0 + (H / 2) * Math.sin(q), (H / 2) * Math.cos(q), Math.sin(t), Math.cos(t)]); }
    for (const r of [...face].reverse()) { const t = DOME * (r / r0) ** 2; prof.push([r, -H / 2, Math.sin(t), -Math.cos(t)]); }
    const PR = prof.length;
    for (let k = 0; k < FINS; k++) {
      const th = (k / FINS) * Math.PI * 2, base = pos.length / 3;
      er.set(Math.cos(th), Math.sin(th), 0); et.set(-Math.sin(th), Math.cos(th), 0);
      eu.set(0, 0, Math.cos(TILT)).addScaledVector(et, Math.sin(TILT)); en.set(0, 0, -Math.sin(TILT)).addScaledVector(et, Math.cos(TILT));
      c.copy(er).multiplyScalar(Rr);
      for (let j = 0; j <= M; j++) {
        const ph = (j / M) * Math.PI * 2, cp = Math.cos(ph), sp = Math.sin(ph);
        for (const [r, h, no, na] of prof) put(v.copy(c).addScaledVector(er, r * cp).addScaledVector(eu, r * sp).addScaledVector(en, h), n.set(0, 0, 0).addScaledVector(er, no * cp).addScaledVector(eu, no * sp).addScaledVector(en, na).normalize());
      }
      for (let j = 0; j < M; j++) for (let i = 0; i < PR - 1; i++) { const q = base + j * PR + i; quad(q, q + PR, q + PR + 1, q + 1); }
    }
    // the core the fins sit on
    const CS = 144, CR = 14, cb = pos.length / 3;
    for (let k = 0; k <= CS; k++) {
      const th = ((k % CS) / CS) * Math.PI * 2; er.set(Math.cos(th), Math.sin(th), 0); c.copy(er).multiplyScalar(Rr);
      for (let j = 0; j <= CR; j++) { const ph = (j / CR) * Math.PI * 2; n.set(0, 0, Math.sin(ph)).addScaledVector(er, Math.cos(ph)); put(v.copy(c).addScaledVector(n, CORE), n); }
    }
    for (let k = 0; k < CS; k++) for (let j = 0; j < CR; j++) { const q = cb + k * (CR + 1) + j; quad(q, q + CR + 1, q + CR + 2, q + 1); }
    // wind every triangle to face along its normals
    const P3 = (i, o) => o.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), t0 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
    for (let f = 0; f < idx.length; f += 3) {
      P3(idx[f], t0); P3(idx[f + 1], t1).sub(t0); P3(idx[f + 2], t2).sub(t0); t1.cross(t2);
      const i = idx[f]; if (t1.x * nrm[i * 3] + t1.y * nrm[i * 3 + 1] + t1.z * nrm[i * 3 + 2] < 0) { const s = idx[f + 1]; idx[f + 1] = idx[f + 2]; idx[f + 2] = s; }
    }
    const nv = pos.length / 3, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
    // where each vertex sits on the ring: angle → node parameter, and its offset across the tube (out, up)
    Rc = Rr;
    const ring = new Float32Array(nv * 3), rn = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
      let th = Math.atan2(py, px); if (th < 0) th += Math.PI * 2;
      const co = Math.cos(th), si = Math.sin(th);
      ring[i * 3] = (th / (Math.PI * 2)) * N; ring[i * 3 + 1] = Math.hypot(px, py) - Rc; ring[i * 3 + 2] = pz;
      const nx = nrm[i * 3], ny = nrm[i * 3 + 1], nz = nrm[i * 3 + 2];
      rn[i * 3] = nx * co + ny * si; rn[i * 3 + 1] = nz; rn[i * 3 + 2] = -nx * si + ny * co;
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
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.7 });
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
  const quiet = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 600 }) : setTimeout(r, 60)));
  const prepare = () => (loading ||= quiet().then(build).then(async (geo) => { await quiet(); setup(geo); go(); }).catch(() => container.classList.add("flexy--failed")));
  new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) prepare(); }, { rootMargin: "60% 0px" }).observe(container);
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
    orient.premultiply(dq).normalize(); fit.premultiply(dq).normalize();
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
    prepare,
    set({ speed } = {}) { if (speed == null) return; const h = speed === 0 && grab.i < 0; if (h === held) return; held = h; go(); },
  };
}
