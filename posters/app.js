import * as store from "./store.js?v=3";
import * as render from "./render.js?v=3";
import * as editor from "./editor.js?v=3";
import { offer } from "./control.js?v=3";
import { h, icon, iconButton, say, dialog, lazy } from "./ui.js?v=3";

const app = document.getElementById("app");
const ACCENTS = ["flare", "ember", "solar", "volt", "mint", "aqua", "ultraviolet"];  // same colour of the day as the studio
const KEY_LINK = "https://github.com/settings/personal-access-tokens/new?name=Poster+studio&description=Login+for+gabrielschwarz.com%2Fposters&expires_in=366&contents=write";

/* ---------- log in ---------- */

function showLogin(message = "") {
  document.title = "Poster studio";
  const field = h("input", { type: "password", id: "key", autocomplete: "current-password", spellcheck: "false", placeholder: "github_pat_…", required: true });
  const error = h("p", { class: "error", role: "alert" }, message);
  const button = h("button", { class: "main" }, "Log in");
  app.className = "page";
  app.replaceChildren(h("div", { class: "login enter" },
    h("h1", {}, "Poster studio"),
    h("form", { class: "card", onsubmit: async (event) => {
      event.preventDefault();
      button.disabled = true;
      error.textContent = "";
      try { await store.login(field.value); await start(); } catch (problem) { error.textContent = problem.message; button.disabled = false; }
    } }, h("label", { for: "key" }, "Your key"), field, error, button),
    h("div", { class: "card" }, h("ol", {},
      h("li", {}, h("span", {}, h("a", { href: KEY_LINK, target: "_blank", rel: "noopener" }, "Make a key on GitHub"), ". Name and permission are filled in.")),
      h("li", {}, h("span", {}, "Under Repository access, choose ", h("b", {}, "Only select repositories"), " and pick ", h("b", {}, "poster-studio"), ".")),
      h("li", {}, h("span", {}, "Press ", h("b", {}, "Generate token"), ", copy it and paste it above. This browser remembers it."))))));
  field.focus();
}

/* ---------- all posters ---------- */

const designs = () => [...store.files.keys()].map((path) => path.match(/^designs\/([^/]+)\/design\.json$/)?.[1]).filter(Boolean);

async function showHome() {
  document.title = "Poster studio";
  app.className = "page";
  const loaded = (await Promise.all(designs().map((id) => editor.newest(id).catch(() => null)))).filter(Boolean).sort((a, b) => b.changed.localeCompare(a.changed));
  if (location.hash.startsWith("#/p/")) return;  // moved on while loading
  const card = (design) => h("li", { class: "poster" },
    h("a", { href: `#/p/${design.id}`, css: { "aspect-ratio": `${design.w} / ${design.h}` } },
      store.files.has(`designs/${design.id}/thumb.webp`) ? lazy(() => store.url(`designs/${design.id}/thumb.webp`)) : null),
    h("div", {}, h("p", { class: "name" }, design.name),
      iconButton("copy", `Duplicate ${design.name}`, { onclick: () => create({ ...design, name: `${design.name} copy` }) }),
      iconButton("trash", `Delete ${design.name}`, { onclick: () => askDelete(design) })));
  app.replaceChildren(h("div", { class: "home enter" },
    h("header", { class: "top" }, h("h1", {}, "Your posters"),
      iconButton("logout", "Log out", { onclick: async () => { await store.logout(); location.hash = ""; showLogin(); } }),
      h("button", { type: "button", class: "main", onclick: () => create() }, icon("plus"), "New poster")),
    loaded.length ? h("ul", { class: "posters" }, loaded.map(card))
      : h("button", { type: "button", class: "start card", onclick: () => create() }, icon("plus"), "Make your first poster")));
}

function create(from) {
  const design = editor.blank(from);
  editor.keep(design);
  location.hash = `#/p/${design.id}`;
}

function askDelete(design) {
  const box = dialog(`Delete ${design.name}?`, h("div", { class: "actions" },
    h("button", { type: "button", onclick: () => box.close() }, "Keep it"),
    h("button", { type: "button", class: "outline danger", onclick: async () => {
      box.close();
      try {
        for (const file of ["design.json", "thumb.webp"]) await store.remove(`designs/${design.id}/${file}`, `Delete ${design.name}`);
        editor.drop(design.id);
        await showHome();
      } catch (error) { say(`Not deleted: ${error.message}`, { bad: true }); }
    } }, "Delete")));
}

/* ---------- pages ---------- */

async function route() {
  await editor.close();
  const id = location.hash.match(/^#\/p\/([\w-]+)$/)?.[1];
  try {
    if (!id) return await showHome();
    const design = await editor.newest(id);
    app.className = "";
    editor.open(app, design);
  } catch (error) {
    app.className = "page";
    app.replaceChildren(h("div", { class: "empty" }, h("p", { class: "error" }, error.message), h("a", { class: "button outline", href: "#" }, "All posters")));
  }
}

async function start() {
  await store.refresh();
  await route();
}

const today = new Date();
document.documentElement.dataset.accent = ACCENTS[Math.floor((today - today.getTimezoneOffset() * 60000) / 86400000) % ACCENTS.length];
render.onReady(editor.loaded, editor.renewed);
offer({ refresh: store.refresh });
window.addEventListener("hashchange", () => { if (store.hasKey()) route(); });

if (store.hasKey()) {
  app.className = "page";
  app.replaceChildren(h("p", { class: "empty" }, "Loading…"));
  start().catch((error) => {
    // a key from the video studio that cannot see the posters yet is no mistake worth a message
    if (error.status === 401 || error.status === 404) showLogin(store.ownKey() ? error.message : "");
    else app.replaceChildren(h("div", { class: "empty" }, h("p", { class: "error" }, error.message), h("button", { type: "button", class: "outline", onclick: () => location.reload() }, "Try again")));
  });
} else showLogin();
