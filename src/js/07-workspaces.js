// Arc's Spaces on top of Vivaldi Workspaces: which workspace a tab is in, the list of spaces for the space bar,
// where switching to a space goes, and which pinned-links folder belongs to which space.
// A workspace is not a login: all of them share the profile's cookies (profiles are the isolation boundary).
(() => {
  const ARC_PREFIX = "Arc - ";
  const BLANK = /^(chrome|vivaldi):\/\/(newtab|vivaldi-webui\/startpage)/;

  // Vivaldi keeps the workspace id in the tab's vivExtData JSON; no key means the default space (id 0).
  const of = (tab) => {
    try { return Number(JSON.parse(tab?.vivExtData || "{}").workspaceId) || 0; } catch (_) { return 0; }
  };
  const tabsIn = (tabs, id) => tabs.filter((t) => of(t) === id);
  const activeId = (tabs) => {
    const active = tabs.find((t) => t.active);
    return active ? of(active) : 0;
  };

  // What the sidebar lists: the active space's tabs. With no known workspace everything is one space, so a failed
  // read of the list never hides tabs.
  const scope = (tabs, list) => {
    if (!list?.length) return { active: 0, tabs };
    const active = activeId(tabs);
    return { active, tabs: tabsIn(tabs, active) };
  };

  // Without any workspace there is only one space, so no bar.
  const items = (list, defaultName) => {
    if (!list?.length) return [];
    return [{ id: 0, name: defaultName, emoji: "", icon: "" },
      ...list.map((w) => ({ id: w.id, name: w.name, emoji: w.emoji || "", icon: w.icon || "" }))];
  };

  // Where a tab's "Move to Space" menu entries go: every space but the one it is in.
  const moveTargets = (list, defaultName, tab) => items(list, defaultName).filter((i) => i.id !== of(tab));

  // Where switching to a space lands: its most recently used tab (Vivaldi then switches the workspace by itself).
  const recentTab = (tabs, id) => mostRecent(tabsIn(tabs, id));
  const mostRecent = (own) => {
    if (!own.length) return null;
    return own.reduce((best, t) => ((t.lastAccessed ?? 0) > (best.lastAccessed ?? 0) ||
      ((t.lastAccessed ?? 0) === (best.lastAccessed ?? 0) && t.index > best.index) ? t : best));
  };

  // Before the active tab closes from the sidebar or the command bar: the most recent page of its space that is still
  // awake, to activate first. A sleeping page is never woken by a close. Closing the tab outright lets Vivaldi activate
  // the next tab of its strip, asleep or not and often in another space, which it shows until stayIn brings the space
  // back (a visible switch and return). null when the active tab stays open or its space has no page awake (landing
  // then says where to go). oneSpace: no workspace is known, so every tab counts, as in scope.
  const successor = (tabs, closingIds, oneSpace = false) => {
    const closing = new Set(closingIds);
    const active = tabs.find((t) => t.active);
    if (!active || !closing.has(active.id)) return null;
    const pages = tabs.filter((t) => !closing.has(t.id) && !t.discarded && !BLANK.test(t.pendingUrl || t.url || ""));
    return oneSpace ? mostRecent(pages) : recentTab(pages, of(active));
  };

  // Before the active tab closes as the last page awake in its space: the blank landing tab the space keeps, or
  // { create: true } when it has none, so Vivaldi neither wakes a sleeping page nor leaves the space. null when the
  // active tab stays open or a page of its space is awake (successor).
  const landing = (tabs, closingIds, oneSpace = false) => {
    const closing = new Set(closingIds);
    const active = tabs.find((t) => t.active);
    if (!active || !closing.has(active.id) || successor(tabs, closingIds, oneSpace)) return null;
    const blanks = tabs.filter((t) => !closing.has(t.id) && BLANK.test(t.pendingUrl || t.url || ""));
    const tab = oneSpace ? mostRecent(blanks) : recentTab(blanks, of(active));
    return tab ? { tab } : { create: true };
  };

  // After the active tab of space `closed` closes or leaves the window, Vivaldi may activate a tab of another space
  // (and the sidebar follows it there). Arc stays in the space: returns the tab to bring back, { empty: true } when
  // the space has no tab left, or null when nothing needs doing. A page wins over the blank landing tab an empty
  // space keeps; with only that left, the caller opens the command bar on it.
  const stayIn = (tabs, closed, removedIds = new Set()) => {
    const active = tabs.find((t) => t.active);
    if (!active || of(active) === closed) return null;
    const left = tabs.filter((t) => !removedIds.has(t.id));
    const pages = left.filter((t) => !BLANK.test(t.pendingUrl || t.url || ""));
    const tab = recentTab(pages, closed) ?? recentTab(left, closed);
    return tab ? { tab } : { empty: true };
  };

  const label = (folder) => folder.title.startsWith(ARC_PREFIX) ? folder.title.slice(ARC_PREFIX.length) : folder.title;
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

  // folders: every bookmark folder that holds a Pinned folder, in bookmark order. A workspace takes the folder with
  // its name; the default space is the first folder nobody claims (the only one, if all are claimed).
  const assign = (folders, list) => {
    const byId = {};
    const used = new Set();
    for (const w of list || []) {
      const found = folders.find((f) => !used.has(f.id) && same(label(f), w.name));
      if (found) { byId[w.id] = found; used.add(found.id); }
    }
    return { default: folders.find((f) => !used.has(f.id)) ?? folders[0] ?? null, byId };
  };

  // A tab opened while a space is active joins it. Vivaldi does not do this for tabs a mod or a command bar opens,
  // so they would land in the default space. Returns the new vivExtData, or null when nothing needs writing.
  // Every window runs its own copy of the mod and sees the tabs of all windows, so only this window's tabs are stamped.
  const stamp = (tab, activeSpace, windowId) => {
    if (!activeSpace || tab?.windowId !== windowId) return null;
    let data;
    try { data = JSON.parse(tab?.vivExtData || "{}") || {}; } catch (_) { data = {}; }
    if ("workspaceId" in data) return null;
    return JSON.stringify({ ...data, workspaceId: activeSpace });
  };

  // Vivaldi opens new tabs in the workspace it last activated, and activating a tab of another space (a space tile,
  // a favorite, the tab switcher) does not change it: a pin clicked in space B then opened in space A. Returns the
  // space to activate in Vivaldi when this window's active tab is in another one than `told`, else null.
  const follow = (tab, told, windowId) => (tab?.windowId === windowId && of(tab) !== told ? of(tab) : null);

  // A mod can neither create a workspace (Vivaldi reads its list once) nor press a shortcut for the user: events a
  // mod dispatches never reach Vivaldi's shortcut handler. So the install binds "Create New Workspace" to this chord,
  // and the + tile and the command bar tell the user to press it.
  const CREATE_KEY = window.__vm.keys?.spaceNew || "ctrl+meta+n";
  const KEY_NAMES = { win: { ctrl: "Ctrl", meta: "Win", alt: "Alt", shift: "Shift" },
    linux: { ctrl: "Ctrl", meta: "Super", alt: "Alt", shift: "Shift" } }[window.__vm.platform]
    || { ctrl: "Ctrl", meta: "Cmd", alt: "Option", shift: "Shift" };
  const chordLabel = (combo) => window.__vm.keyLabel?.(combo) || combo.split("+").map((k) => KEY_NAMES[k] || k.toUpperCase()).join("+");
  const CREATE_LABEL = chordLabel(CREATE_KEY);
  const CREATE_HINT = `Press ${CREATE_LABEL} to create a space`;

  // Vivaldi has no extension API to change workspaces, only its own store. Its webpack chunk array lives on the
  // background page (chrome.extension.getBackgroundPage), not on the window the mod runs in, and its push hands out the module
  // list; the module that defines removeWorkspace is found by its source and loaded
  // only if it already ran. The manager (Vivaldi 8.3) has setName(id, name), setIcon(id, index) and setEmoji(id, emoji)
  // besides removeWorkspace(windowId, id). Returns it, or null when Vivaldi no longer looks like this.
  const findManager = (chunks) => {
    try {
      let load;
      chunks.push([[Symbol("vivarc")], {}, (require) => { load = require; }]);
      for (const [id, factory] of Object.entries(load?.m || {})) {
        if (!String(factory).includes("removeWorkspace(")) continue;
        let exported;
        try { exported = load(id); } catch (_) { continue; }
        for (const key of Object.keys(exported || {})) {
          const manager = exported[key];
          if (typeof manager?.removeWorkspace === "function") return manager;
        }
      }
    } catch (_) {}
    return null;
  };
  const findRemover = (chunks) => {
    const manager = findManager(chunks);
    return manager ? (windowId, workspaceId) => manager.removeWorkspace(windowId, workspaceId) : null;
  };

  // What a rename changes: the workspace takes the new name and its pinned folder follows (keeping "Arc - " if it
  // has it). A typed "Arc -" prefix is dropped, since the folder keeps its own. Null when there is nothing to change,
  // {taken: true} when another space (`taken` holds their names) already uses the name.
  const renamePlan = (currentName, folderTitle, input, taken = []) => {
    const name = String(input ?? "").trim().replace(/^Arc -\s*/, "").trim();
    if (!name || name === currentName) return null;
    if (taken.some((other) => same(other, name))) return { taken: true };
    const folder = folderTitle == null ? null : folderTitle.startsWith(ARC_PREFIX) ? ARC_PREFIX + name : name;
    return { name, folderTitle: folder };
  };

  // A space shows one emoji: the first whole character of the text, so a flag, a skin tone or a family stays in one piece.
  const firstGrapheme = (text) => {
    const trimmed = String(text ?? "").trim();
    if (!trimmed) return "";
    return new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(trimmed)[Symbol.iterator]().next().value.segment;
  };

  const removalLabel = (name, tabCount) =>
    `Delete \u201c${name}\u201d${tabCount ? ` and close its ${tabCount} ${tabCount === 1 ? "tab" : "tabs"}` : ""}`;

  // Vivaldi's own tab actions, found the same way as the remover: the object its menus and shortcuts call. Returns null
  // when Vivaldi no longer looks like this.
  const findActions = (chunks, method) => {
    try {
      let load;
      chunks.push([[Symbol("vivarc-actions")], {}, (require) => { load = require; }]);
      for (const [id, factory] of Object.entries(load?.m || {})) {
        if (!String(factory).includes("setActiveWorkspace:")) continue;
        let exported;
        try { exported = load(id); } catch (_) { continue; }
        for (const key of Object.keys(exported || {})) {
          if (typeof exported[key]?.[method] === "function") return exported[key];
        }
      }
    } catch (_) {}
    return null;
  };

  // Vivaldi's own "activate workspace" action, the one its Workspaces menu uses.
  // Activating a tab of another workspace switches only when the space has a tab; an empty space has none, and on
  // Vivaldi 8.3 a tab created with a workspaceId in vivExtData lands in the current space (the id is ignored).
  // Returns (windowId, id) => Promise, or null without Vivaldi's actions.
  const findSwitcher = (chunks) => {
    const actions = findActions(chunks, "setActiveWorkspace");
    return actions && ((windowId, workspaceId) => actions.setActiveWorkspace(windowId, workspaceId || undefined));
  };

  // Vivaldi's own close (Cmd+W, its menu, a gesture, whatever key it is on) picks the next tab itself, asleep or not,
  // and wakes it before a mod hears of the close. So its closePage hands the tab on screen in this window to
  // close(tabId), and does the rest itself: several tabs, a tab in the background, one pinned in Vivaldi (its setting
  // says whether that closes), and a close with options, a step of something else Vivaldi does (it goes to another tab
  // next). All windows share closePage and each adds a hook. Vivaldi runs no other close, in any window, until the one
  // before settles, and a window that is gone settles nothing: taking the hook away settles what it had started.
  // Returns what takes the hook away, or null without Vivaldi's actions (its close then stays as it is).
  const onClose = (chunks, windowId, close) => {
    const actions = findActions(chunks, "closePage");
    if (!actions) return null;
    let leave;
    const left = new Promise((done) => { leave = done; });
    const hook = (pages, options) => {
      const page = pages?.size === 1 ? pages.first() : pages;
      if (options || !page?.active || page.pinned || page.windowId !== windowId) return hook.under(pages, options);
      return Promise.race([close(page.id), left]);
    };
    hook.under = actions.closePage;
    actions.closePage = hook;
    return () => {
      leave();
      if (actions.closePage === hook) { actions.closePage = hook.under; return; }
      let above = actions.closePage;
      while (above && above.under !== hook) above = above.under;
      if (above) above.under = hook.under;
    };
  };

  // The space an archived tab goes back to: its own if it still exists (the default space 0 always does), else the one on screen.
  const resolve = (space, list, active) => (space === 0 || (list || []).some((w) => w.id === space) ? space : active);
  window.__vm.workspaces = { of, resolve, tabsIn, activeId, scope, items, moveTargets, recentTab, stayIn, successor, landing, label, assign, stamp, follow, findRemover, findSwitcher, onClose, renamePlan, firstGrapheme, findManager, removalLabel, CREATE_HINT, CREATE_LABEL };
})();
