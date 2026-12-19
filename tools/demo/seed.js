// One-time content for a fresh demo profile: spaces with pins and tabs. Run in window.html after `demo.sh setup`
// relaunched Vivaldi. Learned on Vivaldi 8.3:
// - workspaces written into Preferences, or a workspaceId put in a tab's vivExtData, are ignored. Spaces come from
//   Vivaldi's own workspace manager (webpack module with addWorkspace); tabsPrivate.move({workspaceId}) moves a tab
//   into one of them, but only once that space was on screen in the window ("invalid workspaceId" before).
// - Vivarc stamps a tab with no workspace into the space on screen, and switching back to an empty default space does
//   nothing, so the Home tabs are opened first, while no space exists yet.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const chunks = chrome.extension.getBackgroundPage().webpackChunkgapp_browser_react;
  let load;
  chunks.push([[Symbol("vivarc-demo")], {}, (require) => { load = require; }]);
  let manager;
  for (const [id, factory] of Object.entries(load.m)) {
    if (manager || !String(factory).includes("removeWorkspace(")) continue;
    try { manager = Object.values(load(id) || {}).find((m) => typeof m?.addWorkspace === "function"); } catch (_) {}
  }
  const switchTo = window.__vm.workspaces.findSwitcher(chunks);
  const urlOf = (t) => t.pendingUrl || t.url;
  const win = await chrome.windows.getCurrent();
  const HOME = ["https://excalidraw.com/", "https://en.wikipedia.org/wiki/Web_browser", "https://github.com/KASOGIT/vivarc", "https://vivaldi.com/blog/"];
  const before = await chrome.tabs.query({});
  for (const url of HOME) if (!before.some((t) => urlOf(t).startsWith(url))) await chrome.tabs.create({ windowId: win.id, url, active: false });
  await wait(800);
  const home = (await chrome.tabs.query({})).find((t) => urlOf(t).startsWith("https://github.com/KASOGIT/vivarc"));
  await chrome.tabs.update(home.id, { active: true });
  for (const t of await chrome.tabs.query({})) if (!HOME.some((u) => urlOf(t).startsWith(u))) await chrome.tabs.remove(t.id).catch(() => {});

  const SPACES = [
    ["Work", "💼", [], []],
    ["Design", "🎨", [["Dribbble", "https://dribbble.com/"], ["Figma Community", "https://www.figma.com/community"], ["Coolors", "https://coolors.co/"]],
      ["https://dribbble.com/shots/popular", "https://unsplash.com/"]],
    ["Weekend", "🌴", [["OpenStreetMap", "https://www.openstreetmap.org/"], ["Wikivoyage", "https://en.wikivoyage.org/"]],
      ["https://en.wikivoyage.org/wiki/Lisbon"]],
  ];
  const listed = async () => (await vivaldi.prefs.get("vivaldi.workspaces.list")).value || [];
  for (const [name, emoji] of SPACES) {
    if (!(await listed()).some((w) => w.name === name)) await manager.addWorkspace(name, "", emoji, undefined, true);
    await wait(100);
  }
  const ids = Object.fromEntries((await listed()).map((w) => [w.name, w.id]));

  const root = (await chrome.bookmarks.getTree())[0].children[0];
  for (const [name, , pins] of SPACES) {
    if (!pins.length) continue;
    const folder = root.children.find((n) => n.title === name) || await chrome.bookmarks.create({ parentId: root.id, title: name });
    const kids = await chrome.bookmarks.getChildren(folder.id);
    const pinned = kids.find((n) => n.title === "Pinned") || await chrome.bookmarks.create({ parentId: folder.id, title: "Pinned" });
    if ((await chrome.bookmarks.getChildren(pinned.id)).length) continue;
    for (const [title, url] of pins) await chrome.bookmarks.create({ parentId: pinned.id, title, url });
  }

  const open = await chrome.tabs.query({});
  for (const [name, , , tabs] of SPACES) {
    if (!tabs.length || open.some((t) => window.__vm.workspaces.of(t) === ids[name])) continue;
    await switchTo(window.vivaldiWindowId, ids[name]);
    await wait(1500);
    for (const url of tabs) {
      const tab = await chrome.tabs.create({ windowId: win.id, url, active: false });
      await vivaldi.tabsPrivate.move({ tabIds: [tab.id], target: "last", tweaks: ["do-not-reparent"], workspaceId: ids[name] });
      await wait(300);
    }
  }
  // A Home tab brings the default space back (switching to it by id does nothing); the reset closes the start pages
  // the spaces opened.
  await chrome.tabs.update(home.id, { active: true });
  await wait(1500);
  window.__vm.settings.set("updateCheck", false);
  return "seeded: " + JSON.stringify(ids);
})()
