// Intro: a liquid chrome blob pops in with the name circling it, then swells
// while a hole opens from its centre and the page settles in behind.
// Plays once per browser session; the inline script in <head> decides whether
// it runs (html.intro-on) and removes it if this module never starts.

import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const root = document.documentElement;
const intro = document.getElementById("intro");

if (intro && root.classList.contains("intro-on")) {
  root.classList.add("intro-started");
  try { play(); } catch (e) { finish(); }
} else {
  intro?.remove();                                   // already seen this session, or reduced motion
}

// pastel Y2K studio: the iridescent chrome picks up cyan, lilac and pink
function environment(renderer) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
  const g = c.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, "#05060c"); sky.addColorStop(.32, "#2a3f8f"); sky.addColorStop(.45, "#9ff0ff"); sky.addColorStop(.5, "#ffffff");
  sky.addColorStop(.56, "#ffb3ec"); sky.addColorStop(.66, "#3a2266"); sky.addColorStop(1, "#000");
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "rgba(255,255,255,.95)";
  for (const [x, w] of [[90, 60], [360, 34], [610, 90], [860, 40]]) g.fillRect(x, 140, w, 180);
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping; tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose(); pmrem.dispose();
  return env;
}

function play() {
  const canvas = intro.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = environment(renderer);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 7.2);

  // the blob: a sphere whose surface is pushed around by layered waves
  // (shared vertices, so the normals stay smooth; lighter on small screens)
  let geo = new THREE.IcosahedronGeometry(1.15, innerWidth < 700 ? 26 : 40);
  geo.deleteAttribute("normal"); geo.deleteAttribute("uv");
  geo = mergeVertices(geo);
  const base = geo.attributes.position.array.slice();
  const mat = new THREE.MeshPhysicalMaterial({ color: "#e4ecff", metalness: 1, roughness: 0.04, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [180, 820], clearcoat: 1, envMapIntensity: 1.4, transparent: true });
  const blob = new THREE.Mesh(geo, mat);
  scene.add(blob);
  const morph = (t, amt) => {
    const pos = geo.attributes.position.array;
    for (let i = 0; i < pos.length; i += 3) {
      const x = base[i], y = base[i + 1], z = base[i + 2];
      const n = Math.sin(x * 2.1 + t * 1.3) * Math.sin(y * 1.7 + t * 1.1) * Math.sin(z * 2.3 + t * .9)
              + .5 * Math.sin(x * 3.7 - t * 1.7 + y * 2.9) * Math.sin(z * 3.1 + t * 1.4);
      const s = 1 + amt * n;
      pos[i] = x * s; pos[i + 1] = y * s; pos[i + 2] = z * s;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };

  // the name circling the blob
  const ring = intro.querySelector(".intro-ring");
  const text = "GABRIEL SCHWARZ ✦ THINGS I BUILT ✦ ";
  [...text].forEach((ch, i, all) => {
    const s = document.createElement("span"); s.textContent = ch;
    s.style.setProperty("--r", (i / all.length) * 360 + "deg"); ring.append(s);
  });

  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.position.z = w / h < 1 ? 7.2 / (w / h) * 0.7 : 7.2;
    camera.updateProjectionMatrix();
    ring.style.setProperty("--R", Math.min(w * .34, 290) + "px");
  };
  addEventListener("resize", resize); resize();

  // timeline (ms): 0-520 pop in with an overshoot, wobble until 850 (or until
  // the page has loaded), then 800 ms of reveal
  const POP = 520, HOLD = 850, REVEAL = 800;
  const clamp = (x) => Math.min(Math.max(x, 0), 1);
  const outBack = (x) => { const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const inCubic = (x) => x * x * x, outCubic = (x) => 1 - Math.pow(1 - x, 3);
  let loaded = document.readyState === "complete";
  addEventListener("load", () => { loaded = true; });
  const start = performance.now();
  let revealAt = 0;

  const frame = (now) => {
    const ms = now - start, t = now / 1000;
    if (!revealAt && ms >= HOLD && loaded) {
      revealAt = ms;
      intro.classList.add("out");                   // letters fly outward
      root.classList.remove("intro-hold");          // the hero's own entrance plays now
    }
    const k = revealAt ? clamp((ms - revealAt) / REVEAL) : 0;
    const wob = 0.32 * (1 - clamp(ms / HOLD)) + 0.12 + 0.18 * k;
    morph(t * 1.6, wob);
    blob.rotation.set(Math.sin(t * .9) * .5, t * 1.2, 0);
    blob.scale.setScalar(Math.max(outBack(clamp(ms / POP)), 0.001) * (1 + inCubic(k) * 7));
    mat.opacity = 1 - clamp((k - .55) / .45);
    ring.style.setProperty("--a", (t * -38) % 360 + "deg");
    intro.style.setProperty("--hole", inCubic(k) * Math.hypot(innerWidth, innerHeight) * .62 + "px");
    root.style.setProperty("--intro-s", 1.06 - .06 * outCubic(k));
    root.style.setProperty("--intro-b", (1 - outCubic(k)) * 10 + "px");
    renderer.render(scene, camera);
    if (revealAt && k >= 1) {
      removeEventListener("resize", resize);
      geo.dispose(); mat.dispose(); scene.environment.dispose();
      renderer.dispose(); renderer.forceContextLoss();
      finish();
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function finish() {
  try { sessionStorage.setItem("gs-intro", "1"); } catch (e) {}
  root.classList.remove("intro-on", "intro-hold", "intro-started");
  root.style.removeProperty("--intro-s"); root.style.removeProperty("--intro-b");
  intro?.remove();
}
