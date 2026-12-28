// The way to the Chrome extension (folder studio-extension), and the charts for its numbers.

const post = (type, channel) => window.postMessage({ to: "studio-numbers", type, channel }, location.origin);
let listener = null;

// `channel` is the YouTube id of the channel to read
export const refresh = (channel) => post("refresh", channel);
export const refreshLive = (channel) => post("live", channel);

// Calls back with the extension's state now and whenever it changes.
export function connect(onState) {
  if (!listener) window.addEventListener("message", ({ source, data }) => {
    if (source === window && data?.from === "studio-numbers") listener(data.type === "state" ? data.state : null);
  });
  listener = onState;
  post("get");
}

const NS = "http://www.w3.org/2000/svg";
function draw(tag, attributes, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

// 0 and up to four round steps that reach the largest value
function steps(max) {
  const rough = max / 3 || 1;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * size).find((value) => value >= rough);
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, index) => index * step);
}

function bar(center, top, width, bottom) {
  const [left, right, r] = [center - width / 2, center + width / 2, Math.min(4, width / 2, bottom - top)];
  return draw("path", { class: "bar", d: `M${left} ${bottom}V${top + r}Q${left} ${top} ${left + r} ${top}H${right - r}Q${right} ${top} ${right} ${top + r}V${bottom}Z` });
}

// Height of the line at one place, between two measured points if needed.
export function valueAt(points, x) {
  const next = points.findIndex(([at]) => at >= x);
  if (next < 0) return points[points.length - 1][1];
  if (next === 0) return points[0][1];
  const [[x0, y0], [x1, y1]] = [points[next - 1], points[next]];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

// Draws the plot whenever its width changes, and lets the arrow keys move through it.
function reactTo(box, paint, show, move) {
  box.addEventListener("focus", () => { if (box.matches(":focus-visible")) show(); });
  box.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    move(step);
  });
  let drawnWidth = 0;
  new ResizeObserver(([{ contentRect }]) => {
    const width = Math.floor(contentRect.width);
    if (width && width !== drawnWidth) paint(drawnWidth = width);
  }).observe(box);
}

// One line with a filled area, or bars. Pointer or arrow keys show the value at any place.
export function chart({ points, bars = false, height = 220, label, formatX, formatY, marksX }) {
  const box = document.createElement("div");
  box.className = "chart";
  box.tabIndex = 0;
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", label);
  const tip = document.createElement("p");
  tip.className = "tip";
  tip.hidden = true;
  const [first, last] = [points[0][0], points[points.length - 1][0]];
  const levels = steps(Math.max(1, ...points.map(([, y]) => y)));
  const top = levels[levels.length - 1];
  let show = () => {};
  let at = points.length - 1;

  function paint(width) {
    const edge = { left: 0, right: 48, top: 12, bottom: 28 };
    const slot = bars ? (width - edge.left - edge.right) / points.length : 0;  // room for one bar
    const x = (value) => edge.left + slot / 2 + ((value - first) / (last - first || 1)) * (width - edge.left - edge.right - slot);
    const y = (value) => height - edge.bottom - (value / top) * (height - edge.top - edge.bottom);
    const path = points.map(([a, b], index) => `${index ? "L" : "M"}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("");
    const cross = draw("line", { class: "cross", y1: edge.top, y2: height - edge.bottom, visibility: "hidden" });
    const dot = draw("circle", { class: "dot", r: 5, visibility: "hidden" });
    const svg = draw("svg", { viewBox: `0 0 ${width} ${height}`, width, height, "aria-hidden": "true" },
      ...levels.flatMap((level) => [
        draw("line", { class: "grid", x1: edge.left, x2: width - edge.right, y1: y(level), y2: y(level) }),
        draw("text", { x: width, y: y(level) + 4, "text-anchor": "end" }, formatY(level)),
      ]),
      ...marksX.map((mark, index) => draw("text", { x: x(mark), y: height - 6, "text-anchor": index === 0 && !bars ? "start" : index === marksX.length - 1 && !bars ? "end" : "middle" }, formatX(mark))),
      ...(bars ? points.map(([a, b]) => bar(x(a), y(b), Math.max(1, slot - 2), y(0))) : [
        draw("path", { class: "area", d: `${path}L${x(last).toFixed(1)} ${y(0)}L${x(first).toFixed(1)} ${y(0)}Z` }),
        draw("path", { class: "curve", d: path })]), cross, dot);
    show = (index) => {
      at = Math.max(0, Math.min(points.length - 1, index));
      const [a, b] = points[at];
      for (const name of ["x1", "x2"]) cross.setAttribute(name, x(a));
      dot.setAttribute("cx", x(a));
      dot.setAttribute("cy", y(b));
      if (!bars) dot.setAttribute("visibility", "visible");
      cross.setAttribute("visibility", "visible");
      const value = document.createElement("b");
      value.textContent = formatY(b);
      tip.replaceChildren(value, ` ${formatX(a, true)}`);
      tip.hidden = false;
      tip.style.left = `${Math.max(0, Math.min(width - tip.offsetWidth, x(a) - tip.offsetWidth / 2))}px`;
    };
    const hide = () => {
      tip.hidden = true;
      cross.setAttribute("visibility", "hidden");
      dot.setAttribute("visibility", "hidden");
    };
    svg.addEventListener("pointermove", (event) => {
      const place = first + ((event.clientX - svg.getBoundingClientRect().left - edge.left - slot / 2) / (width - edge.left - edge.right - slot)) * (last - first);
      show(points.reduce((best, [a], index) => (Math.abs(a - place) < Math.abs(points[best][0] - place) ? index : best), 0));
    });
    svg.addEventListener("pointerleave", hide);
    box.onblur = hide;
    box.replaceChildren(svg, tip);
  }

  reactTo(box, paint, () => show(at), (move) => show(at + move));
  return box;
}

// Several lines of percentages in one plot, each with its name at the end. `kind` sets the look of a line.
export function lines({ series, until, height = 300, label, formatX, formatY, marksX }) {
  const box = document.createElement("div");
  box.className = "chart";
  box.tabIndex = 0;
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", label);
  const tip = document.createElement("div");
  tip.className = "tip list";
  tip.hidden = true;
  const shown = series.map((line) => {
    const end = Math.min(until, line.points[line.points.length - 1][0]);
    return { ...line, end, points: [...line.points.filter(([at]) => at < end), [end, valueAt(line.points, end)]] };
  });
  const top = Math.max(100, ...shown.flatMap(({ points }) => points.map(([, y]) => y)));
  const levels = Array.from({ length: Math.floor(top / 50) + 1 }, (_, index) => index * 50);
  let at = 0;
  let show = () => {};

  function paint(width) {
    const edge = { left: 44, right: 44, top: 12, bottom: 28 };
    const x = (value) => edge.left + (value / until) * (width - edge.left - edge.right);
    const y = (value) => height - edge.bottom - (value / top) * (height - edge.top - edge.bottom);
    const cross = draw("line", { class: "cross", y1: edge.top, y2: height - edge.bottom, visibility: "hidden" });
    // names that would touch are pushed apart
    const names = shown.map(({ name, end, points }) => ({ name, x: x(end) + 6, y: y(points[points.length - 1][1]) + 4 })).sort((a, b) => a.y - b.y);
    names.forEach((name, index) => {
      for (const other of names.slice(0, index)) if (Math.abs(other.x - name.x) < 44 && name.y - other.y < 15) name.y = other.y + 15;
    });
    const svg = draw("svg", { viewBox: `0 0 ${width} ${height}`, width, height, "aria-hidden": "true" },
      ...levels.flatMap((level) => [
        draw("line", { class: "grid", x1: edge.left, x2: width - edge.right, y1: y(level), y2: y(level) }),
        draw("text", { x: edge.left - 8, y: y(level) + 4, "text-anchor": "end" }, formatY(level)),
      ]),
      ...marksX.map((mark) => draw("text", { x: x(mark), y: height - 6, "text-anchor": "middle" }, formatX(mark))),
      cross,
      ...shown.map(({ kind, points }) => draw("path", { class: `curve ${kind}`, d: points.map(([a, b], index) => `${index ? "L" : "M"}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join("") })),
      ...names.map((name) => draw("text", { class: "name", x: name.x, y: name.y }, name.name)));
    show = (second) => {
      at = Math.max(0, Math.min(Math.floor(until), Math.round(second)));
      for (const name of ["x1", "x2"]) cross.setAttribute(name, x(at));
      cross.setAttribute("visibility", "visible");
      const time = document.createElement("b");
      time.textContent = formatX(at);
      const rows = shown.filter(({ end }) => at <= end).map(({ name, points }) => ({ name, value: valueAt(points, at) })).sort((a, b) => b.value - a.value)
        .map(({ name, value }) => {
          const [row, number] = [document.createElement("span"), document.createElement("b")];
          number.textContent = formatY(value);
          row.append(`${name} `, number);
          return row;
        });
      tip.replaceChildren(time, ...rows);
      tip.hidden = false;
      const right = x(at) + 12;
      tip.style.left = `${right + tip.offsetWidth > width ? x(at) - tip.offsetWidth - 12 : right}px`;
    };
    const hide = () => {
      tip.hidden = true;
      cross.setAttribute("visibility", "hidden");
    };
    svg.addEventListener("pointermove", (event) => show(((event.clientX - svg.getBoundingClientRect().left - edge.left) / (width - edge.left - edge.right)) * until));
    svg.addEventListener("pointerleave", hide);
    box.onblur = hide;
    box.replaceChildren(svg, tip);
  }

  reactTo(box, paint, () => show(at), (move) => show(at + move));
  return box;
}
