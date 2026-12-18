// A 3D drum carousel for the project cards, after React Bits "CircularCarousel" (reactbits.dev,
// MIT + Commons Clause, © David Haz), "cylinder" preset: the same geometry, tilt, drag with
// momentum, spring snap and depth fade, rebuilt in plain DOM around existing card elements
// (flat faces, since the cards are live WebGL and can't be cut into tiles).
//
// drum(root, { cards: () => [...elements], width, aspect, gap, tilt, perspective, momentum, depthFade, onChange })
// → { focus(index), index, layout(), destroy() }

const SPRING = 118;                     // as in CircularCarousel
const SETTLE_SPEED = 9;
const DRAG_THRESHOLD = 5;
const TO_RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export function drum(root, {
  cards,
  width = 260,
  aspect = 0.66,
  gap = 26,
  tilt = -5,
  perspective = 1400,
  momentum = 0.6,
  depthFade = 0.7,
  backs = true,
  sensitivity = 1,        // degrees turned per pixel dragged, relative to rolling the drum's surface           // the far side of the ring shows too, turned to face you
  onChange,
  onMotion,               // (true) when the drum starts turning, (false) once it rests
  wheelTurn = false,      // the mouse wheel / trackpad turns the drum
  wheelGate,              // (event) => boolean: may the wheel turn it right now (else the page scrolls)
  turnFace,               // (card, degrees | null, shade 0..1): the card draws itself turned (real depth); null = flat again
} = {}) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const state = { angle: 0, velocity: 0, target: null, drag: false, press: null, raf: 0, last: 0, active: -1, suppressClick: false };
  let list = [], step = 60, R = 200, w = width, h = width / aspect, lift = 0;

  function layout() {
    list = cards();
    const n = Math.max(list.length, 3);
    w = typeof width === "function" ? width() : width;
    h = w / aspect;
    step = 360 / list.length;
    // flat faces: the ring's radius is the chord that fits the cards side by side
    R = Math.max((w + gap) / (2 * Math.sin(Math.PI / n)), w * 0.6);
    root.style.setProperty("--drum-w", w + "px");
    root.style.setProperty("--drum-h", h + "px");
    root.style.perspective = perspective + "px";
    lift = -R * Math.sin(Math.abs(tilt) * TO_RAD) - h * 0.02;   // and a touch more, so it reads as centred
    render();
  }

  // per frame only a transform and an opacity change (both handled by the GPU); everything that would
  // make the browser restyle or repaint a card (stacking, visibility, classes) is written only when it changes
  const memo = new WeakMap();
  const shadeOf = (card) => card.querySelector(":scope > .drum__shade") || card.appendChild(Object.assign(document.createElement("span"), { className: "drum__shade" }));
  function render() {
    list.forEach((card, i) => {
      const base = i * step, a = base + state.angle;
      const facing = Math.cos(wrap(a) * TO_RAD), away = facing < -0.05;
      let m = memo.get(card);
      if (!m) memo.set(card, (m = { shade: shadeOf(card), z: "", vis: "", front: null, op: "", far: null }));
      // a card on the far side turns round on the spot, so you see its face (not a mirror image) behind the others
      // lift: the tilt drops the front card by R·sin(tilt); raise the drum by that so its front sits in the middle
      // cards on the near side can draw themselves turned (a real 3D object): then the card only moves round
      // the ring and faces you, and its picture does the turning — and the darkening
      // (the far side too: there the picture shows the face turned round by half a turn, so it never reads as a mirror image)
      const self = !!turnFace && (!away || backs);
      card.style.transform = `translateY(${lift.toFixed(1)}px) translateZ(${-R}px) rotateX(${tilt}deg) rotateY(${a.toFixed(2)}deg) translateZ(${R.toFixed(1)}px)${self ? ` rotateY(${(-a).toFixed(2)}deg)` : away && backs ? " rotateY(180deg)" : ""}`;
      const dark = depthFade * Math.pow((1 - facing) / 2, 1.25), op = self ? "0.00" : dark.toFixed(2);
      if (op !== m.op) { m.op = op; m.shade.style.opacity = op; }
      if (turnFace) { if (self) { turnFace(card, wrap(away ? a + 180 : a), dark); m.turned = true; } else if (m.turned) { turnFace(card, null, 0); m.turned = false; } }
      const z = String(Math.round(facing * 4) + 10);   // a few depth layers are enough to stack six cards
      if (z !== m.z) { m.z = z; card.style.zIndex = z; }
      const vis = away && !backs ? "hidden" : "";
      if (vis !== m.vis) { m.vis = vis; card.style.visibility = vis; }
      if (away !== m.far) { m.far = away; card.classList.toggle("is-far", away); }   // far side: no live WebGL, a plain chrome face
      const front = Math.abs(wrap(a)) < step / 2;
      if (front !== m.front) { m.front = front; card.classList.toggle("is-front", front); }
    });
    const index = ((Math.round(-state.angle / step) % list.length) + list.length) % list.length || 0;
    if (index !== state.active) { state.active = index; onChange?.(index, list[index]); }
  }

  // physics, as in CircularCarousel: a critically damped spring to the snap target, momentum coasting otherwise
  function frame(now) {
    state.raf = 0;
    const dt = Math.min(0.05, (now - state.last) / 1000 || 1 / 60); state.last = now;
    let busy = false;
    if (!state.drag) {
      if (state.target !== null) {
        const damping = 2 * Math.sqrt(SPRING), steps = Math.ceil(dt / (1 / 240)), hh = dt / steps;
        for (let k = 0; k < steps; k++) {
          const accel = SPRING * (state.target - state.angle) - damping * state.velocity;
          state.velocity += accel * hh; state.angle += state.velocity * hh;
        }
        if (Math.abs(state.target - state.angle) < 0.004 && Math.abs(state.velocity) < 0.03) { state.angle = state.target; state.velocity = 0; state.target = null; }
        busy = state.target !== null;
      } else if (Math.abs(state.velocity) > 0.01) {
        const tau = 0.18 + momentum * 1.5;
        state.velocity += (0 - state.velocity) * (1 - Math.exp(-dt / tau));
        state.angle += state.velocity * dt;
        if (Math.abs(state.velocity) < SETTLE_SPEED) state.target = Math.round(state.angle / step) * step;
        busy = true;
      }
    }
    render();
    if (busy || state.drag) wake();
    else moving(false);
  }
  let inMotion = false;
  const moving = (on) => { if (on !== inMotion) { inMotion = on; onMotion?.(on); } };
  const wake = () => { if (!state.raf) { moving(true); state.last = performance.now(); state.raf = requestAnimationFrame(frame); } };

  function focus(i, instant) {
    // the shortest way round to card i
    const goal = -i * step, now = state.angle;
    const target = now + wrap(goal - now);
    if (instant || reduce) { state.angle = target; state.velocity = 0; state.target = null; render(); return; }
    state.target = target; wake();
  }

  // dragging: the ring follows the pointer; a flick carries on and settles on a card
  const down = (e) => {
    if (e.button > 0) return;
    state.press = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: state.angle, moved: false, samples: [{ t: performance.now(), a: state.angle }] };
  };
  const move = (e) => {
    const p = state.press;
    if (!p || p.id !== e.pointerId) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.2 && e.pointerType !== "mouse") { state.press = null; return; }   // that's a page scroll
      p.moved = true; p.origin = dx; state.drag = true; state.target = null; state.velocity = 0;
      root.classList.add("is-dragging");
      try { root.setPointerCapture(e.pointerId); } catch {}
    }
    state.angle = p.angle + (dx - p.origin) * (180 / (Math.PI * R)) * sensitivity;
    const now = performance.now();
    p.samples.push({ t: now, a: state.angle });
    while (p.samples.length > 2 && now - p.samples[0].t > 110) p.samples.shift();
    wake();   // drawn on the next frame, however many pointer events arrive
  };
  const up = (e) => {
    const p = state.press;
    if (!p || p.id !== e.pointerId) return;
    state.press = null;
    if (!p.moved) return;
    state.drag = false; root.classList.remove("is-dragging");
    state.suppressClick = true; setTimeout(() => { state.suppressClick = false; }, 0);
    const first = p.samples[0], last = p.samples[p.samples.length - 1], span = (last.t - first.t) / 1000;
    const v = span > 0.008 ? clamp((last.a - first.a) / span, -1400, 1400) : 0;
    state.velocity = v;
    const tau = 0.18 + momentum * 1.5;
    state.target = Math.round((state.angle + v * tau * 0.55) / step) * step;
    wake();
  };
  // a click on a side card turns it to the front; only the front card follows its link
  const click = (e) => {
    if (state.suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
    const card = e.target.closest(".card");
    if (!card) return;
    const i = list.indexOf(card);
    if (i !== state.active) { e.preventDefault(); e.stopPropagation(); focus(i); }
  };
  const key = (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    focus((state.active + (e.key === "ArrowRight" ? 1 : -1) + list.length) % list.length);
  };
  // mouse wheel: one notch turns one card (springing there); a trackpad turns it smoothly and it settles on a card
  let wheelT = 0;
  const onWheel = (e) => {
    if (!wheelTurn || (wheelGate && !wheelGate(e))) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (!d) return;
    e.preventDefault();
    const px = e.deltaMode === 1 ? d * 33 : e.deltaMode === 2 ? d * 400 : d;
    clearTimeout(wheelT);
    if (Math.abs(px) >= 40) {
      const from = state.target ?? Math.round(state.angle / step) * step;
      state.target = from - Math.sign(px) * step;
    } else {
      state.target = null; state.velocity = 0;
      state.angle -= (px / 110) * step;
      wheelT = setTimeout(() => { state.target = Math.round(state.angle / step) * step; wake(); }, 140);
    }
    wake();
  };
  root.addEventListener("wheel", onWheel, { passive: false });
  root.addEventListener("pointerdown", down);
  root.addEventListener("pointermove", move);
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", up);
  root.addEventListener("click", click, true);
  root.addEventListener("keydown", key);
  const sizes = new ResizeObserver(() => layout());
  sizes.observe(root);
  layout();

  return {
    focus, layout,
    get index() { return state.active; },
    destroy() {
      cancelAnimationFrame(state.raf); sizes.disconnect();
      root.removeEventListener("wheel", onWheel); clearTimeout(wheelT);
      root.removeEventListener("pointerdown", down); root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up); root.removeEventListener("pointercancel", up);
      root.removeEventListener("click", click, true); root.removeEventListener("keydown", key);
      root.style.perspective = ""; root.classList.remove("is-dragging");
      if (turnFace) list.forEach((c) => turnFace(c, null, 0));
      list.forEach((c) => { c.querySelector(":scope > .drum__shade")?.remove(); c.style.transform = ""; c.style.zIndex = ""; c.style.visibility = ""; c.style.removeProperty("--drum-shade"); c.classList.remove("is-front", "is-far"); });
    },
  };
}
