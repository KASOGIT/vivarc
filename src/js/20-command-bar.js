// Vivarc command bar. Opens whenever a blank new tab is created (Cmd+T bound to "New Tab",
// the sidebar "+ New Tab" row). The blank tab is navigated to the choice, or closed on Escape.
(() => {
  const BLANK = /^(chrome|vivaldi):\/\/(newtab|vivaldi-webui\/startpage)/;
  const isBlank = (tab) => BLANK.test(tab.pendingUrl || tab.url || "");
  const startedAt = Date.now();

  // Plain searches and suggestions use the default engine picked in Vivaldi (15-search.js); rows marked with
  // DEFAULT resolve it when they run, so a change in Vivaldi's settings applies at once.
  const search = window.__vm.search;
  const DEFAULT = { name: "Default search" };
  // Built-in search shortcuts (keyword + Tab). Engines from the user's Vivaldi settings win on a clash.
  const SEED = [
    ["az", "Amazon", "https://www.amazon.com/s?k={searchTerms}"],
    ["b", "Bing", "https://www.bing.com/search?q={searchTerms}"],
    ["d", "DuckDuckGo", "https://duckduckgo.com/?q={searchTerms}"],
    ["g", "Google", "https://www.google.com/search?q={searchTerms}"],
    ["gc", "Calendar", "https://calendar.google.com/calendar/u/0/r/search?q={searchTerms}"],
    ["gd", "Drive", "https://drive.google.com/drive/search?q={searchTerms}"],
    ["gh", "GitHub", "https://github.com/search?q={searchTerms}"],
    ["gm", "Gmail", "https://mail.google.com/mail/u/0/#search/{searchTerms}"],
    ["li", "LinkedIn", "https://www.linkedin.com/search/results/all/?keywords={searchTerms}"],
    ["m", "Maps", "https://www.google.com/maps/search/{searchTerms}"],
    ["mdn", "MDN", "https://developer.mozilla.org/en-US/search?q={searchTerms}"],
    ["npm", "npm", "https://www.npmjs.com/search?q={searchTerms}"],
    ["r", "Reddit", "https://www.reddit.com/search/?q={searchTerms}"],
    ["so", "Stack Overflow", "https://stackoverflow.com/search?q={searchTerms}"],
    ["tr", "Translate", "https://translate.google.com/?sl=auto&text={searchTerms}&op=translate"],
    ["w", "Wikipedia", "https://en.wikipedia.org/wiki/Special:Search?search={searchTerms}"],
    ["x", "X", "https://x.com/search?q={searchTerms}"],
    ["yt", "YouTube", "https://www.youtube.com/results?search_query={searchTerms}"],
  ].map(([keyword, name, url]) => ({ keyword, name, url }));
  const CHIP_COLORS = {
    yt: "#ff0000", g: "#4285f4", d: "#de5833", r: "#ff4500", gh: "#24292f", m: "#188038", w: "#636466",
    gm: "#ea4335", gd: "#188038", gc: "#4285f4", li: "#0a66c2", x: "#111111", so: "#f48024", npm: "#cb3837", mdn: "#1b1b1b",
  };

  let engines = SEED;
  (async () => {
    try {
      const reply = await vivaldi.searchEngines.getTemplateUrls();
      const list = (reply.templateUrls || reply)
        .filter((t) => t.keyword && t.url && !t.keyword.startsWith("@"))
        .map((t) => ({ guid: t.guid, keyword: t.keyword, name: t.name, url: t.url }));
      const taken = new Set(list.map((t) => t.keyword.toLowerCase()));
      engines = [...list, ...SEED.filter((e) => !taken.has(e.keyword))];
    } catch (_) {}
  })();

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const SEARCH_SVG =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4-4"/></svg>';
  const ARROW_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  const hostOf = (url) => {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (_) { return ""; }
  };
  const looksLikeUrl = (text) =>
    /^(https?:\/\/|chrome:\/\/|vivaldi:\/\/)/i.test(text) || (/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(text) && !text.includes(" "));
  const toUrl = (text) => (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  const engineUrl = (engine, query) => engine.url.replace(/\{searchTerms\}|%s/, encodeURIComponent(query));
  const suggestionRow = (p) =>
    /^https?:\/\//i.test(p)
      ? { type: "url", url: toUrl(p), label: p, sub: "Open" }
      : { type: "suggest", engine: DEFAULT, query: p, label: p };

  const toast = (message) => window.dispatchEvent(new CustomEvent("vm-toast", { detail: message }));
  const openPage = (url) => chrome.tabs.create({ url });
  const tidy = async () => {
    const done = await window.__vm.tidyTabs?.();
    if (!done) return;
    toast(done.stacks ? `Tidied ${done.tabs} tabs into ${done.stacks} ${done.stacks === 1 ? "stack" : "stacks"}` : "Nothing to tidy");
  };
  const press = (node) => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      const Ctor = type.startsWith("pointer") ? PointerEvent : MouseEvent;
      node.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, view: window, button: 0 }));
    }
  };
  const findDownloadsButton = () => {
    const host = document.querySelector('[data-name="PanelDownloads"]');
    if (host) return host.querySelector("button") || host;
    return [...document.querySelectorAll("#browser button, #browser [role=button]")]
      .find((n) => /download|téléchar/i.test(`${n.title} ${n.getAttribute("aria-label") || ""} ${n.className}`));
  };
  const openDownloads = () => {
    const button = findDownloadsButton();
    if (button) press(button);
    else chrome.downloads?.showDefaultFolder?.();
  };
  const setExtData = async (tab, patch) => {
    const fresh = await chrome.tabs.get(tab.id);
    let ext = {};
    try { ext = JSON.parse(fresh.vivExtData || "{}"); } catch (_) {}
    // Vivaldi merges vivExtData into what the tab has, so a key left out stays; null is what removes it.
    const cleared = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]));
    await chrome.tabs.update(tab.id, { vivExtData: JSON.stringify({ ...ext, ...cleared }) });
  };
  // Split view like Arc's: the page behind the bar and a new tab form a fresh Vivaldi tile group. "row" puts them
  // side by side, "column" one above the other (measured from the rendered panes in Vivaldi 8.2). If the page was
  // already in a group it leaves it. Vivaldi only honours the layout when every tile gets its data at once, so both
  // tabs are written together and once more shortly after. The new tab opens the command bar for its address.
  const splitView = async (tab, layout) => {
    const fresh = await chrome.tabs.get(tab.id);
    const previous = window.__vm.tilingOf(fresh);
    const others = previous
      ? (await chrome.tabs.query({ currentWindow: true })).filter((t) => t.id !== fresh.id && window.__vm.tilingOf(t)?.id === previous.id)
      : [];
    const created = await window.__vm.createBeside({ active: true, index: fresh.index + 1 });
    const id = crypto.randomUUID();
    const write = () => Promise.all([fresh, created].map((t, index) =>
      setExtData(t, { tiling: { id, layout, type: "selection", index } })));
    await write();
    setTimeout(() => write().catch(() => {}), 400);
    if (others.length === 1) await setExtData(others[0], { tiling: undefined });
    else await Promise.all(others.map((t, index) => setExtData(t, { tiling: { ...window.__vm.tilingOf(t), index } })));
  };
  const closeSplitView = async (tab) => {
    const id = window.__vm.tilingOf(tab)?.id;
    const peers = (await chrome.tabs.query({ currentWindow: true })).filter((t) => window.__vm.tilingOf(t)?.id === id);
    await Promise.all(peers.map((t) => setExtData(t, { tiling: undefined })));
  };

  // Dropping a tab on the left, right, top or bottom of the page puts it in a tile group with the active tab. Returns
  // the tiling to write per tab (null removes it), or null when nothing should happen. A group holds at most 4 tabs.
  // The dragged tab leaves its own group, which is dissolved when only one tab would remain. Tabs take their order from
  // tiling.index alone (measured in Vivaldi 8.3).
  const MAX_PANES = 4;
  const tilingOfExt = (t) => {
    try { return JSON.parse(t?.vivExtData || "{}").tiling || null; } catch (_) { return null; }
  };
  const activeSplitLayout = (active, tabs) => {
    const own = tilingOfExt(active);
    if (!own) return null;
    return tabs.filter((t) => tilingOfExt(t)?.id === own.id).length > 1 ? own.layout : null;
  };
  // The page's edges are bands, a quarter of its length but 48 to 180 px deep: in a corner the nearest edge wins, and
  // the side already shown (`held`) reaches 16 px further. The rest of the page is null. An existing split keeps its
  // orientation so the preview matches what Vivaldi will tile; a grid takes tabs left and right.
  const splitDropSide = (x, y, box, activeLayout = null, held = null) => {
    const { left, top, width, height } = box;
    const edges = [["left", x - left, width, "row"], ["right", left + width - x, width, "row"],
      ["top", y - top, height, "column"], ["bottom", top + height - y, height, "column"]];
    const kept = activeLayout === "grid" ? "row" : activeLayout;
    const [near] = edges.filter(([, , , layout]) => !kept || layout === kept)
      .map(([side, depth, length]) => {
        const band = Math.min(length / 2, Math.max(48, Math.min(180, length / 4)));
        return { side, reach: (depth - (side === held ? 16 : 0)) / band };
      }).sort((a, b) => a.reach - b.reach);
    return near.reach <= 1 ? near.side : null;
  };
  const splitDropPlan = ({ active, dragged, side, tabs, newId }) => {
    if (active.id === dragged.id) return null;
    const byIndex = (a, b) => tilingOfExt(a).index - tilingOfExt(b).index;
    const known = (t) => (t.id === active.id ? active : t.id === dragged.id ? dragged : t);
    const inGroup = (id) => tabs.map(known).filter((t) => tilingOfExt(t)?.id === id).sort(byIndex);
    const activeOwn = tilingOfExt(active);
    const activeTiling = activeOwn && inGroup(activeOwn.id).length > 1 ? activeOwn : null;
    const draggedTiling = tilingOfExt(dragged);
    const members = activeTiling ? inGroup(activeTiling.id).filter((t) => t.id !== dragged.id) : [active];
    if (members.length >= MAX_PANES) return null;
    const at = members.findIndex((t) => t.id === active.id);
    const ordered = [...members];
    const before = side === "left" || side === "top";
    ordered.splice(before ? at : at + 1, 0, dragged);
    const layout = activeTiling?.layout || (side === "top" || side === "bottom" ? "column" : "row");
    const plan = ordered.map((t, index) => ({ id: t.id, tiling: { id: newId, layout, type: "selection", index } }));
    if (draggedTiling && draggedTiling.id !== activeTiling?.id) {
      const left = inGroup(draggedTiling.id).filter((t) => t.id !== dragged.id);
      if (left.length === 1) plan.push({ id: left[0].id, tiling: null });
      else left.forEach((t, index) => plan.push({ id: t.id, tiling: { ...tilingOfExt(t), index } }));
    }
    return plan;
  };
  // Applies the plan above to the real tabs, then shows the dragged one. Like splitView, the tiles are written
  // together and once more shortly after, because Vivaldi only honours the layout when every tile gets its data at once.
  const splitDrop = async (activeTab, draggedTab, side) => {
    const [tabs, active, dragged] = await Promise.all([
      chrome.tabs.query({ currentWindow: true }), chrome.tabs.get(activeTab.id), chrome.tabs.get(draggedTab.id)]);
    const newId = crypto.randomUUID();
    const plan = splitDropPlan({ active, dragged, side, tabs, newId });
    if (!plan) return false;
    const write = (entries) => Promise.all(entries.map(({ id, tiling }) => setExtData({ id }, { tiling })));
    await write(plan);
    setTimeout(() => write(plan.filter(({ tiling }) => tiling?.id === newId)).catch(() => {}), 400);
    await chrome.tabs.update(dragged.id, { active: true });
    return true;
  };

  // Quick actions, matched against what is typed. `tab` actions apply to the page behind the bar.
  // The command bar's archived-tabs list is a mode, like a search engine's: chip, Backspace and Escape work the same.
  const ARCHIVED = { name: "Archived Tabs", placeholder: "Search archived tabs…" };
  const ROUTES = { name: "Link Rules", placeholder: "Search link rules…" };
  const ACTIONS = [
    { label: "View History", words: "history visited", run: () => openPage("vivaldi://history") },
    { label: "View Downloads", words: "downloads files", run: openDownloads },
    { label: "View Bookmarks", words: "bookmarks saved", run: () => openPage("vivaldi://bookmarks") },
    { label: "Open Settings", words: "settings preferences options", run: () => openPage("vivaldi://settings") },
    { label: `Create New Space (${window.__vm.workspaces?.CREATE_LABEL || "Ctrl+Cmd+N"})`, words: "space workspace new create add", run: () => toast(window.__vm.workspaces.CREATE_HINT) },
    { label: "Manage Extensions", words: "extensions addons", run: () => openPage("vivaldi://extensions") },
    { label: "Pin This Tab", words: "pin bookmark", tab: true, run: async (tab) => {
      if (await window.__vm.pinTab?.(tab, "Pinned")) toast("Pinned Tab");
    } },
    { label: "Add This Tab to Favorites", words: "favorite pin", tab: true, run: async (tab) => {
      if (await window.__vm.pinTab?.(tab, "Favorites")) toast("Added to Favorites");
    } },
    { label: "Copy Current URL", words: "copy link address share", tab: true, run: (tab) => {
      window.__vm.copyText(tab.url);
      toast("Copied Current URL");
    } },
    { label: "Copy Clean Link", words: "copy link clean trackers strip utm share", tab: true, run: (tab) => {
      window.__vm.copyText(window.__vm.cleanUrl(tab.url));
      toast("Copied Clean Link");
    } },
    { label: "Split View: Side by Side", words: "split tile vertical columns", tab: true, run: (tab) => splitView(tab, "row") },
    { label: "Split View: Top and Bottom", words: "split tile horizontal rows", tab: true, run: (tab) => splitView(tab, "column") },
    { label: "Close Split View", words: "unsplit untile split", tab: true, when: (tab) => !!window.__vm.tilingOf(tab), run: closeSplitView },
    { label: "Duplicate Tab", words: "clone copy", tab: true, run: (tab) => chrome.tabs.duplicate(tab.id) },
    { label: "Mute / Unmute Tab", words: "sound audio silence", tab: true, run: (tab) =>
      chrome.tabs.update(tab.id, { muted: !tab.mutedInfo?.muted }) },
    { label: "Close Tab", words: "quit remove", tab: true, run: (tab) => (window.__vm.closeTabs ? window.__vm.closeTabs(tab.id) : chrome.tabs.remove(tab.id)) },
    { label: "Reopen Closed Tab", words: "restore undo", run: () => chrome.sessions.restore() },
    { label: "Archive Tab", words: "archive stash", tab: true, when: (tab) => !tab.incognito, run: async (tab) => {
      if (await window.__vm.archive.archiveTab(tab)) toast("Archived Tab");
    } },
    { label: "View Archived Tabs", words: "archived archive history restore", mode: ARCHIVED },
    { label: "Always Open This Site Here", words: "always route link rule site space", tab: true,
      when: (tab) => !tab.incognito && !!window.__vm.routes?.siteOf(tab.url), run: async (tab) => {
        const { contains, name } = await window.__vm.routes.addHere(tab);
        toast(`Links to ${contains} now open in ${name}`);
      } },
    { label: "Link Rules", words: "rules route routing links", mode: ROUTES },
    { label: "New Window", words: "open window", run: () => chrome.windows.create({}) },
    { label: "New Private Window", words: "incognito private", run: () => chrome.windows.create({ incognito: true }) },
    { label: "Vivarc Guide", words: "welcome help shortcuts tour start", run: () => {
      const url = window.__vm.config.startUrl;
      if (url) openPage(url);
    } },
    { label: "Vivarc on Reddit", words: "reddit community subreddit forum", run: () => openPage(window.__vm.communityUrl) },
    { label: "Collapse All Folders", words: "close fold folders pinned sidebar", run: () => {
      window.dispatchEvent(new CustomEvent("vm-folders", { detail: "collapse" }));
      toast("Collapsed all folders");
    } },
    { label: "Expand All Folders", words: "open unfold folders pinned sidebar", run: () => {
      window.dispatchEvent(new CustomEvent("vm-folders", { detail: "expand" }));
      toast("Expanded all folders");
    } },
    { label: "Import from Arc", words: "import arc", when: () => !!window.__vmArcImport, run: async () => {
      const { spaces, failed, routes } = await window.__vm.arcImport.run();
      const rules = routes ? `Added ${routes} Arc link ${routes === 1 ? "rule" : "rules"}.` : "";
      if (failed) toast(`Could not import ${failed} Arc ${failed === 1 ? "space" : "spaces"}${spaces ? ` (${spaces} imported)` : ""}. Try again.`);
      else if (!spaces && rules) toast(rules);
      else if (rules) toast(`${spaces === 1 ? "Imported 1 Arc space. A workspace with the same name shows it."
        : `Imported ${spaces} Arc spaces. A workspace with the same name shows each one.`} ${rules}`);
      else toast(!spaces ? "Arc spaces already imported" : spaces === 1
        ? "Imported 1 Arc space. A workspace with the same name shows it."
        : `Imported ${spaces} Arc spaces. A workspace with the same name shows each one.`);
    } },
    { label: "Tidy Tabs", words: "tidy organize organise group stack domain", run: tidy },
    { label: "Close Duplicate Tabs", words: "duplicates dedupe same twice", run: async () => {
      const closed = await window.__vm.closeDuplicateTabs?.();
      if (closed === undefined) return;
      toast(closed ? `Closed ${closed} duplicate ${closed === 1 ? "tab" : "tabs"}` : "No duplicate tabs");
    } },
    { label: "Clear All Tabs", words: "clear close tabs sidebar today", run: () => window.dispatchEvent(new CustomEvent("vm-clear-tabs")) },
    { label: "Vivarc Settings", words: "preferences options configure features toggle glass", run: () => window.dispatchEvent(new CustomEvent("vm-open-settings")) },
    { label: "Edit Theme", words: "color appearance sidebar", run: () => window.dispatchEvent(new CustomEvent("vm-open-theme")) },
  ];
  const ACTION_SVG =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/></svg>';

  let bar = null;
  let input = null;
  let list = null;
  let foot = null;
  let chipHolder = null;
  let targetTab = null;
  let newTab = null; // the new blank tab the bar opened by itself, see onUpdated below
  let mode = null;
  let rows = [];
  let selected = 0;
  let seq = 0;
  let autoCompleted = false;
  let arrowed = false;
  let pick = null;
  let computedFor = null;
  let typed = "";

  // Splits a label into segments, marking every occurrence of each word of the query.
  const highlight = (label, query) => {
    const words = query.trim().split(/\s+/).filter(Boolean);
    const marked = new Array(label.length).fill(false);
    for (const word of words) {
      const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
      for (let m = re.exec(label); m; m = re.exec(label)) marked.fill(true, m.index, m.index + m[0].length);
    }
    const out = [];
    for (let i = 0; i < label.length; i++) {
      const last = out[out.length - 1];
      if (last && last.match === marked[i]) last.text += label[i];
      else out.push({ text: label[i], match: marked[i] });
    }
    return out.length ? out : [{ text: label, match: false }];
  };
  const ENTER_LABEL = {
    tab: "Switch to Tab", action: "Run", engine: "Search with", search: "Search", suggest: "Search",
    bookmark: "Open", history: "Open", url: "Open", archived: "Reopen", route: "Remove",
  };
  const footerHints = (row, platform) => {
    const mac = platform === "mac";
    return [
      ...(row && !(row.type === "search" && !row.query) ? [{ keys: mac ? "↵" : "Enter", label: ENTER_LABEL[row.type] ?? "Open" }] : []),
      { keys: "↑↓", label: "Select" },
      { keys: mac ? "esc" : "Esc", label: "Close" },
    ];
  };
  const renderFoot = () => {
    foot?.replaceChildren(...footerHints(rows[selected] ?? null, window.__vm.platform).map((h) => {
      const item = el("span", "vm-cmd-hint-item");
      item.append(el("kbd", "vm-cmd-key", h.keys), document.createTextNode(h.label));
      return item;
    }));
  };
  const titleOf = (row, query) => {
    const title = el("span", "vm-cmd-title");
    const typedRow = row.label.toLowerCase() === query.trim().toLowerCase();
    title.append(...highlight(row.label, row.type === "engine" || typedRow ? "" : query).map((s) => (s.match
      ? el("mark", "vm-cmd-match", s.text)
      : document.createTextNode(s.text))));
    return title;
  };

  const iconFor = (url, favicon) => {
    const wrap = el("span", "vm-cmd-ico");
    if (favicon) {
      const img = el("img");
      img.src = favicon;
      img.addEventListener("error", () => wrap.replaceChildren(letter(url)));
      wrap.append(img);
    } else {
      wrap.append(letter(url));
    }
    return wrap;
  };
  const letter = (url) => {
    const host = hostOf(url) || "?";
    let hash = 0;
    for (const ch of host) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    const span = el("span", "vm-cmd-letter", host[0].toUpperCase());
    span.style.backgroundColor = `hsl(${hash} 38% 40%)`;
    return span;
  };

  const close = (removeBlank) => {
    const blank = targetTab;
    window.__vm.leave(bar);
    bar = input = list = foot = chipHolder = targetTab = newTab = mode = null;
    rows = [];
    seq++;
    computedFor = null;
    return removeBlank && blank != null ? removeBlankTab(blank) : Promise.resolve();
  };
  // The blank tab the bar was opened for is closed, unless it is all its space has: closing it would leave the space
  // empty and Vivaldi would hand the window to another space's tab (an empty space opens the bar, #89). Nor while it is
  // on screen with every other tab asleep: closing it would wake one.
  const removeBlankTab = async (id) => {
    try {
      const tab = await chrome.tabs.get(id);
      if (!isBlank(tab)) return;
      const space = window.__vm.workspaces?.of(tab) ?? 0;
      const others = (await chrome.tabs.query({ windowId: tab.windowId }))
        .filter((t) => t.id !== id && (window.__vm.workspaces?.of(t) ?? 0) === space);
      if (others.length && !(tab.active && others.every((t) => t.discarded))) await chrome.tabs.remove(id);
    } catch (_) {}
  };

  const go = (url) => {
    const id = targetTab;
    close(false);
    if (id != null) chrome.tabs.update(id, { url, active: true });
    else chrome.tabs.create({ url });
  };

  // Plain searches go to the default engine picked in Vivaldi's settings.
  const defaultSearch = async (query) => {
    const id = targetTab;
    close(false);
    const url = await search.searchUrl(query);
    if (id != null) chrome.tabs.update(id, { url, active: true });
    else chrome.tabs.create({ url });
  };

  const run = (row) => {
    if (!row || (row.type === "search" && !row.query)) return;
    if (row.type === "tab") {
      chrome.tabs.update(row.tab.id, { active: true });
      close(true);
    } else if (row.type === "search") {
      if (row.engine === DEFAULT) defaultSearch(row.query);
      else if (row.engine.guid) search.searchUrl(row.query, row.engine).then(go);
      else go(engineUrl(row.engine, row.query));
    } else if (row.type === "engine") {
      input.value = "";
      setMode(row.engine);
    } else if (row.type === "action" && row.action.mode) {
      setMode(row.action.mode);
    } else if (row.type === "action") {
      // Once the blank tab is gone: Close Tab would otherwise land on it just before it closes.
      close(true).then(() => row.action.run(row.tab)).catch((e) => console.warn("[vivarc] action:", e));
    } else if (row.type === "route") {
      close(true);
      window.__vm.routes.removeRule(row.rule).then(() => toast(`Removed the link rule for ${row.rule.contains}`))
        .catch((e) => console.warn("[vivarc] link rule:", e));
    } else if (row.type === "archived") {
      close(true);
      window.__vm.archive.restore(row.entry).catch((e) => console.warn("[vivarc] restore:", e));
    } else {
      go(row.url);
    }
  };

  const render = () => {
    if (!list) return;
    renderFoot();
    if (!rows.length && mode === ROUTES) {
      list.replaceChildren(el("div", "vm-cmd-empty", input.value.trim() ? "No matching link rules."
        : "No link rules. Run Always Open This Site Here on a page to add one."));
      return;
    }
    if (!rows.length && mode === ARCHIVED) {
      list.replaceChildren(el("div", "vm-cmd-empty", input.value.trim() ? "No matching archived tabs." : "No archived tabs."));
      return;
    }
    if (!rows.length && !input.value.trim()) {
      list.replaceChildren(el("div", "vm-cmd-empty", "Type to search tabs, bookmarks and history, or enter an address."));
      return;
    }
    list.replaceChildren(...rows.map((row, i) => {
      const item = el("div", `vm-cmd-row${i === selected ? " sel" : ""}`);
      if (row.type === "action" || row.type === "engine") {
        const glyph = el("span", "vm-cmd-ico vm-cmd-glyph");
        glyph.innerHTML = ACTION_SVG;
        item.append(glyph, titleOf(row, typed));
      } else if (row.type === "search" || row.type === "suggest") {
        const glyph = el("span", "vm-cmd-ico vm-cmd-glyph");
        glyph.innerHTML = SEARCH_SVG;
        item.append(glyph, el("span", "vm-cmd-title", row.label));
      } else {
        item.append(iconFor(row.url, row.favicon), titleOf(row, typed));
        if (row.sub) item.append(el("span", "vm-cmd-sub", `— ${row.sub}`));
      }
      if (row.type === "tab" || row.type === "action" || row.type === "engine") {
        const hint = el("span", "vm-cmd-hint");
        hint.append(el("span", null, { tab: "Switch to Tab", action: "Run Action", engine: "Tab" }[row.type]));
        const arrow = el("span", "vm-cmd-arrow");
        arrow.innerHTML = ARROW_SVG;
        hint.append(arrow);
        item.append(hint);
      }
      item.addEventListener("mousemove", () => {
        if (selected === i) return;
        selected = i;
        list.querySelector(".sel")?.classList.remove("sel");
        item.classList.add("sel");
        renderFoot();
      });
      item.addEventListener("click", () => run(row));
      return item;
    }));
    list.children[selected]?.scrollIntoView({ block: "nearest" });
  };

  const allTabs = async () =>
    window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true })).filter((t) => !isBlank(t) && t.id !== targetTab);

  const pageBehindBar = async () => {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (active && !isBlank(active) && active.id !== targetTab) return active;
    const last = activeHistory.filter((id) => id !== targetTab).pop();
    return last != null ? chrome.tabs.get(last).catch(() => null) : null;
  };

  // Actions built from user data match only from their start (`starts`), so a folder or profile name cannot push the
  // built-in actions out.
  const withUserActions = () => {
    const pinTo = (window.__vm.pinFolders?.() ?? []).map((f) => ({ label: `Pin to ${f.title || "Untitled"}`, starts: [`Pin to ${f.title || "Untitled"}`], tab: true, run: async (tab) => {
      if (await window.__vm.pinTabTo(tab, f.id)) toast(`Pinned to ${f.title || "Untitled"}`);
    } }));
    const openProfiles = (window.__vm.otherProfiles?.() ?? []).map(({ name, path }) => ({ label: `Open Profile: ${name}`,
      starts: ["Open Profile: ", "Open Profile ", "Profile: ", "Profile "].map((s) => s + name), run: () => window.__vm.openProfile(path) }));
    const at = ACTIONS.findIndex((a) => a.label === "Add This Tab to Favorites") + 1;
    return [...ACTIONS.slice(0, at), ...pinTo, ...ACTIONS.slice(at), ...openProfiles];
  };

  const matchingActions = async (needle) => {
    const hits = withUserActions().filter((a) => a.starts ? a.starts.some((s) => s.toLowerCase().startsWith(needle))
      : `${a.label} ${a.words}`.toLowerCase().split(/\s+/).some((w) => w.startsWith(needle)) || a.label.toLowerCase().includes(needle));
    if (!hits.length) return [];
    const tab = hits.some((a) => a.tab) ? await pageBehindBar() : null;
    return hits.filter((a) => (!a.tab || tab) && (!a.when || a.when(tab))).slice(0, 3)
      .map((action) => ({ type: "action", action, tab, label: action.label }));
  };

  const isPick = (r) => pick && r.type === pick.type && (pick.type === "search" ? r.query === pick.query : r.url === pick.url);

  const compute = async () => {
    const id = ++seq;
    const value = input ? input.value : "";
    const text = value.trim();
    const out = [];
    if (mode === ARCHIVED) {
      const needle = text.toLowerCase();
      (await window.__vm.archive.list())
        .filter((e) => `${e.title} ${e.url}`.toLowerCase().includes(needle))
        .forEach((entry) => out.push({ type: "archived", entry, url: entry.url, label: entry.title || entry.url, sub: hostOf(entry.url) }));
    } else if (mode === ROUTES) {
      const needle = text.toLowerCase();
      (await window.__vm.routes.list())
        .filter((r) => `${r.contains} ${r.spaceName}`.toLowerCase().includes(needle))
        .forEach((rule) => out.push({ type: "route", rule, label: `${rule.contains} → ${rule.spaceName}` }));
    } else if (mode) {
      out.push({ type: "search", engine: mode, query: text, label: text || "%s" });
    } else if (!text) {
      (await allTabs()).slice(0, 7).forEach((tab) =>
        out.push({ type: "tab", tab, url: tab.url, favicon: tab.favIconUrl, label: tab.title || tab.url }));
    } else {
      const needle = text.toLowerCase();
      const seen = new Set();
      const matches = [];
      const add = (row) => {
        const key = row.url.replace(/#.*$/, "");
        if (seen.has(key)) return;
        seen.add(key);
        matches.push(row);
      };
      (await allTabs())
        .filter((t) => `${t.title} ${t.url}`.toLowerCase().includes(needle))
        .slice(0, 4)
        .forEach((tab) => add({ type: "tab", tab, url: tab.url, favicon: tab.favIconUrl, label: tab.title || tab.url }));
      try {
        (await chrome.bookmarks.search(text)).filter((b) => b.url).slice(0, 3)
          .forEach((b) => add({ type: "bookmark", url: b.url, label: b.title || b.url, sub: hostOf(b.url) }));
      } catch (_) {}
      try {
        (await chrome.history.search({ text, maxResults: 4 }))
          .forEach((h) => add({ type: "history", url: h.url, favicon: null, label: h.title || h.url, sub: hostOf(h.url) }));
      } catch (_) {}
      if (id !== seq) return;
      const prefix = matches.find((m) => hostOf(m.url).startsWith(needle));
      const searchRow = { type: "search", engine: DEFAULT, query: text, label: text };
      if (looksLikeUrl(text)) out.push({ type: "url", url: toUrl(text), label: text, sub: "Open" });
      if (prefix) out.push(prefix);
      out.push(searchRow);
      if (needle.length > 1) out.push(...await matchingActions(needle));
      const keyword = !/\s/.test(text) && engines.find((en) => en.keyword.toLowerCase() === needle);
      if (keyword) out.unshift({ type: "engine", engine: keyword, label: `Search ${keyword.name}` });
      out.push(...matches.filter((m) => m !== prefix));
      if (id !== seq) return;
      rows = out.slice();
      selected = Math.max(0, rows.findIndex(isPick));
      pick = null;
      arrowed = false;
      computedFor = value;
      typed = value;
      render();

      const suggest = window.__vm.settings.get("searchSuggestions") && !looksLikeUrl(text) && text.length > 1
        && search.suggestUrl(search.current(), text);
      if (suggest) {
        fetch(suggest)
          .then((r) => r.text())
          .then((body) => {
            if (id !== seq) return;
            const phrases = search.parseSuggestions(body);
            const suggestions = phrases.filter((p) => p && p.toLowerCase() !== needle).slice(0, 4)
              .map(suggestionRow)
              .map((r) => (r.type === "suggest" ? { ...r, type: "search" } : r));
            if (suggestions.length) {
              rows = [...out, ...suggestions];
              render();
            }
          })
          .catch(() => {});
      }
      return;
    }
    if (id !== seq) return;
    rows = out.slice();
    selected = Math.max(0, rows.findIndex(isPick));
    arrowed = false;
    computedFor = value;
    typed = value;
    render();
  };

  const setMode = (engine) => {
    mode = engine;
    chipHolder.replaceChildren();
    if (engine) {
      const chip = el("span", "vm-cmd-chip", engine.name);
      chip.style.backgroundColor = CHIP_COLORS[engine.keyword] || "#5b5670";
      chipHolder.append(chip);
    }
    input.placeholder = engine ? engine.placeholder || "Search…" : "Search or Enter URL…";
    input.value = "";
    computedFor = null;
    compute();
  };

  const autocomplete = async () => {
    const text = input.value;
    if (mode || !text || /\s/.test(text) || !autoCompleted) return;
    const needle = text.toLowerCase();
    const hosts = [
      ...(await chrome.tabs.query({ currentWindow: true })).map((t) => hostOf(t.url)),
      ...((await chrome.bookmarks.search(text).catch(() => [])).map((b) => hostOf(b.url))),
    ];
    const host = hosts.find((h) => h && h.startsWith(needle) && h.length > needle.length);
    if (host && input.value === text) {
      input.value = host;
      input.setSelectionRange(text.length, host.length);
      // The rows still match what was typed, so Enter must not recompute them for the completed host.
      if (computedFor === text) computedFor = host;
    }
  };

  const onKey = async (e) => {
    // The input method's own keys (Enter confirms its characters). The first key of a composition only has keyCode 229.
    // No completion either: writing to the field cancels the composition.
    if (e.isComposing || e.keyCode === 229) { autoCompleted = false; return; }
    if (e.key === "Escape") { e.preventDefault(); close(true); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!rows.length) return;
      selected = (selected + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length;
      arrowed = true;
      render();
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (computedFor !== (input ? input.value : "")) {
        await compute();
        if (!bar) return;
      }
      run(rows[selected]);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const row = arrowed ? rows[selected] : null;
      if (row) {
        if (row.type === "engine") { setMode(row.engine); return; }
        const text = { search: row.query, url: row.label, tab: row.url, bookmark: row.url, history: row.url }[row.type];
        if (text == null) return;
        input.value = text;
        input.setSelectionRange(text.length, text.length);
        pick = row;
        await compute();
        return;
      }
      const completing = autoCompleted && input.selectionStart < input.selectionEnd && input.selectionEnd === input.value.length;
      const keyword = (completing ? input.value.slice(0, input.selectionStart) : input.value).trim().toLowerCase();
      const engine = !mode && keyword && engines.find((en) => en.keyword.toLowerCase() === keyword);
      if (engine) { setMode(engine); return; }
      if (completing) {
        const end = input.value.length;
        input.setSelectionRange(end, end);
        if (!rows[0]?.url || hostOf(rows[0].url) !== input.value) computedFor = null;
      }
      return;
    }
    if (e.key === "Backspace" && mode && !input.value) { e.preventDefault(); setMode(null); return; }
    autoCompleted = e.key.length === 1 && !e.metaKey && !e.ctrlKey;
  };

  // edit: the page's address to edit (Cmd+L). The target is then the page itself: Enter loads into it, and closing
  // the bar never closes it (only a blank tab is closed, see removeBlankTab). windowId: the window of the tab event
  // that asked for the bar, if any; only a normal, focused window opens it.
  const open = async (tabId, { edit = null, windowId = null } = {}) => {
    if (!window.__vm.cssLoaded || window.__vm.settings.isOpen?.()) return false;
    try {
      const win = await chrome.windows.getCurrent();
      const kind = win.vivExtData ? JSON.parse(win.vivExtData).windowType : null;
      if (win.type !== "normal" || (kind && kind !== "normal") || win.focused === false ||
          (windowId != null && windowId !== win.id)) return false;
    } catch (error) {
      console.warn("[vivarc] cannot determine command bar window:", error);
      return false;
    }
    if (!window.__vm.cssLoaded || window.__vm.settings.isOpen?.()) return false;
    // Asked for again while it is up: it keeps the blank tab it opened on.
    if (bar) { targetTab = tabId ?? newTab; return true; }
    targetTab = tabId;
    mode = null;
    computedFor = null;
    autoCompleted = false;
    arrowed = false;
    pick = null;
    bar = el("div");
    bar.id = "vm-cmd";
    const box = el("div", "vm-cmd-box");
    const head = el("div", "vm-cmd-head");
    const glyph = el("span", "vm-cmd-glyph");
    glyph.innerHTML = SEARCH_SVG;
    chipHolder = el("span", "vm-cmd-chips");
    input = el("input");
    input.placeholder = "Search or Enter URL…";
    input.spellcheck = false;
    input.autocomplete = "off";
    head.append(glyph, chipHolder, input);
    list = el("div", "vm-cmd-list");
    foot = el("div", "vm-cmd-foot");
    box.append(head, list, foot);
    bar.append(box);
    // A click outside the box closes the bar and still reaches what it was on in the sidebar (a space, a tab),
    // instead of taking two clicks.
    const PASS = "#vm-panel .vm-row, #vm-panel .vm-fav, #vm-panel .vm-active-pill, .vm-space-bar .vm-space-pill";
    bar.addEventListener("mousedown", (e) => {
      if (e.target !== bar) return;
      close(true);
      document.addEventListener("mouseup", (up) => {
        const target = document.elementFromPoint(up.clientX, up.clientY)?.closest?.(PASS);
        if (target && target === document.elementFromPoint(e.clientX, e.clientY)?.closest?.(PASS)) target.click();
      }, { once: true, capture: true });
    });
    input.addEventListener("keydown", onKey);
    input.addEventListener("input", async () => {
      pick = null;
      await compute();
      autocomplete();
    });
    (document.querySelector("#browser") || document.body).append(bar);
    if (edit != null) {
      input.value = edit;
      input.placeholder = "Search or Enter URL…";
    }
    // Vivaldi may focus its own address field right after (Cmd+L is also its shortcut): the bar takes the focus back.
    const focus = () => { if (!input) return; input.focus(); if (edit && input.value === edit) input.select(); };
    focus();
    setTimeout(focus, 60);
    setTimeout(focus, 250);
    compute();
    window.dispatchEvent(new CustomEvent("vm-command-bar-opened"));
    return true;
  };

  window.__vm.commandBar = { tidy, highlight, footerHints, suggestionRow, splitView, closeSplitView, activeSplitLayout, splitDropSide, splitDropPlan, splitDrop };
  if (!window.addEventListener || !window.__vm?.onShortcut) return;

  window.addEventListener("vm-open-command-bar", () => open(null));
  window.__vm.onShortcut((key) => { if (key === window.__vm.normalise(window.__vm.keys.commandBar)) open(null); });
  // Cmd+L (Ctrl+L on Windows), with "Edit the address in the command bar" on: like Arc, the page's address opens in
  // the bar, centred and selected, to edit or replace; Enter loads it in this tab, Escape leaves the page as it was.
  window.__vm.onShortcut(async (key) => {
    if (!window.__vm.keys.editAddress || key !== window.__vm.normalise(window.__vm.keys.editAddress)) return;
    if (!window.__vm.settings?.get?.("commandBarAddress")) return;
    const [tab] = await chrome.tabs.query({ active: true, windowId: window.vivaldiWindowId });
    if (!tab) return;
    if (bar) close(false);
    open(tab.id, { edit: isBlank(tab) ? "" : (tab.url || "") });
    document.querySelector("#tabs-tabbar-container .UrlBar-UrlField")?.blur();
  });

  let activeHistory = [];
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    activeHistory.push(tabId);
    if (activeHistory.length > 6) activeHistory.shift();
  });
  chrome.tabs.onReplaced?.addListener((added, removed) => { activeHistory = window.__vm.sleep.carry(activeHistory, added, removed); });

  chrome.tabs.onCreated.addListener(async (tab) => {
    // The landing tab of a space switch is not a new-tab request (the sidebar opens the bar on it once it is active).
    if (window.__vm.switchingSpace || Date.now() - startedAt < 5000 || !isBlank(tab) || tab.active === false) return;
    const previous = activeHistory.filter((id) => id !== tab.id).pop();
    if (!(await open(tab.id, { windowId: tab.windowId }))) return;
    newTab = tab.id;
    if (previous != null) {
      setTimeout(() => {
        if (bar && targetTab === tab.id) {
          chrome.tabs.update(previous, { active: true }).then(() => input?.focus(), () => {});
        }
      }, 120);
    }
  });
  // A blank tab can come from a browser agent (Claude in Chrome) as well as from Cmd+T, and nothing at creation tells
  // them apart. When a page loads into it that the bar did not send (go() closes the bar first), the tab was not a
  // new-tab request: step aside and give it back the front the bar took for the previous tab.
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (!bar || targetTab !== tabId || newTab !== tabId || !change.url || BLANK.test(change.url)) return;
    close(false);
    chrome.tabs.update(tabId, { active: true }).catch(() => {});
  });
  // That blank tab can also go by itself: the page it was to replace asked "Leave site?" and the user stayed.
  chrome.tabs.onRemoved.addListener((tabId) => { if (bar && newTab === tabId) close(false); });
  console.log("[vivarc] command bar started");
})();
