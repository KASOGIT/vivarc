// Puts the demo profile back to the storyboard's start state (run before every take): settings and theme at their
// defaults, no split view, the favorites and pins the take adds removed, the default space's tabs open, the Vivaldi blog active.
// The Design and Weekend spaces get their own tint, so switching spaces shows the cross-fade.
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const vm = window.__vm;
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  for (const [key, value] of [["glass", false], ["glassOpacity", 55], ["density", "default"], ["corners", "default"],
    ["urlBar", false], ["updateCheck", false], ["releaseNotes", false]]) vm.settings.set(key, value);
  document.querySelector(".vm-set-close")?.click();

  const urlOf = (t) => t.pendingUrl || t.url;
  const inDefault = (t) => !JSON.parse(t.vivExtData || "{}").workspaceId;
  for (const t of await chrome.tabs.query({})) {
    if (vm.tilingOf(t)) await vm.commandBar.closeSplitView(t).catch(() => {});
  }
  await wait(400);
  for (const t of await chrome.tabs.query({})) {
    const scratch = /startpage|^about:blank|ycombinator|youtube\.com|apple\.com|vivarc\/releases|^(chrome|vivaldi):\/\/settings/.test(urlOf(t));
    if (scratch && (inDefault(t) || urlOf(t).includes("startpage"))) await chrome.tabs.remove(t.id).catch(() => {});
  }

  const added = /vivaldi\.com\/blog|excalidraw|drive\.google|google\.com\/maps|calendar\.google|github\.com\/KASOGIT|wiki\/Web_browser/;
  const walk = async (node) => {
    for (const child of node.children || []) {
      if (child.url && added.test(child.url)) await chrome.bookmarks.remove(child.id);
      else await walk(child);
    }
  };
  await walk((await chrome.bookmarks.getTree())[0].children[0].children.find((n) => n.title === "Vivarc"));

  const win = await chrome.windows.getCurrent();
  const tabs = await chrome.tabs.query({});
  for (const url of ["https://excalidraw.com/", "https://en.wikipedia.org/wiki/Web_browser", "https://github.com/KASOGIT/vivarc", "https://vivaldi.com/blog/"]) {
    if (!tabs.some((t) => urlOf(t).startsWith(url) && inDefault(t))) await chrome.tabs.create({ windowId: win.id, url, active: false });
  }
  await wait(500);
  // The blog's artwork sits behind the glass panels, so the opacity slider reads.
  const blog = (await chrome.tabs.query({})).find((t) => urlOf(t).startsWith("https://vivaldi.com/blog/") && inDefault(t));
  await chrome.tabs.update(blog.id, { active: true, ...(urlOf(blog) === "https://vivaldi.com/blog/" ? {} : { url: "https://vivaldi.com/blog/" }) });
  await chrome.windows.update(win.id, { left: 100, top: 80, width: 1280, height: 800, focused: true });
  // The theme reset acts on the space on screen, so it runs once Home is back.
  // vm-open-theme toggles, so a pop-up left open by an aborted take is closed first.
  await wait(1500);
  document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await wait(300);
  window.dispatchEvent(new CustomEvent("vm-open-theme"));
  await wait(400);
  const themeReset = document.querySelector(".vm-theme-reset");
  if (!themeReset) throw new Error("theme pop-up did not open: Home keeps the last take's colour");
  themeReset.click();
  await wait(200);
  document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  const spaces = (await vivaldi.prefs.get("vivaldi.workspaces.list")).value || [];
  const tints = { Design: { hue: 330, sat: 48, light: 22 }, Weekend: { hue: 28, sat: 55, light: 22 } };
  for (const w of spaces) if (tints[w.name]) await vm.store.set(`theme:space:${w.id}`, { on: true, grain: 30, ...tints[w.name] });
  return "reset";
})()
