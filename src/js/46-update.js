// Vivarc update check: asks GitHub for the latest release now and then, and tells the sidebar (vm-update) when it is newer than this install.
(() => {
  const CHECK_EVERY = 3600 * 1000;
  const LATEST = "https://api.github.com/repos/KASOGIT/vivarc/releases/latest";

  const parse = (version) => (/^\d+(\.\d+)*$/.test(version) ? version.split(".").map(Number) : null);
  const isNewer = (tag, current) => {
    const a = parse(String(tag ?? "").replace(/^v/, ""));
    const b = parse(String(current ?? ""));
    if (!a || !b) return false;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const diff = (a[i] || 0) - (b[i] || 0);
      if (diff) return diff > 0;
    }
    return false;
  };
  const shouldCheck = (now, lastChecked) => !lastChecked || now - lastChecked >= CHECK_EVERY;
  const pillState = (release, current, dismissedTag) =>
    release && isNewer(release.tag, current) && release.tag !== dismissedTag ? { show: true, tag: release.tag, url: release.url } : { show: false };

  const releaseNotesUrl = (current, lastSeen, existingProfile) => {
    if (!parse(String(current ?? ""))) return null;
    const update = lastSeen ? isNewer(current, lastSeen) : Boolean(existingProfile);
    return update ? `https://github.com/KASOGIT/vivarc/releases/tag/v${current}` : null;
  };
  // The tab that opens vivarc://update. Vivaldi for Windows asks before handing the link to Update Vivarc and shows
  // that question only in the tab in front, so there the tab opens in front; macOS hands it over without asking.
  const updateTab = (platform) => ({ url: "vivarc://update", active: platform === "win" });

  const api = { isNewer, shouldCheck, pillState, releaseNotesUrl, updateTab };
  window.__vm.update = api;
  if (!window.__vm.store) return;

  const { store, config, settings } = window.__vm;
  // All reads start now: 05-bootstrap writes "bootstrap" once it has set up a fresh profile, and that must not look like an existing one.
  // A profile with autoConfigureProfiles off never writes "bootstrap", but it stores "update" after its first check.
  const seenRead = store.get("seenVersion", null);
  const bootstrapRead = store.get("bootstrap", 0);
  const updateRead = store.get("update", null);
  const channel = new BroadcastChannel("vivarc-update");
  let cache = {};

  const changed = () => window.dispatchEvent(new CustomEvent("vm-update"));
  const save = (next) => { cache = next; store.set("update", cache); channel.postMessage(cache); changed(); };

  const check = async () => {
    if (!settings.get("updateCheck") || !config.version || !shouldCheck(Date.now(), cache.checkedAt)) return;
    try {
      const release = await (await fetch(LATEST)).json();
      if (release.tag_name) save({ ...cache, checkedAt: Date.now(), tag: release.tag_name, url: release.html_url });
    } catch (_) {}
  };

  api.state = () => (settings.get("updateCheck")
    ? pillState(cache.tag && { tag: cache.tag, url: cache.url }, config.version, cache.dismissedTag)
    : { show: false });
  api.dismiss = () => { if (cache.tag) save({ ...cache, dismissedTag: cache.tag }); };

  const openReleaseNotes = async () => {
    if (!(await window.__vm.ready)) return;
    const win = await chrome.windows.getCurrent();
    const kind = win.vivExtData ? JSON.parse(win.vivExtData).windowType : null;
    if (win.type !== "normal" || (kind && kind !== "normal")) return;
    const run = async () => {
      const seen = await store.get("seenVersion", null);
      if (seen === config.version) return;
      const existing = Boolean(await bootstrapRead) || Object.keys((await updateRead) || {}).length > 0;
      const url = releaseNotesUrl(config.version, seen ?? (await seenRead), existing);
      const wanted = settings.resolve(settings.SCHEMA, config, await store.get("settings", {})).releaseNotes;
      if (url && wanted) {
        const [activeTab] = await chrome.tabs.query({ active: true, windowId: win.id });
        const created = await chrome.tabs.create({ url, active: true, windowId: win.id });
        await store.set("seenVersion", config.version);
        try {
          const data = window.__vm.workspaces?.stamp(created, window.__vm.workspaces.of(activeTab), win.id);
          if (data) await chrome.tabs.update(created.id, { vivExtData: data });
        } catch (e) { console.warn("[vivarc] release notes:", e); }
        return;
      }
      await store.set("seenVersion", config.version);
    };
    if (navigator.locks) await navigator.locks.request("vivarc-release-notes", run);
    else await run();
  };
  if (config.version) openReleaseNotes().catch((e) => console.warn("[vivarc] release notes:", e));

  channel.onmessage = (e) => { cache = e.data || {}; changed(); };
  settings.onChange(() => { changed(); check(); });
  store.get("update", {}).then((saved) => {
    cache = saved;
    changed();
    setTimeout(check, 5000);
    setInterval(check, 5 * 60 * 1000);
  });
})();
