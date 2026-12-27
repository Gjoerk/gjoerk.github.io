// Everything private lives in a private GitHub repository. This public page only holds the code.
// The access key stays in this browser and is sent to api.github.com only.
const REPO = "Gjoerk/poster-studio";
const API = `https://api.github.com/repos/${REPO}`;
const KEY = "posters.key";
const STUDIO_KEY = "studio.key";  // the video studio's key also works here once it may read this repository
const FILES = "posters-files";

let key = localStorage.getItem(KEY) || localStorage.getItem(STUDIO_KEY) || "";
export let files = new Map();     // path -> sha of everything in the repository

export class StoreError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

function explain(status, headers) {
  if (status === 401) return "GitHub does not accept this key. It may have expired.";
  if (status === 429 || (status === 403 && (headers.get("x-ratelimit-remaining") === "0" || headers.has("retry-after")))) return "GitHub needs a break. Try again in a few minutes.";
  if (status === 403) return "This key is not allowed to do that. It needs read and write access to Contents.";
  if (status === 404) return "This key has no access to the poster-studio repository.";
  return `GitHub answered with an error (${status}).`;
}

async function call(path, { raw = false, slow = false, ...options } = {}) {
  let response;
  try {
    response = await fetch(API + path, {
      ...options,
      cache: "no-store",
      signal: AbortSignal.timeout((slow ? 600000 : 30000) + (options.body?.length || 0) / 50),  // a stuck connection must not block everything after it
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
  } catch {
    throw new StoreError("No connection to GitHub.", 0);
  }
  if (!response.ok) throw new StoreError(explain(response.status, response.headers), response.status);
  return response;
}

export const hasKey = () => Boolean(key);
export const ownKey = () => Boolean(localStorage.getItem(KEY));

export async function login(candidate) {
  const before = key;
  key = candidate.trim();
  try {
    await call("");
    localStorage.setItem(KEY, key);
  } catch (error) {
    key = before;
    throw error;
  }
}

export async function logout() {
  key = "";
  localStorage.removeItem(KEY);
  files = new Map();
  await globalThis.caches?.delete(FILES);
}

// Lists the whole repository in one request.
export async function refresh() {
  let tree;
  try {
    tree = (await (await call("/git/trees/HEAD?recursive=1")).json()).tree;
  } catch (error) {
    if (error.status !== 409 && error.status !== 404) throw error;
    await call("");  // tells an empty repository from one this key cannot see
    tree = [];
  }
  files = new Map(tree.filter((entry) => entry.type === "blob").map((entry) => [entry.path, entry.sha]));
}

const TYPES = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", json: "application/json" };

export async function read(path) {
  const sha = files.get(path);
  if (!sha) throw new StoreError(`${path} is missing.`, 404);
  const cache = await globalThis.caches?.open(FILES);
  const address = `/posters/file/${sha}`;
  let response = await cache?.match(address);
  if (!response) {
    const data = await (await call(`/git/blobs/${sha}`, { raw: true, slow: true })).arrayBuffer();
    response = new Response(data, { headers: { "Content-Type": TYPES[path.split(".").pop()] || "application/octet-stream" } });
    await cache?.put(address, response.clone()).catch(() => {});  // a full cache only costs speed
  }
  return response.blob();
}

export const readJson = async (path) => JSON.parse(await (await read(path)).text());

const urls = new Map();  // sha -> object URL
export async function url(path) {
  const sha = files.get(path);
  if (!urls.has(sha)) urls.set(sha, URL.createObjectURL(await read(path)));
  return urls.get(sha);
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// GitHub takes one change at a time, so writes wait for each other.
let queue = Promise.resolve();
function inLine(work) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

async function retrying(path, work) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if ((error.status !== 409 && error.status !== 422) || attempt >= 4) throw error;
      // something else was saved in between: take the current version of this file as the base
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      await refresh();
    }
  }
}

export const write = (path, blob, message) => inLine(async () => {
  const content = await base64(blob);
  const result = await retrying(path, async () => (await call(`/contents/${path}`, {
    method: "PUT",
    body: JSON.stringify({ message, content, sha: files.get(path) }),
  })).json());
  files.set(path, result.content.sha);
});

export const remove = (path, message) => inLine(() => retrying(path, async () => {
  if (!files.has(path)) return;
  await call(`/contents/${path}`, { method: "DELETE", body: JSON.stringify({ message, sha: files.get(path) }) });
  files.delete(path);
}));

/* ---------- library: assets by Claude, and Gabriel's own uploads ---------- */

const ORDER = ["objects", "silhouettes", "backgrounds", "textures", "overlays"];

// [{ path, category, id, title }] for every folder that has all its pictures
export function library(root = "assets") {
  const items = [];
  for (const path of files.keys()) {
    const match = path.match(root === "assets" ? /^(assets\/([^/]+)\/([^/]+))\/thumb\.webp$/ : /^(uploads()\/([^/]+))\/thumb\.webp$/);
    if (!match || !files.has(`${match[1]}/preview.webp`) || !files.has(`${match[1]}/asset.json`)) continue;
    const words = match[3].replace(/--/g, ", ").replace(/-/g, " ");
    items.push({ path: match[1], category: match[2], id: match[3], title: words[0].toUpperCase() + words.slice(1) });
  }
  return items;
}
export function categories() {
  const found = [...new Set(library().map((item) => item.category))];
  const rank = (name) => (ORDER.indexOf(name) + 1 || 99);
  return found.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
export const fullPath = (path) => ["webp", "png", "jpg"].map((type) => `${path}/full.${type}`).find((name) => files.has(name)) || `${path}/preview.webp`;
