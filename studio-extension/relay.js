// Hands what reader.js found to the extension.
window.addEventListener("message", ({ source, data }) => {
  if (source !== window || data?.from !== "studio-numbers") return;
  chrome.runtime.sendMessage({ type: "found", uploads: data.uploads, live: data.live, video: data.video, numbers: data.numbers }).catch(() => {});
});
