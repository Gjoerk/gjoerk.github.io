// The SoundCloud screen: one chrome record seen from straight above, alone in the middle.
// Hover and it spins up to 33⅓; grab it and drag round to spin it faster, or the other way; a click
// (without dragging) opens SoundCloud. The grooves and the light on them stay put (that's how a record
// looks spinning); the label, its lettering and a few specks of dust turn.
//
// vinyl(container, { href, label }) → { destroy() }

const RPM33 = 200;   // 33⅓ rpm in degrees per second
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function vinyl(container, { href, label = "swrz · soundcloud · swrz · soundcloud · " } = {}) {
  const a = document.createElement("a");
  a.className = "vinyl"; a.href = href; a.target = "_blank"; a.rel = "noopener"; a.draggable = false;
  a.setAttribute("aria-label", "swrz on SoundCloud");
  a.innerHTML = `
    <span class="vinyl__disc" aria-hidden="true">
      <span class="vinyl__spin">
        <svg class="vinyl__dust" viewBox="0 0 100 100">
          <circle cx="71" cy="30" r=".28"/><circle cx="24" cy="62" r=".22"/><circle cx="58" cy="84" r=".3"/><circle cx="17" cy="38" r=".18"/><circle cx="85" cy="61" r=".2"/>
          <path d="M33 18 a37 37 0 0 1 9 -3.2" /><path d="M80 74 a38 38 0 0 1 -6 6.5" />
        </svg>
        <span class="vinyl__label">
          <svg viewBox="0 0 100 100"><defs><path id="vinylText" d="M50 50 m-37 0 a37 37 0 1 1 74 0 a37 37 0 1 1 -74 0"/></defs>
            <text><textPath href="#vinylText" textLength="230">${label}</textPath></text>
            <text class="vinyl__name" x="50" y="44" text-anchor="middle">swrz</text>
            <text class="vinyl__side" x="50" y="64" text-anchor="middle">side a · 33⅓</text>
          </svg>
        </span>
      </span>
    </span>`;
  a.addEventListener("dragstart", (e) => e.preventDefault());
  container.append(a);
  const disc = a.querySelector(".vinyl__disc"), spin = a.querySelector(".vinyl__spin");

  let angle = 0, vel = 0, hover = false, drag = null, raf = 0, last = 0, suppress = false, sheen = 0, sheenTo = 0;
  const target = () => (hover && !still ? RPM33 : 0);
  const centre = () => { const r = disc.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; };
  const at = (e) => { const [cx, cy] = centre(); return Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI; };

  const frame = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (!drag) {
      // spin up quickly; a flick coasts down slowly to the turntable's speed (or to a stop)
      const t = target(), tau = Math.abs(vel) > Math.abs(t) + 1 ? 1.4 : 0.45;
      vel += (t - vel) * (1 - Math.exp(-dt / tau));
      if (Math.abs(vel - t) < 0.5) vel = t;
      angle += vel * dt;
    }
    sheen += (sheenTo - sheen) * (1 - Math.exp(-dt / 0.25));
    spin.style.transform = `rotate(${(angle % 360).toFixed(2)}deg)`;
    disc.style.setProperty("--sheen", `${sheen.toFixed(2)}deg`);
    if (drag || vel !== 0 || target() !== 0 || Math.abs(sheenTo - sheen) > 0.05) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

  a.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; wake(); } });
  a.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hover = false; sheenTo = 0; wake(); } });
  a.addEventListener("pointermove", (e) => {
    // the light on the grooves shifts a little with the pointer
    const [cx, , r] = centre(); sheenTo = ((e.clientX - cx) / r) * 14; wake();
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { drag.moved = true; a.classList.add("is-dragging"); }
    if (!drag.moved) return;
    const g = at(e); let d = g - drag.g; d = ((d + 540) % 360) - 180; drag.g = g;
    angle += d;
    const now = performance.now();
    drag.samples.push([now, angle]); while (drag.samples.length > 2 && now - drag.samples[0][0] > 90) drag.samples.shift();
    e.preventDefault();
  });
  a.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, g: at(e), moved: false, samples: [[performance.now(), angle]] };
    vel = 0;   // your hand stops it
    try { a.setPointerCapture(e.pointerId); } catch {}
    wake();
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; a.classList.remove("is-dragging");
    if (!d.moved) { wake(); return; }   // a click: the link opens
    suppress = true; setTimeout(() => { suppress = false; }, 0);
    // let go: it keeps the speed your hand gave it
    const [t0, a0] = d.samples[0], [t1, a1] = d.samples[d.samples.length - 1];
    vel = t1 > t0 ? Math.max(-2400, Math.min(2400, ((a1 - a0) / (t1 - t0)) * 1000)) : 0;
    wake();
  };
  a.addEventListener("pointerup", release); a.addEventListener("pointercancel", release);
  a.addEventListener("click", (e) => { if (suppress) { e.preventDefault(); e.stopPropagation(); } }, true);

  return { destroy() { cancelAnimationFrame(raf); a.remove(); } };
}
