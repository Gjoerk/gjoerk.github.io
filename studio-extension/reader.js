// Runs inside YouTube Studio. It listens to the answers that Studio's own pages load anyway and
// picks the numbers out of them. It sends no requests, and it never looks at cookies or sign-in data.
(() => {
  const walk = (node, visit) => {
    if (!node || typeof node !== "object") return;
    for (const [name, value] of Object.entries(node)) {
      if (visit(name, value) !== false) walk(value, visit);
    }
  };

  const all = (node, wanted) => {
    const found = [];
    walk(node, (name, value) => {
      if (name === wanted) found.push(value);
      return name !== "dataHovercards";
    });
    return found;
  };

  // "12.771", "12,771", "173,7", "83,8 %" or "+17", written the way the page's language writes it
  function number(text) {
    if (typeof text !== "string" || !/\d/.test(text)) return null;
    let decimal = ".";
    try {
      decimal = new Intl.NumberFormat(document.documentElement.lang || "en").formatToParts(1.5).find(({ type }) => type === "decimal").value;
    } catch { /* unknown language, keep the point */ }
    const plain = [...text.replace(/[\u2212\u2013]/g, "-")].filter((c) => /[\d-]/.test(c) || c === decimal).join("").replace(decimal, ".");
    const value = Number(plain);
    return plain && Number.isFinite(value) ? value : null;
  }

  const clock = (text) => (/^\d+(:\d\d)+$/.test(text) ? text.split(":").reduce((sum, part) => sum * 60 + Number(part), 0) : null);
  const metrics = (card) => all(card, "simpleMetricViewModel").map((metric) => metric.value?.content?.trim() ?? "");
  const points = (card) => (all(card, "lineChartViewModel")[0]?.series?.[0]?.dataPoints ?? []).filter(({ measure }) => Number.isFinite(measure));
  const last = (list) => list[list.length - 1];
  const newest = (card) => last(points(card))?.measure ?? number(metrics(card)[0]);

  // On the first day Studio sends a point for every minute. 80 are enough to draw the curve.
  const thin = (list, most = 80) => {
    const step = Math.ceil(list.length / most);
    return list.filter((_, index) => index % step === 0 || index === list.length - 1);
  };

  // Cards carry fixed names, so this works in every language.
  function read(answer) {
    const cards = all(answer.contents, "cardViewModel");
    const card = (name) => cards.find(({ accessibilityId }) => accessibilityId?.includes(name));
    const numbers = {};
    const set = (name, value) => { if (value !== null && value !== undefined && !Number.isNaN(value)) numbers[name] = value; };

    const views = card("VideoOverviewKeyMetricViews");
    if (views) {
      const curve = points(views);
      set("views", newest(views));
      if (curve.length) set("curve", thin(curve).map(({ domain, measure }) => [Math.round(domain / 1000), measure]));
      set("watchHours", number(metrics(card("simple_metric_watch_time"))[0]));
      set("subscribers", number(metrics(card("simple_metric_subscribers"))[0]));
      const sources = all(card("video_overview_how_viewers_found"), "listItemViewModel")
        .map((item) => ({ name: all(item, "title")[0]?.content, share: all(item, "segments")[0]?.[0]?.percentage }))
        .filter(({ name, share }) => name && Number.isFinite(share));
      if (sources.length) set("sources", sources);
    }

    const keyed = cards.filter(({ accessibilityId }) => accessibilityId === "analytics_hub.key_metric_card");
    if (keyed.length === 3) {  // engaged views, likes, shares
      set("engagedViews", newest(keyed[0]));
      set("likes", newest(keyed[1]));
      set("shares", newest(keyed[2]));
    }
    if (card("shorts_likes")) set("likes", number(metrics(card("shorts_likes"))[0]));

    const reaction = card("video_shorts_vtr") ?? card("shorts_how_viewers_engaged");
    set("stayed", all(reaction, "segments")[0]?.[0]?.percentage);

    const [average] = metrics(card("average_view_duration"));
    if (average) set("averageSeconds", clock(average));

    // the retention curve appears up to 2 days after publishing and starts at second 0
    const retention = cards.find((entry) => !entry.accessibilityId && points(entry)[0]?.domain === 0);
    if (retention) {
      set("retention", points(retention).map(({ domain, measure }) => [Math.round(domain * 10) / 10, measure]));
      const values = metrics(retention);
      const [time, share] = [values.find((value) => clock(value) !== null), values.find((value) => value.includes("%"))];
      if (time) set("averageSeconds", clock(time));
      if (share) set("averagePercent", number(share));
    }
    return numbers;
  }

  const uploads = (answer) => (answer.videos ?? []).filter(({ videoId, title }) => videoId && title).map((video) => ({
    id: video.videoId,
    title: video.title,
    public: video.privacy === "VIDEO_PRIVACY_PUBLIC",
    published: Number(video.timePublishedSeconds) || 0,
    seconds: Number(video.lengthSeconds) || 0,
    comments: Number(video.publicMetrics?.commentCount ?? 0),
  }));

  // The realtime report: views per video, for each of the last 60 minutes and 48 hours.
  function realtime(answer) {
    const table = (name) => {
      const { dimensionColumns: [ids, times], metricColumns: [views] } = answer.results.find(({ key }) => key.endsWith(name)).value.resultTable;
      const from = Math.min(...times.timestamps.values) / 1000;
      const list = {};
      const size = name.startsWith("MINUTELY") ? 60 : 3600;
      ids.strings.values.forEach((id, index) => {
        (list[id] ??= [])[(times.timestamps.values[index] / 1000 - from) / size] = views.counts.values[index];
      });
      return { from, list };
    };
    const [minutes, hours] = [table("MINUTELY_PER_VIDEO"), table("HOURLY_PER_VIDEO")];
    return { minutesFrom: minutes.from, hoursFrom: hours.from, minutes: minutes.list, hours: hours.list };
  }

  const post = (message) => window.postMessage({ from: "studio-numbers", ...message }, location.origin);
  const channelOf = (path) => path.match(/^\/channel\/([\w-]+)/)?.[1];
  const videoOf = (path) => path.match(/^\/video\/([\w-]+)\/analytics/)?.[1];

  // `before` is the page that asked. If he has moved on since, the numbers could belong to another video.
  function received(address, text, before) {
    try {
      if (/\/list_creator_videos/.test(address)) {
        const list = uploads(JSON.parse(text));
        if (list.length && channelOf(before)) post({ channel: channelOf(before), uploads: list });
      } else if (/\/yta_web\/join/.test(address)) {
        if (/explore_type=LATEST_ACTIVITY/.test(location.search) && /entity_type=CHANNEL/.test(location.search) && text.includes("MINUTELY_PER_VIDEO")) post({ channel: channelOf(before), live: realtime(JSON.parse(text)) });
      } else if (/\/browse/.test(address)) {
        const video = videoOf(before);
        if (!video || video !== videoOf(location.pathname)) return;
        const answer = JSON.parse(text);
        if (!answer.contents) return;  // only a part of the page, for example another period
        const numbers = read(answer);
        if (Object.keys(numbers).length) post({ video, numbers });
      }
    } catch (error) {
      console.debug("Video studio numbers:", error);
    }
  }

  const wanted = (address) => /\/youtubei\/v1\/(browse|yta_web\/join|creator\/list_creator_videos)/.test(address);

  const { fetch } = window;
  window.fetch = async function (...args) {
    const before = location.pathname;
    const response = await fetch.apply(this, args);
    const address = String(args[0]?.url ?? args[0]);
    if (response.ok && wanted(address)) response.clone().text().then((text) => received(address, text, before), () => {});
    return response;
  };

  const { open } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, address, ...rest) {
    if (wanted(String(address))) {
      const before = location.pathname;
      this.addEventListener("load", () => {
        if (this.status !== 200) return;
        const text = this.responseType === "" || this.responseType === "text" ? this.responseText : JSON.stringify(this.response);
        received(String(address), text, before);
      });
    }
    return open.call(this, method, address, ...rest);
  };
})();
