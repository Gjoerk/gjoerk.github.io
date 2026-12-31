import * as store from "./store.js?v=5";
import * as numbers from "./numbers.js?v=6";

const app = document.getElementById("app");
const toast = document.getElementById("toast");

const STAGES = [
  ["idea", "Idea"],
  ["script", "Script"],
  ["frames", "First frames"],
  ["render", "Rendering"],
  ["check", "Final check"],
  ["ready", "Ready to post"],
  ["posted", "Posted"],
];
const INSTAGRAM = [["", "Insta not tested"], ["good", "Worked on Insta"], ["bad", "Failed on Insta"]];
const stageIndex = (id) => STAGES.findIndex(([stage]) => stage === id);
const TABS = [["script", "Script"], ["frames", "Frames"], ["video", "Video"]];
const finished = (video) => Boolean(video.video) || stageIndex(stageOf(video)) >= stageIndex("check");
const tabsOf = (video) => [...(video.idea ? [["idea", "Idea"]] : []), ...TABS, ...(finished(video) ? [["post", "Post"]] : []), ...(numbersOf(video) ? [["numbers", "Numbers"]] : [])];
const KEY_LINK = "https://github.com/settings/personal-access-tokens/new?name=Video+studio&description=Login+for+gabrielschwarz.com%2Fstudio&expires_in=366&contents=write";

const ACCENTS = ["flare", "ember", "solar", "volt", "mint", "aqua", "ultraviolet"];
const ICONS = {
  back: "M12.5 4.5 7 10l5.5 5.5",
  down: "m5.5 8 4.5 4.5L14.5 8",
  next: "M7.5 4.5 13 10l-5.5 5.5",
  close: "m5 5 10 10M15 5 5 15",
  plus: "M10 4.5v11M4.5 10h11",
  check: "m4.5 10.5 3.5 3.5 7.5-8",
  note: "M4 4.5h12v8.5H9.5L6 16v-3H4z",
  undo: "M7.5 4.5 4 8l3.5 3.5M4 8h7.5a4 4 0 0 1 0 8H8",
  up: "M10 15.5v-11M5.5 9 10 4.5 14.5 9",
  drop: "M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5",
  refresh: "M15.5 8A6 6 0 1 0 16 11.5M16 4.5V8h-3.5",
  logout: "M8 3.5H4.5v13H8M12.5 6.5 16 10l-3.5 3.5M16 10H8",
};

let channels = [];            // the YouTube channels on this site, the first one opens by itself
let channel = null;           // the one on screen
let loaded = null;            // the one that the data below belongs to
let videos = null;            // list written by Claude
const reviews = new Map();    // video id -> Doc with Gabriel's answers
let ideas = null;             // Doc with the ideas sent from this page
let youtube = null;           // Doc with the numbers from YouTube Studio and which upload is which video
let posts = null;             // Doc with titles, descriptions and comments for posting, loaded when first needed
let reported = null;          // what the Chrome extension last said, null without it
let extension = null;         // the part of it about this channel
let redrawNumbers = null;     // draws the numbers on screen again
let askedAt = 0;              // when this page last asked for all numbers
let askedLiveAt = 0;          // and when only for the last 60 minutes
let loadedAt = 0;
const DRAFT = "studio.idea";  // an idea that is not sent yet survives closing the page, one per channel
let drawn = -1;               // the page change that is on screen, so a redraw does not animate
let view = 0;                 // counts page changes, so late answers never draw over a newer page

/* ---------- small helpers ---------- */

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "value") node.value = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

const iconButton = (name, label, props) => h("button", { type: "button", class: "icon", "aria-label": label, title: label, ...props }, icon(name));
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const words = (text) => text.split(/\s+/).filter(Boolean).length;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
// Every channel has the same files in its own folder. The address of a page names the channel, except for the first one.
const inFolder = (path) => channel.folder + path;
const videoPath = (id, file) => inFolder(`videos/${id}/${file}`);
const link = (page = "") => `#/${channel === channels[0] ? "" : `@${channel.id}/`}${page}`;

// Browsers without field-sizing need the height of a text field set by hand: when its text changes,
// when its width changes, and once the font has loaded, because that moves the line breaks.
const growing = !CSS.supports("field-sizing", "content");
const widths = new ResizeObserver((entries) => entries.forEach(({ target, contentRect }) => {
  if (Number(target.dataset.width) === contentRect.width) return;
  target.dataset.width = contentRect.width;
  grow(target);
}));
if (growing) document.fonts.addEventListener("loadingdone", () => document.querySelectorAll("textarea").forEach(grow));

function grow(area) {
  if (!growing) return;
  widths.observe(area);
  if (!area.offsetWidth) return;  // not on the page yet, the observer calls again
  area.style.overflow = "hidden";
  area.style.height = "auto";
  area.style.height = `${area.scrollHeight}px`;
}

let toastTimer = 0;
function showStatus(state, message = "") {
  clearTimeout(toastTimer);
  if (state === "saving") return;
  toast.classList.toggle("bad", state === "failed");
  toast.replaceChildren(state === "failed" ? `not saved: ${message}` : state);
  if (state === "failed") toast.append(h("button", { type: "button", onclick: flushAll }, "Try again"));
  else toastTimer = setTimeout(() => toast.hidePopover(), 1600);
  // shown again each time, so that it sits above an open frame
  if (toast.matches(":popover-open")) toast.hidePopover();
  toast.showPopover();
}

const unsaved = () => [ideas, youtube, posts, ...reviews.values()].filter((doc) => doc?.dirty);
const flushAll = () => Promise.allSettled(unsaved().map((doc) => doc.flush()));

// pictures load when they come near the screen
const observer = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    observer.unobserve(target);
    fill(target, target.dataset.sha);
  }
}, { rootMargin: "600px" });

async function fill(img, sha) {
  img.dataset.sha = sha;
  try {
    const url = await store.picture(sha);
    if (img.dataset.sha === sha) img.src = url;
  } catch {
    img.alt = "Picture could not be loaded";
    img.dataset.failed = "";
  }
}

function privateImage(sha, alt) {
  if (!sha) return null;
  const img = h("img", { alt, "data-sha": sha });
  img.addEventListener("load", () => img.parentNode?.classList.toggle("wide", img.naturalWidth > img.naturalHeight));  // long videos are 16:9
  observer.observe(img);
  return img;
}

/* ---------- what is waiting for whom ---------- */

// An answer counts only for the version it was given for.
function answer(video, part) {
  const given = reviews.get(video.id)?.value[part];
  const version = video[part]?.version;
  return given && given.version === version ? given : {};
}

function stageOf(video) {
  const own = reviews.get(video.id)?.value.stage;
  return own && own.at > video.stageAt ? own.id : video.stage;
}

function stateOf(video) {
  const stage = stageOf(video);
  if (stage === "idea" && video.idea) return { stage, waiting: false, text: "Claude writes the first draft" };
  if (stage === "script" && !video.script) return { stage, waiting: false, text: "Claude writes the script" };
  const part = { script: "script", frames: "frames", check: "video" }[stage];
  if (!part || !video[part]) return { stage, waiting: false, text: STAGES[stageIndex(stage)][1] };
  const { status } = answer(video, part);
  if (status === "approved") return { stage, waiting: false, text: "Approved, Claude is next" };
  if (status === "changes") return { stage, waiting: false, text: "Changes sent, Claude is next" };
  return { stage, waiting: true, part, text: { script: "Read the script", frames: "Check the first frames", video: "Watch the finished video" }[part] };
}

function picker(label, options, value, onchange) {
  const select = h("select", { "aria-label": label, onchange: () => onchange(select.value) }, options.map(([id, name]) => h("option", { value: id }, name)));
  select.value = value;
  return h("span", { class: "picker" }, select, icon("down"));
}

function statePicker(video, onChange) {
  return picker(`State of ${video.title}`, STAGES, stageOf(video), (id) => {
    const stage = { id, at: new Date().toISOString() };
    reviews.get(video.id).change(`${video.id}: moved to ${id}`, (value) => { value.stage = stage; });
    onChange?.();
  });
}

// Instagram is where finished videos are tested. His verdict, not a number.
const instagramOf = (video) => reviews.get(video.id)?.value.instagram?.result ?? "";
function instagramPicker(video, onChange) {
  if (!finished(video)) return null;
  const show = (result) => { node.dataset.result = result; };
  const now = instagramOf(video);
  const node = picker(`Instagram test of ${video.title}`, INSTAGRAM, now, (result) => {
    const instagram = { result, at: new Date().toISOString() };
    reviews.get(video.id).change(`${video.id}: Instagram ${result || "not tested"}`, (value) => { if (result) value.instagram = instagram; else delete value.instagram; });
    show(result);
    onChange?.();
  });
  show(now);
  return node;
}

/* ---------- login ---------- */

function showPage(...content) {
  app.replaceChildren(h("div", { class: drawn === view ? "" : "enter" }, ...content));
  drawn = view;
}

function showLogin(message = "") {
  const input = h("input", { id: "key", type: "password", autocomplete: "current-password", required: true, spellcheck: "false" });
  const error = h("p", { class: "error", role: "alert" }, message);
  const button = h("button", { class: "main", type: "submit" }, "Log in");
  const form = h("form", {
    class: "card",
    onsubmit: async (event) => {
      event.preventDefault();
      button.disabled = true;
      error.textContent = "";
      try {
        await store.login(input.value);
        await start();
      } catch (problem) {
        if (!form.isConnected) return showLogin(problem.message);
        error.textContent = problem.message;
        button.disabled = false;
      }
    },
  }, h("label", { for: "key" }, "Access key"), input, error, button);
  showPage(h("div", { class: "login" },
    h("h1", {}, "Video studio"),
    form,
    h("div", { class: "card" },
      h("p", { class: "label" }, "No key on this device yet"),
      h("ol", {},
        h("li", {}, h("span", {}, h("a", { href: KEY_LINK, target: "_blank", rel: "noopener" }, "Open the key page on GitHub"), ".")),
        h("li", {}, h("span", {}, "Under Repository access, choose ", h("b", {}, "Only select repositories"), ", then ", h("b", {}, "video-studio"), ".")),
        h("li", {}, h("span", {}, "Press ", h("b", {}, "Generate token"), ", copy the key and paste it here. Your browser can save it like a password.")),
      )),
  ));
}

async function logout(event) {
  const button = event.currentTarget;
  await flushAll();
  if (unsaved().length && !button.dataset.sure) {
    button.dataset.sure = "1";
    button.classList.remove("icon");
    button.replaceChildren("Log out and lose unsaved changes");
    return;
  }
  await store.logout();
  Object.keys(localStorage).filter((name) => name.startsWith(DRAFT)).forEach((name) => localStorage.removeItem(name));
  loaded = null;
  videos = null;
  ideas = null;
  youtube = null;
  posts = null;
  reviews.clear();
  view++;
  if (toast.matches(":popover-open")) toast.hidePopover();
  showLogin();
}

/* ---------- overview ---------- */

const details = (video) => [video.label, video.seconds && clock(video.seconds)].filter(Boolean).join(" \u00b7 ");
const thumb = (video) => h("div", { class: "thumb" }, privateImage(video.thumbSha, ""));

// Draws the overview again after a choice and puts the focus back on the same menu.
const redrawOverview = (place, video, index) => () => {
  showOverview();
  document.querySelectorAll(`.${place}[data-video="${video.id}"] select`)[index]?.focus({ preventScroll: true });
};

// The first video that waits for an answer gets the one solid block of the page.
function waitingTile(video, hero) {
  const { part, text } = stateOf(video);
  return h("div", { class: `tile card${hero ? " hero" : ""}${instagramOf(video) === "bad" ? " failed" : ""}`, "data-video": video.id },
    h("div", {},
      h("p", { class: "label" }, hero ? details(video) : text),
      h("a", { class: "name", href: link(`${video.id}/${part}`) }, video.title),
      h("p", { class: "foot" }, hero ? [text, icon("next")] : details(video)),
      h("div", { class: "plain" }, instagramPicker(video, redrawOverview("tile", video, 0)))),
    thumb(video));
}

const countTile = (label, count, unit) => h("div", { class: "tile card half" },
  h("div", {}, h("p", { class: "label" }, label), h("p", { class: "figure" }, String(count)), h("p", { class: "foot" }, unit)));

function videoRow(video) {
  const { stage, text } = stateOf(video);
  const now = stageIndex(stage);
  const tab = { idea: video.idea && "idea", frames: "frames", check: "video", ready: "post", posted: "video" }[stage] ?? "script";
  return h("li", { class: `row${instagramOf(video) === "bad" ? " failed" : ""}`, "data-video": video.id },
    thumb(video),
    h("div", {}, h("a", { class: "name", href: link(`${video.id}/${tab}`) }, video.title), h("p", { class: "label" }, details(video))),
    h("div", { class: "state" },
      h("div", { class: "track", "aria-hidden": "true" }, STAGES.map((_, index) => h("i", { class: index <= now ? "done" : "" }))),
      h("div", { class: "pickers plain" }, statePicker(video, redrawOverview("row", video, 0)), instagramPicker(video, redrawOverview("row", video, 1))),
      text !== STAGES[now][1] && h("p", { class: "label" }, text)));
}

const backLink = () => h("a", { class: "back", href: link() }, icon("back"), channels.length > 1 ? `All videos of ${channel.name}` : "All videos");

const channelTabs = () => channels.length > 1 && h("nav", { class: "segments channels", "aria-label": "Channels" }, channels.map((entry, index) =>
  h("a", { href: index ? `#/@${entry.id}` : "#/", "aria-current": entry === channel ? "page" : null }, entry.name)));

function greeting() {
  const hour = new Date().getHours();
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

function showOverview() {
  const waiting = [];
  const groups = { "In progress": [], "Ready to post": [], Posted: [] };
  for (const video of videos) {
    const { stage, waiting: mine } = stateOf(video);
    if (mine) waiting.push(video);
    groups[stage === "posted" ? "Posted" : stage === "ready" ? "Ready to post" : "In progress"].push(video);
  }
  const first = !sessionStorage.getItem("studio.seen");
  sessionStorage.setItem("studio.seen", "1");
  const tiles = h("div", { class: `tiles${first ? " first" : ""}${waiting.length % 2 ? " roomy" : ""}` },
    waiting.map((video, index) => waitingTile(video, index === 0)),
    countTile("Ready to post", groups["Ready to post"].length, groups["Ready to post"].length === 1 ? "video" : "videos"),
    countTile("Posted", groups.Posted.length, groups.Posted.length === 1 ? "video" : "videos"));
  showPage(
    h("header", { class: "top" },
      h("div", {}, h("h1", {}, greeting()), h("p", { class: "label" }, waiting.length ? `${plural(waiting.length, "video")} waiting for you` : "Nothing is waiting for you")),
      h("a", { class: "button outline add", href: link("new"), "aria-label": "New video" }, icon("plus"), h("span", {}, "New video")),
      iconButton("logout", "Log out", { onclick: logout })),
    channelTabs(),
    tiles,
    worksLink(),
    numbersSection(),
    Object.entries(groups).filter(([, list]) => list.length).map(([name, list]) => h("section", {},
      h("h2", {}, name), h("ul", { class: "rows card" }, list.map(videoRow)))),
    !videos.length && h("p", { class: "empty" }, "Videos appear here once Claude adds them."));
}

/* ---------- new video ---------- */

const draftKey = () => (channel === channels[0] ? DRAFT : `${DRAFT}.${channel.id}`);
const ideaTitle = ({ title, text }) => title || (text.length > 60 ? `${text.slice(0, 60).replace(/\s+\S*$/, "")}\u2026` : text);
const ideaVideo = (idea) => ({ id: idea.id, label: `Idea of ${day(idea.at)}`, title: ideaTitle(idea), stage: "idea", stageAt: idea.at, idea });

function showNew() {
  const draft = JSON.parse(localStorage.getItem(draftKey()) ?? "{}");
  const text = h("textarea", { id: "idea", rows: "8", required: true, value: draft.text ?? "", placeholder: "What happens, who is it about, what is the twist? One sentence is enough." });
  const title = h("input", { id: "title", maxlength: "80", autocomplete: "off", value: draft.title ?? "" });
  const send = h("button", { class: "main", type: "submit" }, "Send idea");
  const update = () => {
    send.disabled = !text.value.trim();
    localStorage.setItem(draftKey(), JSON.stringify({ text: text.value, title: title.value }));
    grow(text);
  };
  text.addEventListener("input", update);
  title.addEventListener("input", update);
  showPage(
    backLink(),
    h("header", { class: "top" }, h("div", {}, h("h1", {}, "New video"), h("p", { class: "label" }, "Claude starts on it within a few minutes. The script draft then appears here."))),
    h("form", {
      class: "new card",
      onsubmit: async (event) => {
        event.preventDefault();
        send.disabled = true;
        const draftName = draftKey();
        const at = new Date().toISOString();
        const idea = { id: `idea-${Date.now().toString(36)}`, at, text: text.value.trim(), ...(title.value.trim() && { title: title.value.trim() }) };
        ideas.change("new idea", (value) => { value.ideas = [...(value.ideas ?? []), idea]; });
        videos.unshift(ideaVideo(idea));
        reviews.set(idea.id, new store.Doc(videoPath(idea.id, "review.json"), {}, showStatus));
        localStorage.removeItem(draftName);
        const page = link(`${idea.id}/idea`);
        await ideas.flush().catch(() => {});
        location.hash = page;
      },
    },
    h("label", { for: "idea" }, "Your idea"), text,
    h("label", { for: "title" }, "Title, if you have one"), title,
    send));
  update();
  text.focus({ preventScroll: true });
}

// What he sent. It can still be changed until the first draft exists.
async function ideaPage(video) {
  const { idea } = video;
  const text = h("textarea", { id: "idea", rows: "4", value: idea.text });
  text.readOnly = Boolean(video.script);
  text.addEventListener("input", () => {
    const now = text.value.trim();
    grow(text);
    if (!now) return;
    idea.text = now;
    video.title = video.script ? video.title : ideaTitle(idea);
    ideas.change("idea changed", (value) => { const own = value.ideas?.find(({ id }) => id === idea.id); if (own) own.text = now; });
  });
  requestAnimationFrame(() => grow(text));
  const remove = h("button", { class: "danger outline", type: "button", onclick: async () => {
    if (!remove.dataset.sure) {
      remove.dataset.sure = "1";
      remove.textContent = "Delete for good";
      return;
    }
    ideas.change("idea deleted", (value) => { value.ideas = (value.ideas ?? []).filter(({ id }) => id !== idea.id); });
    videos = videos.filter((entry) => entry !== video);
    location.hash = link();
  } }, "Delete idea");
  return [h("div", { class: "new card" },
    h("label", { for: "idea" }, video.script ? "Your idea" : "Your idea, Claude writes the first draft"), text,
    !video.script && remove)];
}

/* ---------- one video ---------- */

async function showVideo(video, tab, mine) {
  const doc = reviews.get(video.id);
  const body = h("div", {}, h("p", { class: "empty" }, "Loading…"));
  const tabs = tabsOf(video);

  showPage(
    backLink(),
    h("header", { class: "top" }, h("div", {}, h("h1", {}, video.title), h("p", { class: "label" }, details(video)))),
    h("div", { class: "tools" },
      h("nav", { class: "segments", "aria-label": "Parts of this video" }, tabs.map(([id, name]) =>
        h("a", { href: link(`${video.id}/${id}`), "aria-current": id === tab ? "page" : null }, name))),
      h("div", { class: "pickstate" }, h("span", { class: "label", "aria-hidden": "true" }, "State"), statePicker(video), instagramPicker(video))),
    body);
  const page = { idea: ideaPage, script: scriptPage, frames: framesPage, video: videoPage, post: postPage, numbers: numbersPage }[tab];
  try {
    const content = await page(video, doc);
    if (mine !== view) return;
    body.replaceChildren(...content);
    // outside the page animation, which would otherwise move the fixed bar
    app.append(...body.querySelectorAll(".decide"));
  } catch (error) {
    if (mine === view) body.replaceChildren(h("p", { class: "empty error" }, error.message));
  }
}

// Changes one part of the answers. Answers for an older version are replaced.
function edit(doc, video, part, message, step) {
  const { version } = video[part];
  doc.change(`${video.id}: ${message}`, (value) => {
    if (value[part]?.version !== version) value[part] = { version };
    step(value[part]);
  });
}

// The bar at the bottom: approve, send changes, or take the answer back.
function decisionBar({ video, doc, part, name, summary, changes, onAnswer }) {
  const bar = h("div", { class: "decide" });
  const give = async (status) => {
    const at = new Date().toISOString();
    const message = status === "approved" ? `${name} approved` : status === "changes" ? `changes for the ${name}` : `${name} reopened`;
    edit(doc, video, part, message, (value) => {
      if (status) Object.assign(value, { status, at });
      else { delete value.status; delete value.at; }
    });
    draw();
    onAnswer?.();
    await doc.flush().catch(() => {});
  };
  function draw() {
    const { status, at } = answer(video, part);
    if (status) {
      bar.replaceChildren(
        h("p", {}, icon("check"), (status === "approved" ? "Approved" : "Changes sent") + (at ? ` on ${day(at)}` : "")),
        h("button", { type: "button", class: "outline", onclick: () => give(null) }, "Reopen"));
      return;
    }
    const open = changes();
    bar.replaceChildren(
      h("p", {}, summary()),
      open
        ? h("button", { class: "main", type: "button", onclick: () => give("changes") }, `Send ${plural(open, "change")}`)
        : h("button", { class: "main", type: "button", onclick: () => give("approved") }, `Approve ${name}`));
  }
  draw();
  return { bar, draw };
}

/* ---------- script ---------- */

async function scriptPage(video, doc) {
  if (!video.script) return [h("p", { class: "empty" }, "No script yet.")];
  const script = await store.readJson(videoPath(video.id, "script.json"));
  const given = () => answer(video, "script");
  const locked = () => Boolean(given().status);
  const textOf = (line) => given().lines?.[line.id]?.text ?? line.text;
  const list = h("ol", { class: "lines card" });
  const info = h("p", { class: "info label" });

  const setLine = (line, field, value) => edit(doc, video, "script", `script line ${line.id}`, (part) => {
    const lines = (part.lines ??= {});
    const entry = (lines[line.id] ??= {});
    if (value === null) delete entry[field];
    else entry[field] = value;
    if (!Object.keys(entry).length) delete lines[line.id];
  });

  const refresh = () => {
    const count = script.lines.reduce((sum, line) => sum + words(textOf(line)), 0);
    info.textContent = `${plural(script.lines.length, "line")}, ${count} words, about ${clock(count * script.secondsPerWord)}.`;
    decision.draw();
  };

  function row(line, number) {
    const node = h("li", { class: "line" });
    const text = h("textarea", { class: "text", rows: "1", "aria-label": `Line ${number}`, value: textOf(line) });
    const was = h("div", { class: "was" }, h("s", {}, line.text),
      iconButton("undo", `Undo line ${number}`, { onclick: () => { text.value = line.text; changed(); } }));
    const note = h("textarea", { class: "note", rows: "1", placeholder: "What should change?", "aria-label": `Note for line ${number}`, value: given().lines?.[line.id]?.note ?? "" });
    const noteButton = iconButton("note", `Add a note to line ${number}`, { onclick: () => { note.hidden = false; noteButton.hidden = true; note.focus(); } });

    const update = () => {
      const isChanged = textOf(line) !== line.text;
      node.classList.toggle("changed", isChanged);
      was.hidden = !isChanged;
      was.lastChild.hidden = locked();
      text.readOnly = note.readOnly = locked();
      note.hidden = !note.value && document.activeElement !== note;
      noteButton.hidden = !note.hidden || locked();
      grow(text);
      grow(note);
    };
    const changed = () => {
      const value = text.value.replace(/\s*\n\s*/g, " ").trim();
      setLine(line, "text", value === line.text || !value ? null : value);
      update();
      refresh();
    };
    text.addEventListener("input", changed);
    text.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); text.blur(); } });
    text.addEventListener("blur", () => { text.value = textOf(line); update(); });
    note.addEventListener("input", () => { setLine(line, "note", note.value.trim() || null); grow(note); refresh(); });
    note.addEventListener("blur", update);
    node.append(h("span", { class: "n label" }, String(number)), text, noteButton, was, note);
    node.update = update;
    return node;
  }

  const entries = () => Object.values(given().lines ?? {});
  const decision = decisionBar({
    video, doc, part: "script", name: "script",
    changes: () => entries().filter((entry) => entry.note).length && entries().length,
    summary: () => {
      const rewritten = entries().filter((entry) => entry.text).length;
      const notes = entries().filter((entry) => entry.note).length;
      return [rewritten && `${plural(rewritten, "line")} rewritten`, notes && plural(notes, "note")].filter(Boolean).join(", ") || "Click a line to rewrite it";
    },
    onAnswer: () => list.childNodes.forEach((node) => node.update()),
  });
  list.append(...script.lines.map((line, index) => row(line, index + 1)));
  requestAnimationFrame(() => list.childNodes.forEach((node) => node.update()));
  refresh();
  return [info, list, decision.bar];
}

/* ---------- first frames ---------- */

async function framesPage(video, doc) {
  if (!video.frames) return [h("p", { class: "empty" }, "No first frames here yet.")];
  const [{ shots, wide }, files] = await Promise.all([
    store.readJson(videoPath(video.id, "frames.json")),
    store.listFolder(videoPath(video.id, "frames")),
  ]);
  const given = () => answer(video, "frames");
  const locked = () => Boolean(given().status);
  const shotOf = (shot) => given().shots?.[shot.id] ?? {};
  const set = (shot, value) => edit(doc, video, "frames", `frame ${shot.id}`, (part) => {
    const all = (part.shots ??= {});
    if (value) all[shot.id] = value;
    else delete all[shot.id];
  });

  // The same two buttons and note sit under every small picture and in the big view.
  function controls(shot, onChange) {
    const ok = h("button", { class: "ok", type: "button", onclick: () => pick("ok") }, icon("check"), "OK");
    const change = h("button", { class: "change", type: "button", onclick: () => { pick("change"); if (!note.hidden) note.focus(); } }, "Change");
    const note = h("textarea", { class: "note", rows: "2", placeholder: "What should change?", "aria-label": `Note for shot ${shot.id}` });
    note.addEventListener("input", () => { set(shot, { status: "change", note: note.value.trim() }); grow(note); onChange(); });
    const pick = (status) => {
      const now = shotOf(shot);
      set(shot, now.status === status ? null : { status, ...(status === "change" && { note: now.note ?? "" }) });
      onChange();
    };
    const update = () => {
      const { status, note: text = "" } = shotOf(shot);
      ok.setAttribute("aria-pressed", status === "ok");
      change.setAttribute("aria-pressed", status === "change");
      ok.disabled = change.disabled = locked();
      note.readOnly = locked();
      note.hidden = status !== "change";
      if (document.activeElement !== note) note.value = text;
    };
    update();
    return { choice: h("div", { class: "choice" }, ok, change), note, update, pick };
  }

  const tiles = shots.map((shot, index) => {
    const control = controls(shot, () => { tile.update(); decision.draw(); });
    const tile = h("li", { class: "frame card" },
      h("button", { class: "pic", type: "button", "aria-label": `Open shot ${shot.id}`, onclick: () => openBig(index) },
        privateImage(files.get(shot.file), `Shot ${shot.id}`)),
      h("p", { class: "said" }, h("span", {}, String(shot.id)), shot.text),
      control.note, control.choice);
    tile.update = () => { control.update(); };
    tile.update();
    return tile;
  });

  const dialog = h("dialog", { tabindex: "-1", "aria-label": "First frame", onclose: () => dialog.replaceChildren() });
  let current = 0;
  let pickCurrent = null;
  function openBig(index) {
    current = index;
    const shot = shots[index];
    const img = h("img", { alt: `Shot ${shot.id}` });
    fill(img, files.get(shot.file));
    const next = shots[index + 1];
    if (next) store.picture(files.get(next.file)).catch(() => {});
    const control = controls(shot, () => { control.update(); tiles[index].update(); decision.draw(); });
    pickCurrent = control.pick;
    dialog.replaceChildren(h("div", { class: "big" },
      img,
      iconButton("close", "Close", { class: "icon close", onclick: () => dialog.close() }),
      h("div", { class: "under" },
        h("p", {}, h("span", { class: "label" }, `${shot.id} of ${shots.length}`), shot.text),
        control.note,
        h("div", { class: "steps" },
          iconButton("back", "Previous frame", { disabled: index === 0, onclick: () => openBig(index - 1) }),
          control.choice,
          iconButton("next", "Next frame", { disabled: !next, onclick: () => openBig(index + 1) })),
        h("p", { class: "keys" }, h("span", {}, h("kbd", {}, "\u2190"), " ", h("kbd", {}, "\u2192"), " move"), h("span", {}, h("kbd", {}, "O"), " OK and next")))));
    if (!dialog.open) dialog.showModal();
    dialog.focus();  // the button that was pressed is gone, and the keys need a target
  }
  dialog.addEventListener("keydown", (event) => {
    if (event.target.matches("textarea")) return;
    if (event.key === "ArrowRight" && current < shots.length - 1) openBig(current + 1);
    if (event.key === "ArrowLeft" && current > 0) openBig(current - 1);
    if (event.key.toLowerCase() === "o" && !event.ctrlKey && !event.metaKey && !locked()) {
      if (shotOf(shots[current]).status !== "ok") pickCurrent("ok");
      if (current < shots.length - 1) openBig(current + 1);
    }
  });

  const count = (status) => shots.filter((shot) => shotOf(shot).status === status).length;
  const decision = decisionBar({
    video, doc, part: "frames", name: "all frames",
    changes: () => count("change"),
    summary: () => `${count("ok")} of ${shots.length} OK${count("change") ? `, ${count("change")} to change` : ""}`,
    onAnswer: () => tiles.forEach((tile) => tile.update()),
  });
  return [h("ul", { class: wide ? "frames wide" : "frames" }, tiles), dialog, decision.bar];
}

/* ---------- finished video ---------- */

const watchLink = (video) => video.video?.url && h("a", { class: "button outline", href: video.video.url, target: "_blank", rel: "noopener" }, "Watch the video");
const fileField = (file) => file && h("div", { class: "field" }, h("p", { class: "label" }, "Video file on your PC"), copyButton("Copy the file path", () => file), h("p", { class: "path" }, file));

async function videoPage(video, doc) {
  if (!video.video) return [h("p", { class: "empty" }, "The video is not finished yet.")];
  const given = () => answer(video, "video");
  const note = h("textarea", { class: "note", rows: "3", id: "video-note", value: given().note ?? "" });
  note.addEventListener("input", () => {
    const text = note.value.trim();
    edit(doc, video, "video", "note for the video", (part) => { if (text) part.note = text; else delete part.note; });
    grow(note);
    decision.draw();
  });
  const lock = () => { note.readOnly = Boolean(given().status); };
  const decision = decisionBar({
    video, doc, part: "video", name: "video",
    changes: () => (given().note ? 1 : 0),
    summary: () => (given().note ? "1 note" : "Watch it, then decide"),
    onAnswer: lock,
  });
  lock();
  return [h("div", { class: "final" },
    h("div", { class: "poster" }, privateImage(video.thumbSha, `Thumbnail of ${video.title}`)),
    h("div", { class: "card" },
      h("p", { class: "label" }, "Finished video"),
      h("p", { class: "figure" }, clock(video.seconds)),
      watchLink(video) || fileField(video.video.file),  // some videos stay on his PC
      h("label", { for: "video-note" }, "What should change?"),
      note)), decision.bar];
}

/* ---------- everything needed to post it ---------- */

function copyButton(label, text) {
  const name = h("span", {}, "Copy");
  let timer = 0;
  return h("button", { type: "button", class: "outline copy", "aria-label": label, onclick: async () => {
    try {
      await navigator.clipboard.writeText(text());
      name.textContent = "Copied";
    } catch {
      name.textContent = "Not allowed";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { name.textContent = "Copy"; }, 1600);
  } }, name);
}

// Phones get the share sheet, which can save to Photos. Everything else gets a download.
function saveButton(sha, name) {
  const type = "image/jpeg";
  const button = h("button", { type: "button", class: "outline", disabled: true }, "Save thumbnail");
  store.file(sha, type).then((blob) => {
    const file = new File([blob], name, { type });
    const share = matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] });
    button.disabled = false;
    button.addEventListener("click", () => {
      if (share) return navigator.share({ files: [file] }).catch(() => {});
      const url = URL.createObjectURL(file);
      h("a", { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  }, () => { button.textContent = "Thumbnail could not be loaded"; });
  return button;
}

async function postPage(video) {
  const own = channel;
  const [doc, files] = await Promise.all([posts ?? store.Doc.load(inFolder("posts.json"), { videos: {} }, showStatus), store.listFolder(inFolder("posts"))]);
  if (channel !== own) return [];  // he has moved on to another channel
  posts ??= doc;
  const kit = posts.value.videos[video.id];
  if (!kit) return [h("p", { class: "empty" }, "Claude writes the title and description once the video is finished.")];
  const picture = files.get(`${video.id}.jpg`);
  const field = (name, label, max) => {
    const area = h("textarea", { id: `post-${name}`, rows: "1", maxlength: max, value: kit[name] });
    area.addEventListener("input", () => {
      if (name === "title") area.value = area.value.replace(/\n/g, " ");
      const now = area.value;
      grow(area);
      posts.change(`${video.id}: ${label.toLowerCase()} changed`, (value) => { (value.videos[video.id] ??= {})[name] = now; });
    });
    requestAnimationFrame(() => grow(area));
    return { area, node: h("div", { class: "field" }, h("label", { for: `post-${name}` }, label), copyButton(`Copy ${label.toLowerCase()}`, () => area.value), area) };
  };
  const title = field("title", "Title", 100);  // YouTube allows 100 characters
  const description = field("description", "Description", 5000);
  const comment = field("comment", "Comment to pin", 1000);
  return [h("div", { class: "final" },
    h("div", { class: "side" },
      h("div", { class: "poster" }, privateImage(video.thumbSha, `Thumbnail of ${video.title}`)),
      picture && saveButton(picture, `${video.id}.jpg`)),
    h("div", { class: "card kit" },
      kit.note && h("p", { class: "hint" }, kit.note),
      title.node, description.node, comment.node,
      h("div", { class: "field" }, h("p", { class: "label" }, "Title and description in one, for Instagram and TikTok"), copyButton("Copy title and description", () => `${title.area.value}\n\n${description.area.value}`)),
      fileField(kit.file),
      watchLink(video)))];
}

/* ---------- what works ---------- */

const GROUPS = [["good", "Worked"], ["bad", "Failed"], ["", "Not tested"]];
const shortName = (video) => video.label.replace("Episode", "Ep");
const testedCount = (result) => videos.filter((video) => finished(video) && instagramOf(video) === result).length;
const testedText = () => `${testedCount("good")} worked on Insta, ${testedCount("bad")} failed`;

function worksLink() {
  if (!testedCount("good") && !testedCount("bad")) return null;
  return h("a", { class: "card install link", href: link("works") }, h("span", {}, h("b", {}, "What works"), h("span", { class: "label" }, testedText())), icon("next"));
}

// Where most viewers leave within 5 seconds. The first 10 seconds are left out, because every video loses most people there.
function biggestLoss(retention) {
  const end = retention[retention.length - 1][0];
  let worst = { size: 0 };
  for (let from = 10; from + 5 <= end - 3; from++) {
    const size = numbers.valueAt(retention, from) - numbers.valueAt(retention, from + 5);
    if (size > worst.size) worst = { from, size };
  }
  return worst.size ? worst : null;
}

function worksCard(video, opening, sha) {
  const data = numbersOf(video);
  const retention = data?.retention;
  const loss = retention && biggestLoss(retention);
  const cell = (label, value) => h("div", {}, h("dt", {}, label), h("dd", {}, value));
  return h("li", { class: `card proof${instagramOf(video) === "bad" ? " failed" : ""}` },
    h("div", { class: "thumb" }, privateImage(sha ?? video.thumbSha, "")),
    h("div", {},
      h("p", { class: "label" }, details(video)),
      h("a", { class: "name", href: link(`${video.id}/${data ? "numbers" : "video"}`) }, opening ? `\u201c${opening}\u201d` : video.title),
      data
        ? h("dl", {},
          cell("Stayed", percent(stayedOf(data), 0)), cell("Watched", percent(watchedOf(data), 0)),
          retention && cell("Still there at 0:10", percent(numbers.valueAt(retention, 10), 0)),
          loss && cell("Biggest loss after that", `${points(Math.round(loss.size))} pts, ${clock(loss.from)} to ${clock(loss.from + 5)}`))
        : h("p", { class: "label" }, "Not on YouTube yet")));
}

function curvesCard() {
  const measured = videos.map((video) => ({ video, retention: numbersOf(video)?.retention })).filter(({ retention }) => retention);
  if (!measured.length) return null;
  const kinds = { good: "worked", bad: "missed", "": "untested" };
  const series = measured.map(({ video, retention }) => ({ name: shortName(video), kind: kinds[instagramOf(video)], points: retention }));
  const longest = Math.max(...measured.map(({ retention }) => retention[retention.length - 1][0]));
  const place = h("div", {});
  const buttons = [["First 30 seconds", 30], ["Whole video", longest]].map(([name, until]) => h("button", { type: "button", onclick: () => draw(until) }, name));
  const draw = (until) => {
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String((index === 0) === (until === 30))));
    const step = until === 30 ? 5 : 30;
    place.replaceChildren(numbers.lines({ series, until, label: `Share of viewers still watching, one line per video: ${series.map(({ name }) => name).join(", ")}`,
      formatX: clock, formatY: (value) => percent(value, 0), marksX: Array.from({ length: Math.floor(until / step) + 1 }, (_, index) => index * step) }));
  };
  draw(30);
  return h("section", { class: "card plot" },
    h("div", { class: "plothead" },
      h("div", {}, h("h2", {}, "Still watching"), h("p", { class: "label" }, "From YouTube, up to 2 days after posting. Above 100% means watched again.")),
      h("div", { class: "segments" }, buttons)),
    place,
    h("p", { class: "legend label" }, GROUPS.filter(([id]) => series.some(({ kind }) => kind === kinds[id])).map(([id, name]) => h("span", {}, h("i", { class: kinds[id], "aria-hidden": "true" }), id ? `${name} on Insta` : name))));
}

async function showWorks(mine) {
  const body = h("div", { class: "works" }, h("p", { class: "empty" }, "Loading\u2026"));
  showPage(
    backLink(),
    h("header", { class: "top" }, h("div", {}, h("h1", {}, "What works"), h("p", { class: "label" }, testedText()))),
    body);
  try {
    const [works, frames] = await Promise.all([store.readJson(inFolder("works.json"), {}), store.listFolder(inFolder("hooks"))]);
    if (mine !== view) return;
    const list = videos.filter(finished);
    const tested = Object.keys(works.rated ?? {}).length;
    body.replaceChildren(...[
      works.notes && h("section", { class: "card notes" },
        h("h2", {}, "What the good ones have in common"),
        h("ul", {}, works.notes.map(({ title, text }) => h("li", {}, h("b", {}, title), h("p", {}, text)))),
        works.next && h("p", { class: "hint" }, h("b", {}, "For the next script: "), works.next),
        h("p", { class: "label" }, `Written by Claude on ${day(works.at)} from ${plural(tested, "tested video")}. Too few to prove anything, so read them as hints.`)),
      curvesCard(),
      h("div", { class: "groups" }, GROUPS.map(([id, name]) => {
        const group = list.filter((video) => instagramOf(video) === id);
        return group.length > 0 && h("section", { class: id ? "" : "wide" }, h("h2", {}, name), h("ul", {}, group.map((video) => worksCard(video, works.openings?.[video.id], frames.get(`${video.id}.webp`)))));
      }).filter(Boolean)),
    ].filter(Boolean));
  } catch (error) {
    if (mine === view) body.replaceChildren(h("p", { class: "empty error" }, error.message));
  }
}

/* ---------- numbers from YouTube ---------- */

// older numbers are read again while the page is open
const FRESH = 30 * 60000;
const FRESH_LIVE = 10 * 60000;
const DAY = 86400000;
const TRACKED = ["views", "engagedViews", "stayed", "averagePercent", "averageSeconds", "likes", "comments", "shares", "subscribers"];
const GOALS = { stayed: 80, watched: 70 };
const EXTENSION = "https://github.com/Gjoerk/gjoerk.github.io/tree/main/studio-extension#readme";
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const short = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const percent = (value, digits = 1) => (value === undefined ? "\u2013" : `${Number(value.toFixed(digits))}%`);
const points = (value) => String(Number(value.toFixed(1)));  // difference between two percentages
const count = (value) => (value === undefined ? "\u2013" : whole.format(value));
const moment = (seconds, exact) => new Date(seconds * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", ...(exact && { hour: "2-digit", minute: "2-digit" }) });

const uploadsOf = (video) => Object.entries(youtube?.value.links ?? {}).filter(([, id]) => id === video.id).map(([upload]) => youtube.value.videos?.[upload]).filter(Boolean);
const numbersOf = (video) => uploadsOf(video).sort((a, b) => b.published - a.published)[0];
const stayedOf = ({ stayed }) => (stayed === undefined ? undefined : stayed * 100);
const watchedOf = (data) => data.averagePercent ?? (data.averageSeconds && data.seconds ? (data.averageSeconds / data.seconds) * 100 : undefined);

// Earlier readings, so that changes can be shown: about one an hour for three days, then one a day.
function remember(data) {
  const history = data.history ?? [];
  const now = Date.parse(data.at);
  const last = history[history.length - 1];
  if (last && now - Date.parse(last.at) < 55 * 60000) return history;
  const kept = history.filter(({ at }, index) => now - Date.parse(at) < 3 * DAY || at.slice(0, 10) !== history[index - 1]?.at.slice(0, 10));
  return [...kept, Object.fromEntries(["at", ...TRACKED].filter((name) => data[name] !== undefined).map((name) => [name, data[name]]))];
}

// The reading to compare with: the one closest to 24 hours earlier.
function earlier({ at, history = [] }) {
  const now = Date.parse(at);
  const distance = (entry) => Math.abs(now - Date.parse(entry.at) - DAY);
  return history.filter((entry) => now - Date.parse(entry.at) > 5 * 60000).sort((a, b) => distance(a) - distance(b))[0];
}

const hourOf = (time) => new Date(time).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
function since(before, at) {
  const age = Date.parse(at) - Date.parse(before.at);
  if (Math.abs(age - DAY) < DAY / 6) return "in 24 hours";
  const sameDay = new Date(before.at).toDateString() === new Date().toDateString();
  return `since ${sameDay ? "" : `${day(before.at)}, `}${hourOf(before.at)}`;
}

// An arrow with the difference. `write` turns the size of the difference into text.
function change(now, before, write = count, after = "") {
  if (now === undefined || before === undefined) return null;
  const size = write(Math.abs(now - before));
  if (!/[1-9]/.test(size)) return h("span", { class: "change-by" }, after ? `No change ${after}` : "\u00b10");
  const up = now > before;
  return h("span", { class: `change-by ${up ? "up" : "down"}` }, icon(up ? "up" : "drop"), h("span", { class: "hidden" }, up ? "up " : "down "), `${size}${after && ` ${after}`}`);
}

/* the last 60 minutes */

function liveNow() {
  const [saved, fresh] = [youtube.value.live, extension?.live];
  return fresh && fresh.at > (saved?.at ?? "") ? fresh : saved;
}

// Views of one video or of all together, and those of the hour before. Studio gives the hour before
// only in full clock hours, so that one is an estimate.
function lastHour(id) {
  const live = liveNow();
  if (!live) return null;
  const add = (lists, length) => Array.from({ length }, (_, index) => lists.reduce((sum, list) => sum + (list?.[index] ?? 0), 0));
  const minutes = add(id ? [live.minutes[id]] : Object.values(live.minutes), 60);
  const hours = add(id ? [live.hours[id]] : Object.values(live.hours), 48);
  const from = live.minutesFrom - 3600;
  const before = hours.reduce((sum, views, index) => {
    const start = live.hoursFrom + index * 3600;
    return sum + views * (Math.max(0, Math.min(start + 3600, from + 3600) - Math.max(start, from)) / 3600);
  }, 0);
  return { from: live.minutesFrom, minutes, views: minutes.reduce((sum, views) => sum + views, 0), before: Math.round(before) };
}

function liveCard(id) {
  const hour = lastHour(id);
  if (!hour) return null;
  const { from, minutes, views, before } = hour;
  const time = (seconds) => hourOf(seconds * 1000);
  return h("section", { class: "card plot live" },
    h("div", {},
      h("h2", {}, "Last 60 minutes"),
      h("p", { class: "figure" }, count(views)),
      h("p", { class: "foot" }, plural(views, "view").replace(/^\d+ /, ""), ` from ${time(from)} to ${time(from + 3600)}`),
      h("p", { class: "foot" }, change(views, before, (size) => `about ${count(size)}`, "vs the hour before"))),
    numbers.chart({ points: minutes.map((value, index) => [from + index * 60, value]), bars: true, height: 160, label: `Views per minute, ${count(views)} in the last 60 minutes`,
      formatX: time, formatY: count, marksX: [10, 30, 50].map((minute) => from + minute * 60) }));
}

// Saves what the extension found, once it is done and only if something is new.
function keepNumbers() {
  if (!youtube || channel !== loaded || !extension || extension.running) return;
  const { live } = extension;
  // Studio's realtime report renews itself all the time, so not every step is saved
  if (live && Date.parse(live.at) - Date.parse(youtube.value.live?.at ?? 0) > 5 * 60000) youtube.change("YouTube numbers", (value) => { value.live = live; });
  const fresh = extension.uploads.filter(({ id, public: visible }) => visible && extension.videos[id] && extension.videos[id].at > (youtube.value.videos?.[id]?.at ?? ""));
  if (!fresh.length) return;
  const found = Object.fromEntries(fresh.map(({ id, title, published, seconds, comments }) => [id, { title, published, seconds, comments, ...extension.videos[id] }]));
  youtube.change("YouTube numbers", (value) => {
    value.videos ??= {};
    for (const [id, data] of Object.entries(found)) value.videos[id] = { ...data, history: remember({ ...data, history: value.videos[id]?.history }) };
  });
}

// The extension keeps the numbers of every channel apart since version 1.2. Before that it mixes them,
// so its numbers count only while there is one channel.
function ofChannel(state) {
  if (!state) return null;
  const nothing = { uploads: [], videos: {}, live: null, updated: 0, error: "", blocked: false };
  if (state.channels) return { version: state.version, running: state.running, progress: state.progress, elsewhere: state.running && state.reading !== channel.youtube, ...nothing, ...state.channels[channel.youtube] };
  if (channels.length > 1 || (state.channel && state.channel !== channel.youtube)) return { ...nothing, outdated: true };
  return state;
}

function received(state) {
  reported = state;
  extension = ofChannel(state);
  keepNumbers();
  redrawNumbers?.();
  askForNumbers();
}

function askForNumbers() {
  if (!youtube || channel !== loaded || !extension || !channel.youtube || extension.outdated || extension.running || document.hidden) return;
  const now = Date.now();
  if (now - Math.max(extension.updated, askedAt) >= FRESH) {
    askedAt = askedLiveAt = now;
    numbers.refresh(channel.youtube);
  } else if (extension.version && !extension.blocked && now - Math.max(Date.parse(extension.live?.at ?? 0), askedLiveAt) >= FRESH_LIVE) {
    askedLiveAt = now;
    numbers.refreshLive(channel.youtube);
  }
}

function freshness() {
  if (extension?.elsewhere) return "Reading another channel";
  if (extension?.running === "live") return "Reading the last 60 minutes";
  if (extension?.running) return extension.progress ? `Reading video ${Math.min(extension.progress.done + 1, extension.progress.total)} of ${extension.progress.total}` : "Opening YouTube Studio";
  const newest = [...Object.values(youtube.value.videos ?? {}), liveNow()].filter(Boolean).map(({ at }) => at).sort().pop();
  if (!newest) return "No numbers yet";
  const date = new Date(newest);
  return `Updated ${date.toDateString() === new Date().toDateString() ? "" : `${day(newest)}, `}${hourOf(date)}`;
}

const refreshButton = () => extension && !extension.outdated && channel.youtube && iconButton("refresh", "Read the numbers again", {
  class: `icon${extension.running ? " busy" : ""}`,
  disabled: Boolean(extension.running),
  onclick: () => { askedAt = askedLiveAt = Date.now(); numbers.refresh(channel.youtube); },
});

// Keeps a part of the page up to date while the extension is reading.
function live(build) {
  let node = build();
  redrawNumbers = () => {
    if (node.contains(document.activeElement) && document.activeElement.matches("select")) return;
    const next = build();
    node.replaceWith(next);
    node = next;
  };
  return node;
}

const problem = () => [
  extension?.error && !extension.running && h("p", { class: "label error" }, extension.error),
  !channel.youtube && h("p", { class: "label" }, "Claude still needs the YouTube address of this channel to show its numbers."),
  extension && (extension.outdated || !extension.version) && h("div", { class: "card install" }, h("p", {}, extension.outdated ? "Several channels need version 1.2 of the extension. No new numbers are saved until then." : "The last 60 minutes need the new version of the extension."), h("a", { class: "button outline", href: EXTENSION, target: "_blank", rel: "noopener" }, "How to update it")),
];

function numberRow(id, data) {
  const video = videos.find((entry) => entry.id === youtube.value.links?.[id]);
  const cell = (label, value, changed) => h("div", {}, h("dt", {}, label), h("dd", {}, value), h("dd", {}, changed));
  const before = earlier(data);
  const hour = lastHour(id);
  const used = new Set(Object.values(youtube.value.links ?? {}));
  const choose = () => {
    const select = h("select", { "aria-label": `Which video is ${data.title}`, onchange: () => {
      youtube.change("YouTube video linked", (value) => { (value.links ??= {})[id] = select.value; });
      showOverview();
    } }, h("option", { value: "" }, "Which video is this?"), videos.filter((entry) => !used.has(entry.id)).map((entry) => h("option", { value: entry.id }, `${entry.label}: ${entry.title}`)));
    return h("span", { class: "picker" }, select, icon("down"));
  };
  return h("li", { class: "row result" },
    video ? thumb(video) : h("div", { class: "thumb" }),
    h("div", {}, video ? h("a", { class: "name", href: link(`${video.id}/numbers`) }, video.title) : h("p", { class: "name" }, data.title),
      video ? h("p", { class: "label" }, `Posted ${moment(data.published)}${before ? `, change ${since(before, data.at)}` : ""}`) : choose()),
    h("dl", {},
      cell("60 min", hour ? count(hour.views) : "\u2013", hour && change(hour.views, hour.before)),
      cell("Views", count(data.views), before && change(data.views, before.views)),
      cell("Stayed", percent(stayedOf(data)), before && change(stayedOf(data), stayedOf(before), points)),
      cell("Watched", percent(watchedOf(data), 0), before && change(watchedOf(data), watchedOf({ seconds: data.seconds, ...before }), points)),
      cell("Likes", count(data.likes), before && change(data.likes, before.likes))));
}

function numbersSection() {
  return live(() => {
    const list = Object.entries(youtube.value.videos ?? {}).sort(([, a], [, b]) => b.published - a.published);
    return h("section", { class: "youtube" },
      h("div", { class: "head" }, h("h2", {}, "YouTube"), h("p", { class: "label", role: "status" }, freshness()), refreshButton()),
      problem(),
      liveCard(),
      list.length > 0 && h("ul", { class: "rows card" }, list.map(([id, data]) => numberRow(id, data))),
      list.length > 0 && liveNow() && h("p", { class: "label under" }, "60 min is compared with the hour before."),
      !extension && !list.length && h("div", { class: "card install" }, h("p", {}, "The numbers come from a small Chrome extension."), h("a", { class: "button outline", href: EXTENSION, target: "_blank", rel: "noopener" }, "How to install it")));
  });
}

async function numbersPage(video) {
  return [live(() => {
    const data = numbersOf(video);
    const before = earlier(data);
    const then = before && { seconds: data.seconds, ...before };
    const by = (read, write) => then && change(read(data), read(then), write, since(before, data.at));
    const tile = (label, value, changed, foot) => h("div", { class: "card stat" }, h("p", { class: "label" }, label), h("p", { class: "figure" }, value),
      h("p", { class: "foot" }, changed || "\u00a0"), h("p", { class: "foot" }, foot || "\u00a0"));
    const id = Object.keys(youtube.value.videos).find((key) => youtube.value.videos[key] === data);
    const goal = (value, target) => value !== undefined && (value >= target ? [icon("check"), `Goal ${target}%`] : `Goal ${target}%, not yet`);
    const { curve, retention, sources, views } = data;
    const [stayed, watched] = [stayedOf(data), watchedOf(data)];
    const latest = curve?.[curve.length - 1][0];
    // the curve knows the views of 24 hours ago even without an earlier reading
    const lastDay = curve && latest - curve[0][0] > 86400 && change(views, numbers.valueAt(curve, latest - 86400), count, "in 24 hours");
    const end = retention?.[retention.length - 1][0];
    return h("div", { class: "numbers" },
      h("div", { class: "head" }, h("p", { class: "label", role: "status" }, freshness()),
        refreshButton()),
      problem(),
      liveCard(id),
      h("div", { class: "stats" },
        tile("Views", count(views), lastDay || by((from) => from.views), data.engagedViews !== undefined && `${count(data.engagedViews)} engaged`),
        tile("Stayed to watch", percent(stayed), by(stayedOf, (size) => `${points(size)} pts`), goal(stayed, GOALS.stayed)),
        tile("Average watched", percent(watched, 0), by(watchedOf, (size) => `${points(size)} pts`), goal(watched, GOALS.watched)),
        tile("Watch time", data.averageSeconds === undefined ? "\u2013" : clock(data.averageSeconds), by((from) => from.averageSeconds, (size) => `${size} s`), `of ${clock(data.seconds)}`),
        tile("Likes", count(data.likes), by((from) => from.likes), views > 0 && data.likes !== undefined && `${percent((data.likes / views) * 100)} of views`),
        tile("New subscribers", count(data.subscribers), by((from) => from.subscribers), views > 0 && data.subscribers > 0 && `1 per ${count(views / data.subscribers)} views`),
        tile("Comments", count(data.comments), by((from) => from.comments)),
        tile("Shares", count(data.shares), by((from) => from.shares))),
      h("section", { class: "card plot" },
        h("h2", {}, "Still watching"),
        retention
          ? [h("p", { class: "label" }, "Above 100% means that people watched this part again."),
            numbers.chart({ points: retention, label: `Share of viewers still watching, ${percent(retention[0][1], 0)} at the start, ${percent(retention[retention.length - 1][1], 0)} at the end`,
              formatX: clock, formatY: (value) => percent(value, 0), marksX: [0, end / 4, end / 2, (end * 3) / 4, end] }),
            h("dl", {}, [3, 5, 10, 20, 30, 60].filter((second) => second < end - 5).map((second) => [clock(second), numbers.valueAt(retention, second)]).concat([["End", retention[retention.length - 1][1]]])
              .map(([when, value]) => h("div", {}, h("dt", {}, when), h("dd", {}, percent(value, 0)))))]
          : h("p", { class: "label" }, "YouTube shows this up to 2 days after posting.")),
      curve?.length > 1 && h("section", { class: "card plot" },
        h("h2", {}, "Views since posting"),
        numbers.chart({ points: curve, label: `Views since posting, ${count(views)} now`, formatX: moment, formatY: (value) => (value < 10000 ? count(value) : short.format(value)), marksX: [curve[0][0], latest] })),
      sources && h("section", { class: "card plot" },
        h("h2", {}, "Where viewers came from"),
        h("dl", { class: "bars" }, sources.map(({ name, share }) => {
          const bar = h("i", { "aria-hidden": "true" });
          bar.style.width = `${share * 100}%`;
          return h("div", {}, h("dt", {}, name), h("dd", {}, percent(share * 100)), bar);
        }))));
  })];
}

/* ---------- start and navigation ---------- */

// "#/<video>/<tab>" for the first channel, "#/@<channel>/<video>/<tab>" for the others
function address() {
  const parts = location.hash.replace(/^#\/?/, "").split("/");
  const name = parts[0].startsWith("@") ? parts.shift().slice(1) : "";
  return { wanted: channels.find(({ id }) => id === name) ?? channels[0], id: parts[0], tab: parts[1] };
}

// Loads another channel. Answers that could not be saved keep their own channel on screen.
async function enter(wanted, mine) {
  await flushAll();
  if (mine !== view) return false;
  if (unsaved().length) {
    if (loaded) channel = loaded;
    history.replaceState(null, "", link());
    return true;
  }
  channel = wanted;
  showPage(h("p", { class: "empty" }, "Loading\u2026"));
  try {
    await load();
  } catch (error) {
    if (mine === view) showPage(h("p", { class: "empty error" }, error.message), h("button", { type: "button", class: "outline", onclick: route }, "Try again"));
    return false;
  }
  return mine === view;
}

async function route() {
  const mine = ++view;
  redrawNumbers = null;
  const { wanted } = address();
  if (wanted !== loaded && !await enter(wanted, mine)) return;
  const { id, tab } = address();
  const video = videos.find((entry) => entry.id === id);
  flushAll();
  const tabs = video ? tabsOf(video).map(([name]) => name) : [];
  if (video) showVideo(video, tabs.includes(tab) ? tab : tabs[0], mine);
  else if (id === "new") showNew();
  else if (id === "works") showWorks(mine);
  else showOverview();
  window.scrollTo(0, 0);
}

async function load() {
  const own = channel;
  const [list, thumbs, sent, measured] = await Promise.all([
    store.readJson(inFolder("videos.json"), { videos: [] }), store.listFolder(inFolder("thumbs")), store.Doc.load(inFolder("ideas.json"), { ideas: [] }, showStatus), store.Doc.load(inFolder("youtube.json"), {}, showStatus)]);
  const mine = new Map(sent.value.ideas.map((idea) => [idea.id, idea]));
  const known = new Set(list.videos.map(({ id }) => id));
  const all = [...sent.value.ideas.filter(({ id }) => !known.has(id)).map(ideaVideo).reverse(), ...list.videos];
  const answers = await Promise.all(all.map((video) => store.Doc.load(videoPath(video.id, "review.json"), {}, showStatus)));
  if (channel !== own) return;  // he has moved on to another channel
  if (loaded !== own) {
    reviews.clear();
    askedAt = askedLiveAt = 0;
  }
  all.forEach((video, index) => {
    video.thumbSha = thumbs.get(`${video.id}.webp`);
    video.idea = mine.get(video.id);
    reviews.set(video.id, answers[index]);
  });
  ideas = sent;
  youtube = measured;
  posts = null;
  videos = all;
  loaded = own;
  extension = ofChannel(reported);
  keepNumbers();
  loadedAt = Date.now();
}

async function start() {
  showPage(h("p", { class: "empty" }, "Loading…"));
  ({ channels } = await store.readJson("channels.json"));
  channel = address().wanted;
  await load();
  await route();
  numbers.connect(received);
}

// Coming back to the overview shows what Claude added in the meantime.
document.addEventListener("visibilitychange", async () => {
  const onOverview = () => {
    if (!videos || channel !== loaded) return false;
    const { wanted, id } = address();
    return wanted === loaded && !["new", "works"].includes(id) && !videos.some((video) => video.id === id);
  };
  if (document.hidden || !onOverview() || unsaved().length || Date.now() - loadedAt < 60000) return;
  loadedAt = Date.now();
  await load().catch(() => {});
  if (onOverview() && store.hasKey()) showOverview();
});

setInterval(askForNumbers, 60000);

const today = new Date();
document.documentElement.dataset.accent = ACCENTS[Math.floor((today - today.getTimezoneOffset() * 60000) / 86400000) % ACCENTS.length];

window.addEventListener("hashchange", () => { if (videos) route(); });
window.addEventListener("beforeunload", (event) => {
  if (unsaved().length) { flushAll(); event.preventDefault(); }
});

if (store.hasKey()) {
  start().catch((error) => {
    if (error.status === 401 || error.status === 404) showLogin(error.message);
    else showPage(h("p", { class: "empty error" }, error.message), h("button", { type: "button", class: "outline", onclick: () => location.reload() }, "Try again"));
  });
} else showLogin();
