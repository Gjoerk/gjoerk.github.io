// Option wheel, ported from React Bits "OptionWheel" (reactbits.dev, MIT + Commons
// Clause, © David Haz) to plain DOM. Same curve, easing, wheel/drag/keys handling.
// onChange fires while it turns, onPick on a click or Enter.
// Returns { select(index, { silent }), get index }.

export function optionWheel(root, {
  items,
  defaultSelected = 0,
  onChange,
  onPick,
  textColor = "#a6a6a6",
  activeColor = "#ffffff",
  side = "left",
  fontSize = 3,
  spacing = 1.4,
  curve = 1,
  tilt = 6,
  blur = 2,
  fade = 0.25,
  minOpacity = 0.05,
  smoothing = 200,
  inset = 80,
  loop = false,
  draggable = true,
  label = "Option wheel",
} = {}) {
  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const cfg = { count: items.length, rowH: Math.max(fontSize * spacing * remPx, 1), curve, tilt, blur, fade, minOpacity, side, loop, smoothing, draggable };
  let pos = defaultSelected, target = defaultSelected, selected = defaultSelected, raf = null, last = 0;
  let wheelTimer = null, drag = null, dragMoved = false;

  root.classList.add("option-wheel");
  if (side === "right") root.classList.add("option-wheel--right");
  root.setAttribute("role", "listbox"); root.tabIndex = 0; root.setAttribute("aria-label", label);
  root.style.setProperty("--ow-text-color", textColor);
  root.style.setProperty("--ow-active-color", activeColor);
  root.style.setProperty("--ow-font-size", `${fontSize}rem`);
  root.style.setProperty("--ow-inset", `${inset}px`);
  const els = items.map((text, i) => {
    const el = document.createElement("div");
    el.className = "option-wheel__item"; el.setAttribute("role", "option"); el.textContent = text;
    el.addEventListener("click", () => clickItem(i));
    root.append(el);
    return el;
  });
  const memo = els.map(() => ({ op: "", fl: "", pp: "" }));
  const mark = () => els.forEach((el, i) => { el.classList.toggle("option-wheel__item--selected", i === selected); el.setAttribute("aria-selected", i === selected); });

  // one rAF loop eases the position toward its target and lays the options along the curve
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const k = 1 - Math.exp(-dt / (Math.max(cfg.smoothing, 1) / 1000));
    let next = pos + (target - pos) * k;
    const settled = Math.abs(target - next) < 0.001;
    if (settled) next = target;
    pos = next;
    const n = cfg.count, mirror = cfg.side === "right" ? -1 : 1;
    const tiltRad = (cfg.tilt * Math.PI) / 180, R = tiltRad > 0.0005 ? cfg.rowH / tiltRad : 0;
    for (let i = 0; i < n; i++) {
      let d = i - next;
      if (cfg.loop && n > 1) { d = ((d % n) + n) % n; if (d > n / 2) d -= n; }
      const dist = Math.abs(d);
      let x = 0, y = d * cfg.rowH, rot = 0;
      if (R > 0) {
        const ang = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, d * tiltRad));
        y = R * Math.sin(ang); x = -mirror * R * (1 - Math.cos(ang)) * cfg.curve; rot = (mirror * ang * 180) / Math.PI;
      }
      const el = els[i], m = memo[i];
      // only what changed is written: the transform every frame, the rest when it moves on
      el.style.transform = `translate(${x.toFixed(1)}px, calc(${y.toFixed(1)}px - 50%)) rotate(${rot.toFixed(2)}deg)`;
      const op = Math.max(cfg.minOpacity, 1 - dist * cfg.fade).toFixed(2);
      if (op !== m.op) { m.op = op; el.style.opacity = op; }
      // the blur moves in 0.35px steps: each change re-renders the option, so fewer, coarser steps
      const bl = Math.round((dist * cfg.blur) / 0.35) * 0.35;
      const fl = cfg.blur > 0 && bl > 0 ? `blur(${bl.toFixed(2)}px)` : "none";
      if (fl !== m.fl) { m.fl = fl; el.style.filter = fl; }
      const pp = Math.max(0, 1 - Math.min(dist, 1)).toFixed(2);
      if (pp !== m.pp) { m.pp = pp; el.style.setProperty("--ow-p", pp); }
    }
    raf = settled ? null : requestAnimationFrame(frame);
  };
  const start = () => { if (raf != null) cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame); };

  const apply = (value, snap, silent, instant) => {
    let v = value;
    if (!cfg.loop) v = Math.min(Math.max(v, 0), Math.max(cfg.count - 1, 0));
    if (snap) v = Math.round(v);
    target = v;
    if (instant) pos = v;   // under a finger the wheel follows directly, no easing lag
    const idx = ((Math.round(v) % cfg.count) + cfg.count) % cfg.count;
    if (idx !== selected) { selected = idx; mark(); if (!silent) onChange?.(idx, items[idx]); }
    start();
  };

  root.addEventListener("wheel", (e) => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
    apply(target + Math.max(-1, Math.min(1, delta / cfg.rowH)), false);
    clearTimeout(wheelTimer); wheelTimer = setTimeout(() => apply(target, true), 140);
  }, { passive: false });
  root.addEventListener("pointerdown", (e) => {
    if (!cfg.draggable) return;
    drag = { y: e.clientY, start: target, id: e.pointerId, touch: e.pointerType !== "mouse", vy: 0, ly: e.clientY, lt: e.timeStamp }; dragMoved = false;
  });
  root.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (!dragMoved && Math.abs(dy) > 4) { dragMoved = true; root.setPointerCapture(drag.id); root.classList.add("option-wheel--dragging"); }
    if (dragMoved) {
      const dt = Math.max(1, e.timeStamp - drag.lt);
      drag.vy = 0.8 * drag.vy + 0.2 * ((e.clientY - drag.ly) / dt); drag.ly = e.clientY; drag.lt = e.timeStamp;
      apply(drag.start - dy / cfg.rowH, false, false, drag.touch);
    }
  });
  // let go: a flick carries on a little (about 120 ms of travel), then it settles on an option
  const end = () => { if (!drag) return; const fling = drag.touch ? (-drag.vy * 120) / cfg.rowH : 0; drag = null; root.classList.remove("option-wheel--dragging"); if (dragMoved) apply(target + Math.max(-3, Math.min(3, fling)), true); };
  root.addEventListener("pointerup", end); root.addEventListener("pointercancel", end);
  const clickItem = (i) => { if (dragMoved) return; apply(target + (i - Math.round(target)), true); onPick?.(i, items[i]); };
  root.addEventListener("keydown", (e) => {
    const delta = e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : null;
    if ((e.key === "Enter" || e.key === " ") && onPick) { e.preventDefault(); onPick(selected, items[selected]); return; }
    if (delta == null) return;
    e.preventDefault(); apply(Math.round(target) + delta, true);
  });

  mark(); apply(target, false, true);
  return {
    select(i, { silent = false, instant = false } = {}) { apply(i, true, silent, instant); },
    get index() { return selected; },
    setActiveColor(c) { root.style.setProperty("--ow-active-color", c); },
    // same number of options, new order
    setItems(next) { next.forEach((t, i) => { items[i] = t; els[i].textContent = t; }); },
  };
}
