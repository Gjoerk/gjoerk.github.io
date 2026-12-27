// Everything private lives in a private GitHub repository. This public page only holds the code.
// The access key stays in this browser and is sent to api.github.com only.
const REPO = "Gjoerk/video-studio";
const API = `https://api.github.com/repos/${REPO}`;
const KEY = "studio.key";
const PICTURES = "studio-pictures";

let key = localStorage.getItem(KEY) || "";
const shas = new Map();      // path -> sha of the version we know
const pictures = new Map();  // sha -> object URL

export class StoreError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

function explain(status, headers) {
  if (status === 401) return "GitHub does not accept this key. It may have expired.";
  if (status === 429 || (status === 403 && headers.get("x-ratelimit-remaining") === "0")) return "GitHub needs a break. Try again in a few minutes.";
  if (status === 403) return "This key is not allowed to do that. It needs read and write access to Contents.";
  if (status === 404) return "Not found, or this key has no access to the video-studio repository.";
  return `GitHub answered with an error (${status}).`;
}

async function call(path, { raw = false, ...options } = {}) {
  let response;
  try {
    response = await fetch(API + path, {
      ...options,
      cache: "no-store",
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

const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
const encode = (text) => {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
};

export const hasKey = () => Boolean(key);

export async function login(candidate) {
  key = candidate.trim();
  try {
    await call("");
    localStorage.setItem(KEY, key);
  } catch (error) {
    key = "";
    throw error;
  }
}

export async function logout() {
  key = "";
  localStorage.removeItem(KEY);
  for (const url of pictures.values()) URL.revokeObjectURL(url);
  pictures.clear();
  shas.clear();
  await caches?.delete(PICTURES);
}

export async function readJson(path, fallback) {
  try {
    const file = await (await call(`/contents/${path}`)).json();
    shas.set(path, file.sha);
    return JSON.parse(decode(file.content));
  } catch (error) {
    if (error.status === 404 && fallback !== undefined) {
      shas.delete(path);
      return fallback;
    }
    throw error;
  }
}

async function writeJson(path, value, message) {
  const response = await call(`/contents/${path}`, {
    method: "PUT",
    body: JSON.stringify({ message, content: encode(JSON.stringify(value, null, 2) + "\n"), sha: shas.get(path) }),
  });
  shas.set(path, (await response.json()).content.sha);
}

// file name -> sha, so that a changed picture gets a new address
export async function listFolder(path) {
  try {
    const files = await (await call(`/contents/${path}`)).json();
    return new Map(files.map((file) => [file.name, file.sha]));
  } catch (error) {
    if (error.status === 404) return new Map();
    throw error;
  }
}

export async function picture(sha) {
  if (!pictures.has(sha)) pictures.set(sha, URL.createObjectURL(await file(sha, "image/webp")));
  return pictures.get(sha);
}

export async function file(sha, type) {
  const cache = await globalThis.caches?.open(PICTURES);
  const address = `/studio/picture/${sha}`;
  let response = await cache?.match(address);
  if (!response) {
    const blob = await (await call(`/git/blobs/${sha}`, { raw: true })).blob();
    response = new Response(blob, { headers: { "Content-Type": type } });
    await cache?.put(address, response.clone());
  }
  return response.blob();
}

// A document that is changed in small steps. Steps are kept until GitHub has them. If another
// device saved in between, the newest version is loaded and the open steps are applied again.
export class Doc {
  constructor(path, value, onStatus) {
    this.path = path;
    this.value = value;
    this.onStatus = onStatus;
    this.open = [];
    this.timer = 0;
    this.running = null;
  }

  static async load(path, fallback, onStatus) {
    return new Doc(path, await readJson(path, fallback), onStatus);
  }

  get dirty() { return this.open.length > 0; }

  change(message, step) {
    step(this.value);
    this.open.push({ message, step });
    this.onStatus("saving");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().catch(() => {}), 1500);
  }

  flush() {
    clearTimeout(this.timer);
    this.running ??= this.#save().finally(() => { this.running = null; });
    return this.running;
  }

  async #save() {
    let conflicts = 0;
    while (this.open.length) {
      const sending = this.open.length;
      try {
        await writeJson(this.path, this.value, this.open[sending - 1].message);
        this.open.splice(0, sending);
      } catch (error) {
        if ((error.status === 409 || error.status === 422) && conflicts++ < 3) {
          const newest = await readJson(this.path, {});
          for (const { step } of this.open) step(newest);
          this.value = newest;
          continue;
        }
        this.onStatus("failed", error.message);
        throw error;
      }
    }
    this.onStatus("saved");
  }
}
