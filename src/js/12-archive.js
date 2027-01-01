// Arc's auto-archive: a tab left unopened for the chosen number of hours is closed. Only unpinned tabs of this
// window; every window runs its own copy of the mod, so each looks after its own tabs.
(() => {
  const HOUR = 3600 * 1000;
  const EVERY = 60 * 1000;

  // keep(tab): extra tabs to spare (bound to a pin or favorite, in a split view). A tab with no last-access time is
  // spared rather than guessed at.
  const stale = (tabs, now, hours, keep) => tabs.filter((t) => !t.active && !t.pinned && !t.audible && !keep(t) &&
    t.lastAccessed != null && now - t.lastAccessed > hours * HOUR);

  // The archived list: closed tabs kept for a week, newest first, so they can be reopened from the command bar.
  const KEEP = 100;
  const DAYS = 7;
  const BLANK = /^(chrome|vivaldi):\/\/(newtab|vivaldi-webui\/startpage)/;
  const entries = (tabs, now, spaceOf) => tabs.filter((t) => !t.incognito && t.url && !BLANK.test(t.url))
    .map((t) => ({ url: t.url, title: t.title || "", space: spaceOf(t), at: now }));
  // sort is stable: entries archived together keep their order.
  const trim = (list, now) => list.filter((e) => now - e.at <= DAYS * 24 * HOUR)
    .sort((a, b) => b.at - a.at).slice(0, KEEP);
  // A page archived again replaces its older entry in the same space.
  const add = (list, fresh, now) => trim([...fresh,
    ...list.filter((e) => !fresh.some((f) => f.url === e.url && f.space === e.space))], now);
  const remove = (list, entry) => {
    const i = list.findIndex((e) => e.url === entry.url && e.at === entry.at && e.space === entry.space);
    return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
  };

  window.__vm.archive = { stale, entries, trim, add, remove };
  if (!window.__vm.store) return;

  const { settings, pins, tilingOf, store, workspaces } = window.__vm;
  const KEY = "archived";
  const list = async () => trim(await store.get(KEY, []), Date.now());
  const record = async (tabs) => {
    const fresh = entries(tabs, Date.now(), workspaces.of);
    if (fresh.length) await store.update(KEY, (listed) => add(listed, fresh, Date.now()), []);
  };
  // Recorded once closed: the page can ask "Leave site?" and the user stay on it.
  const archiveTab = async (tab) => {
    const closed = await window.__vm.closeTabs(tab.id);
    if (closed) await record([tab]);
    return closed;
  };
  const restore = async (entry) => {
    await window.__vm.reopenInSpace(entry.url, entry.space);
    await store.update(KEY, (listed) => remove(listed, entry), []);
  };
  Object.assign(window.__vm.archive, { list, record, archiveTab, restore });
  const keep = (tab) => pins.pinOf(tab) !== undefined || !!tilingOf(tab);

  const sweep = async () => {
    if (!settings.get("archive")) return;
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const old = stale(tabs, Date.now(), settings.get("archiveHours"), keep);
    if (!old.length) return;
    await record(old);
    chrome.tabs.remove(old.map((t) => t.id));
  };

  window.__vm.ready.then((ok) => {
    if (!ok) return;
    setInterval(sweep, EVERY);
  });
})();
