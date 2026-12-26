// Opens the realtime report and the statistics of every public video in a background tab, and keeps the
// numbers that reader.js finds there. Everything stays in this browser until the studio page asks for it.
const STUDIO = "https://studio.youtube.com";
const SITE = "https://gabrielschwarz.com/studio/";
const WAIT = 25000;
const PAGES = [
  ["hub_overview", "views"],
  ["hub_engagement", "engagedViews"],
];

let running = "";       // "all" or "live" while a refresh is going on
let progress = null;    // { done, total }
let waiting = null;     // { tab, check, resolve } for the page that is loading

const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));
const load = async () => ({ uploads: [], videos: {}, live: null, channel: "", updated: 0, error: "", ...(await chrome.storage.local.get(["uploads", "videos", "live", "channel", "updated", "error"])) });
const state = async () => ({ ...(await load()), version: chrome.runtime.getManifest().version, running, progress });

async function announce() {
  const message = { type: "state", state: await state() };
  for (const { id } of await chrome.tabs.query({ url: `${SITE}*` })) chrome.tabs.sendMessage(id, message).catch(() => {});
}

// Writes happen one after the other, so that two pages cannot overwrite each other's numbers.
let writes = Promise.resolve();
function save(step) {
  writes = writes.then(async () => {
    const data = await load();
    step(data);
    await chrome.storage.local.set(data);
  }).catch((error) => console.error(error));
  return writes;
}

async function found(message, tab) {
  const at = new Date().toISOString();
  await save((data) => {
    if (message.uploads) {
      const own = new Map(data.uploads.map((upload) => [upload.id, upload]));
      for (const upload of message.uploads) own.set(upload.id, upload);
      data.uploads = [...own.values()].sort((a, b) => b.published - a.published);
    }
    if (message.live) data.live = { at, ...message.live };
    if (message.video) {
      const { published } = data.uploads.find(({ id }) => id === message.video) ?? {};
      const start = message.numbers.curve?.[0]?.[0];
      // Only "since published" counts. Another period would show too few views.
      if (published && start && Math.abs(start - published) > 2 * 86400) return;
      data.videos[message.video] = { ...data.videos[message.video], ...message.numbers, at };
    }
  });
  if (waiting && waiting.tab === tab && waiting.check(message)) waiting.resolve(true);
  else if (!running) announce();
}

// Loads one page and waits until reader.js has reported what we need from it.
async function visit(tab, url, check) {
  const attempt = async () => {
    const result = new Promise((resolve) => { waiting = { tab: tab.id, check, resolve }; });
    await chrome.tabs.update(tab.id, { url });
    const alive = setInterval(() => chrome.runtime.getPlatformInfo(), 10000);  // keeps Chrome from stopping this script
    const ok = await Promise.race([result, pause(WAIT).then(() => false)]);
    clearInterval(alive);
    waiting = null;
    return ok;
  };
  if (await attempt()) return true;
  // Chrome may hold back pages nobody sees. A small window without focus helps then.
  if (!tab.shown) await chrome.windows.create({ tabId: tab.id, focused: false, type: "popup", width: 900, height: 600 });
  tab.shown = true;
  return attempt();
}

async function channelOf(tab) {
  for (let tries = 0; tries < WAIT / 500; tries++) {
    const { url = "" } = await chrome.tabs.get(tab.id);
    const channel = url.match(/^https:\/\/studio\.youtube\.com\/channel\/([\w-]+)/)?.[1];
    if (channel) return channel;
    await pause(500);
  }
  throw new Error("YouTube Studio did not open. Sign in at studio.youtube.com in this browser, then refresh.");
}

const readLive = (tab, channel) => visit(tab,
  `${STUDIO}/channel/${channel}/explore?entity_type=CHANNEL&entity_id=${channel}&time_period=4_weeks&explore_type=LATEST_ACTIVITY`,
  (message) => Boolean(message.live));

async function refresh(kind) {
  await closeLeftover();
  const known = (await load()).channel;
  const tab = await chrome.tabs.create({ url: kind === "live" && known ? "about:blank" : STUDIO, active: false });
  await chrome.storage.session.set({ tab: tab.id });
  const missed = [];
  try {
    if (kind === "live" && known) {
      if (!await readLive(tab, known)) throw new Error("YouTube Studio did not show the last 60 minutes. Check that you are signed in at studio.youtube.com.");
      await save((data) => { data.error = ""; });
      return;
    }
    const channel = await channelOf(tab);
    await save((data) => { data.channel = channel; });
    if (!await readLive(tab, channel)) missed.push("the last 60 minutes");
    let uploads = [];
    const listed = await visit(tab, `${STUDIO}/channel/${channel}/videos/short`, (message) => {
      if (message.uploads) uploads = message.uploads;
      return Boolean(message.uploads);
    });
    if (!listed) throw new Error("YouTube Studio did not show the list of Shorts. Try again in a few minutes.");
    const videos = uploads.filter((upload) => upload.public);
    progress = { done: 0, total: videos.length };
    for (const video of videos) {
      await announce();
      for (const [page, needed] of PAGES) {
        const ok = await visit(tab, `${STUDIO}/video/${video.id}/analytics/${page}`, (message) => message.video === video.id && message.numbers[needed] !== undefined);
        if (!ok) missed.push(video.title);
      }
      progress.done++;
    }
    await save((data) => {
      data.uploads = uploads;
      data.updated = Date.now();
      data.error = missed.length ? `Some numbers are missing for: ${[...new Set(missed)].join(", ")}` : "";
    });
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
    await chrome.storage.session.remove("tab");
  }
}

// If Chrome was closed in the middle of a refresh, its tab may still be there.
async function closeLeftover() {
  const { tab } = await chrome.storage.session.get("tab");
  if (tab) await chrome.tabs.remove(tab).catch(() => {});
}

function start(kind) {
  if (running) return;
  running = kind;
  refresh(kind)
    .catch((error) => save((data) => { data.error = /No tab with id/.test(error.message) ? "The YouTube tab was closed before all numbers were read." : error.message; }))
    .finally(() => { running = ""; progress = null; waiting = null; return announce(); });
}

chrome.runtime.onMessage.addListener((message, sender, answer) => {
  if (message.type === "found" && sender.origin === STUDIO) found(message, sender.tab?.id);
  if (["get", "refresh", "live"].includes(message.type) && sender.url?.startsWith(SITE)) {
    if (message.type !== "get") start(message.type === "live" ? "live" : "all");
    state().then(answer);
    return true;
  }
});

chrome.action.onClicked.addListener(async () => {
  const [tab] = await chrome.tabs.query({ url: `${SITE}*` });
  if (!tab) return chrome.tabs.create({ url: SITE });
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
});
