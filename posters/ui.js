// Small helpers for building the page.
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "value") node.value = value;
    else if (name === "css") for (const [property, setting] of Object.entries(value)) node.style.setProperty(property, setting);
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

const ICONS = {
  back: "M12.5 4.5 7 10l5.5 5.5",
  chevron: "m5.5 8 4.5 4.5L14.5 8",
  close: "m5 5 10 10M15 5 5 15",
  plus: "M10 4.5v11M4.5 10h11",
  minus: "M4.5 10h11",
  undo: "M7.5 4.5 4 8l3.5 3.5M4 8h7.5a4 4 0 0 1 0 8H8",
  redo: "M12.5 4.5 16 8l-3.5 3.5M16 8H8.5a4 4 0 0 0 0 8H12",
  logout: "M8 3.5H4.5v13H8M12.5 6.5 16 10l-3.5 3.5M16 10H8",
  assets: "M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z",
  text: "M4.5 6.5v-2h11v2M10 4.5v11M7.5 15.5h5",
  shapes: "M3.5 11h6v6h-6zM13.5 13.5a3.5 3.5 0 1 0 0-.01M10 2.5 13 8H7z",
  backdrop: "M3.5 3.5h13v13h-13zM3.5 12.5c4-3.5 9-3.5 13 0",
  upload: "M10 13V4M6.5 7.5 10 4l3.5 3.5M4 12.5v3.5h12v-3.5",
  layers: "m10 3 7 3.5-7 3.5-7-3.5zM3 10l7 3.5 7-3.5M3 13.5 10 17l7-3.5",
  eye: "M2.5 10S5 5 10 5s7.5 5 7.5 5-2.5 5-7.5 5-7.5-5-7.5-5zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  hidden: "M3 3l14 14M8.2 5.2A8 8 0 0 1 10 5c5 0 7.5 5 7.5 5a13 13 0 0 1-2.2 2.8M5 6.8A13 13 0 0 0 2.5 10S5 15 10 15a7 7 0 0 0 2.5-.5",
  lock: "M5.5 9h9v7.5h-9zM7 9V6.5a3 3 0 0 1 6 0V9",
  unlock: "M5.5 9h9v7.5h-9zM7 9V6.5a3 3 0 0 1 5.8-1",
  copy: "M7 7h9.5v9.5H7zM13 7V3.5H3.5V13H7",
  trash: "M4 5.5h12M8 5.5v-2h4v2M5.5 5.5l.7 11h7.6l.7-11",
  up: "M10 15.5v-11M5.5 9 10 4.5 14.5 9",
  down: "M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5",
  flip: "M10 3v14M7.5 6v8H3zM12.5 6v8H17z",
  left: "M4 5h12M4 10h7M4 15h10",
  center: "M4 5h12M6.5 10h7M5 15h10",
  right: "M4 5h12M9 10h7M6 15h10",
  middleX: "M10 3v14M5 7.5h10v5H5z",
  middleY: "M3 10h14M7.5 5v10h5V5z",
  fit: "M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5",
  fill: "M3.5 3.5h13v13h-13zM7 7h6v6H7z",
  image: "M3.5 4.5h13v11h-13zM3.5 13l4-4 3.5 3.5 2-2 3.5 3.5",
};

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

export const iconButton = (name, label, props = {}) => h("button", { type: "button", "aria-label": label, title: label, ...props, class: `icon ${props.class || ""}` }, icon(name));

const toast = document.getElementById("toast");
let timer = 0;
export function say(message, { bad = false, action, run } = {}) {
  clearTimeout(timer);
  toast.classList.toggle("bad", bad);
  toast.replaceChildren(message);
  if (action) toast.append(h("button", { type: "button", onclick: run }, action));
  timer = setTimeout(() => toast.hidePopover(), bad ? 8000 : 2200);
  if (toast.matches(":popover-open")) toast.hidePopover();
  toast.showPopover();
}

export function dialog(title, ...body) {
  const box = h("dialog", { class: "dialog card", "aria-label": title, onclose: () => box.remove(), onclick: (event) => { if (event.target === box) box.close(); } },
    h("div", { class: "dialog-body" }, h("div", { class: "dialog-top" }, h("h2", {}, title), iconButton("close", "Close", { onclick: () => box.close() })), body));
  document.body.append(box);
  box.showModal();
  return box;
}

// Pictures load when they come near the screen.
export const lazy = (load) => {
  const image = h("img", { alt: "", draggable: "false" });
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    load().then((address) => { image.src = address; }, () => {});
  }, { rootMargin: "300px" });
  observer.observe(image);
  return image;
};
