// The bridge to gabrielschwarz.com/studio. The page can ask for the numbers, for fresh ones of one channel or for only its last 60 minutes, nothing else.
const tell = (message) => window.postMessage({ from: "studio-numbers", ...message }, location.origin);

window.addEventListener("message", ({ source, data }) => {
  if (source !== window || data?.to !== "studio-numbers") return;
  if (!["get", "refresh", "live"].includes(data.type)) return;
  chrome.runtime.sendMessage({ type: data.type, channel: data.channel })
    .then((state) => state && tell({ type: "state", state }))
    .catch(() => tell({ type: "gone" }));  // the extension was updated or removed, the page needs a reload
});

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "state") tell(message);
});
