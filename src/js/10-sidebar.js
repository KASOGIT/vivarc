// Vivarc sidebar: favorites grid on top, then one scrollable panel (pinned folders, divider,
// open tabs). The data lives in a bookmarks folder that has a "Favorites" and a "Pinned" subfolder
// (created on first run, or produced by `vivarc import-arc`). Vivaldi's own tab strip is hidden.
(() => {
  const cfg = window.__vm.config;
  const BLANK = /^(chrome|vivaldi):\/\/(newtab|vivaldi-webui\/startpage)/;
  const bottomToolbar = () => (window.__vm.settings.get("compactBottomBar") ? 35 : 64);

  const store = window.__vm.store;
  const openFolders = new Set();
  const keptPins = new Map(); // by folder id, the links a folded folder still lists, as foldedStacks for the stacks
  const seedIcons = window.__vmIcons || {};
  let icons = {};
  const saveOpen = () => store.set("open", [...openFolders]);
  const state = { space: null, defaultSpace: null, folders: [], favs: null, pinned: null, trash: null, tabs: [], allTabs: [], bound: new Map(),
    profiles: [], renameId: null, workspaces: [], active: 0 };
  const spacesOf = window.__vm.workspaces;
  // Removes the tabs, and says whether the user chose to stay on one of them. On Vivaldi 8.3 the remove then never
  // settles: only this event tells.
  const staysAfterRemove = async (ids) => {
    const answered = vivaldi.tabsPrivate.onBeforeUnloadDialogClosed;
    let onAnswer;
    const stays = new Promise((done) => {
      onAnswer = (_windowId, tabId, leaves) => { if (!leaves && ids.includes(tabId)) done(true); };
    });
    answered?.addListener(onAnswer);
    try {
      return await Promise.race([chrome.tabs.remove(ids).then(() => false), stays]);
    } finally {
      answered?.removeListener(onAnswer);
    }
  };
  // Every tab the sidebar or the command bar closes goes through here, and the one Cmd+W closes (workspaces.onClose):
  // when the active tab is among them, the most recent page still awake in its space is activated first, so Vivaldi
  // neither wakes a sleeping one nor shows another space in between (workspaces.successor). With no page awake, the
  // space's blank landing tab, or a new one, takes the focus and the command bar opens on it (workspaces.landing).
  // A page can ask "Leave site?". Staying on it takes back the new tab, unless it shows a page by then.
  // Resolves to false when the user stayed, true otherwise.
  const closeTabs = async (ids) => {
    const list = [].concat(ids);
    const tabs = window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true }));
    const oneSpace = !state.workspaces?.length;
    const next = spacesOf.successor(tabs, list, oneSpace);
    const landing = spacesOf.landing(tabs, list, oneSpace);
    if (next) await chrome.tabs.update(next.id, { active: true }).catch(() => {});
    else if (landing?.tab) await chrome.tabs.update(landing.tab.id, { active: true }).catch(() => {});
    const made = landing?.create && await chrome.tabs.create({}).catch(() => null);
    if (await staysAfterRemove(list)) {
      const unused = made && await chrome.tabs.get(made.id).catch(() => null);
      if (unused && BLANK.test(unused.pendingUrl || unused.url || "")) await chrome.tabs.remove(unused.id).catch(() => {});
      return false;
    }
    if (landing) window.dispatchEvent(new CustomEvent("vm-open-command-bar"));
    return true;
  };
  window.__vm.closeTabs = closeTabs;
  let panel = null;
  let renderedSpace = null;
  let spaceAnimations = [];

  const reducedMotion = () => !!document.querySelector("#browser")?.classList.contains("vm-reduce-motion");
  const scrollBehavior = () => (reducedMotion() ? "auto" : "smooth");

  // A short transition when the space changes, on the existing surfaces only: the switch itself is not delayed
  // (Vivaldi shows the page at once), a new switch cancels the previous animation, and Reduce Motion turns it off.
  const animateSpaceChange = () => {
    spaceAnimations.forEach((animation) => animation.cancel());
    spaceAnimations = [];
    if (reducedMotion()) return;
    const page = document.querySelector("#webpage-stack");
    if (panel?.animate) spaceAnimations.push(panel.animate(
      [{ opacity: 0.72, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
      { duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
    ));
    if (page?.animate) spaceAnimations.push(page.animate(
      [{ opacity: 0.9 }, { opacity: 1 }],
      { duration: 180, easing: "ease-out" }
    ));
  };

  const SPEAKER = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>';
  const ICON_SOUND = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SPEAKER}<path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg>`;
  const ICON_MUTED = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SPEAKER}<path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/></svg>`;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };

  const pinLinks = window.__vm.pins;
  const { sameSite } = pinLinks;

  const originOf = (url) => {
    try { return new URL(url).origin; } catch (_) { return ""; }
  };

  const letterIcon = (url) => {
    let host = "?";
    try { host = new URL(url).hostname.replace(/^www\./, "") || (url.startsWith("file:") ? "vivarc" : "?"); } catch (_) {}
    let hash = 0;
    for (const ch of host) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    const span = el("span", "vm-letter", host[0].toUpperCase());
    span.style.backgroundColor = `hsl(${hash} 38% 40%)`;
    return span;
  };

  const iconEl = (url, live) => {
    const wrap = el("span", "vm-ico");
    const origin = originOf(url);
    const sources = [live, icons[origin], seedIcons[origin]].filter(Boolean);
    const next = () => {
      const src = sources.shift();
      if (!src) {
        // Nothing known yet (a pin never opened here, a tab restored without its icon): show the letter, then
        // swap in the icon from Vivaldi's own favicon database if it has one for this site.
        wrap.replaceChildren(letterIcon(url));
        historyIcon(url).then((found) => {
          if (!found) return;
          const img = el("img");
          img.src = found;
          wrap.replaceChildren(img);
        });
        return;
      }
      const img = el("img");
      img.addEventListener("error", next);
      img.src = src;
      wrap.replaceChildren(img);
    };
    next();
    return wrap;
  };

  const leaves = (node) =>
    node.children ? node.children.flatMap(leaves) : [node];

  const hasPinnedChild = (n) => n.children?.some((c) => c.children && c.title === "Pinned");
  // A space folder in the trash is not a space: a deleted space, or a new one with the same name, would find it again.
  const findSpaces = (nodes) => nodes.flatMap((n) => n.trash === true ? [] : hasPinnedChild(n) ? [n] : n.children ? findSpaces(n.children) : []);

  // The tab that belongs to a pin or favorite stays bound to it wherever it navigates (see 08-pins.js).
  const boundTab = (node) => state.bound.get(node.id);
  const isAway = (tab, node) => !!tab && pinLinks.away(tab, node.url);

  // Re-read the tab right before writing: Vivaldi keeps its own keys in the same field.
  const writeExt = async (tabId, patch) => {
    const local = state.tabs.find((t) => t.id === tabId);
    if (local) local.vivExtData = pinLinks.patched(local, patch);
    try {
      const fresh = await chrome.tabs.get(tabId);
      if (pinLinks.needsWrite(fresh, patch)) await chrome.tabs.update(tabId, { vivExtData: pinLinks.patched(fresh, patch) });
    } catch (_) {}
  };

  // A pin opened from the sidebar, or sent back to its pinned page, remembers where it landed after the site's redirects.
  const recordHome = (tabId, node, again = false) => {
    const loads = [];
    const done = () => {
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.webNavigation.onCommitted.removeListener(onCommitted);
    };
    const learn = async (left) => {
      done();
      try {
        const patch = pinLinks.landing(await chrome.tabs.get(tabId), node, again, left);
        if (patch) writeExt(tabId, patch);
      } catch (_) {}
    };
    const onUpdated = (id, change) => { if (id === tabId && change.status === "complete") learn(false); };
    const onCommitted = (load) => {
      if (load.tabId !== tabId || load.frameId !== 0) return;
      loads.push(load.transitionQualifiers);
      if (pinLinks.leftPinned(loads)) learn(true);
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.webNavigation.onCommitted.addListener(onCommitted);
    setTimeout(done, 60000);
  };

  const openPin = async (node, active = true) => {
    const tab = await chrome.tabs.create({ url: node.url, active });
    recordHome(tab.id, node);
    await writeExt(tab.id, { [pinLinks.PIN]: node.id });
    return tab;
  };

  // A favorite has one tab for every space, like Arc's: when its tab is in another space, it comes to this one
  // instead of a second tab opening (a tab in a split view is left where it is, and Vivarc switches to it).
  const isFavorite = (node) => !!state.favs && node.parentId === state.favs.id;
  const favoriteTabElsewhere = (node) => isFavorite(node)
    ? state.allTabs.find((t) => pinLinks.pinOf(t) === node.id && spacesOf.of(t) !== state.active) ?? null
    : null;
  const focusOrOpen = async (node) => {
    const tab = boundTab(node);
    if (tab) { chrome.tabs.update(tab.id, { active: true }); return; }
    const elsewhere = favoriteTabElsewhere(node);
    if (elsewhere) {
      try {
        if (window.__vm.tilingOf(elsewhere)) await chrome.tabs.update(elsewhere.id, { active: true });
        else await moveTabToSpace(elsewhere.id, state.active);
        refresh(false);
        return;
      } catch (e) { console.warn("[vivarc] favorite tab:", e); }
    }
    openPin(node);
  };

  // Vivaldi 8.3 moves a tab between workspaces only with tabsPrivate.move (what its "Move to Workspace" menu does);
  // writing workspaceId into vivExtData is ignored. The default space is "no workspace": workspaceId null (0 or
  // "window" leave the tab where it is). The moved tab becomes active, in the space on screen.
  const moveTabToSpace = async (tabId, id, activate = true) => {
    const tab = await chrome.tabs.get(tabId);
    if (spacesOf.of(tab) === id) return;
    await vivaldi.tabsPrivate.move({ tabIds: [tab.id], target: "last", tweaks: ["do-not-reparent"], workspaceId: id || null });
    if (activate) await chrome.tabs.update(tab.id, { active: true });
  };
  const defaultSpaceName = () => (state.defaultSpace ? spacesOf.label(state.defaultSpace) : "Home");
  window.__vm.spaceName = (id) => (id === 0 ? defaultSpaceName() : state.workspaces.find((w) => w.id === id)?.name ?? "");

  // A link from another app that a link rule (14-routes.js) sends to another space goes there: moved when the space
  // has tabs, else opened on the landing tab of a switch to it (tabsPrivate.move refuses an empty space). The URL is
  // held like a reopened tab, so the tab a switch may create is neither routed again nor stamped.
  // One at a time: two links to an empty space would both switch to it, and the second switch drops the first page.
  let routing = Promise.resolve();
  const routeTab = (tab) => (routing = routing.catch(() => {}).then(() => routeOne(tab)));
  const routeOne = async (tab) => {
    const url = tab.pendingUrl || tab.url || "";
    const target = await window.__vm.routes.spaceFor(url);
    if (target == null || target === spacesOf.of(tab)) return false;
    const others = window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true })).filter((t) => t.id !== tab.id);
    reopening.add(url);
    try {
      if (spacesOf.tabsIn(others, target).length) await moveTabToSpace(tab.id, target);
      else {
        await switchSpace({ id: target }, { force: true, url });
        routedAway.add(tab.id);
        await chrome.tabs.remove(tab.id);
      }
    } finally { reopening.delete(url); }
    return true;
  };

  const backToPin = async (tab, node) => {
    await chrome.tabs.update(tab.id, { url: node.url });
    recordHome(tab.id, node, true);
  };

  // The page you are on moves to a regular tab and the pinned tab goes back to its pinned page.
  const separate = async (tab, node) => {
    await window.__vm.createBeside({ url: tab.url, index: tab.index + 1 });
    await backToPin(tab, node);
  };

  const bindTabs = () => {
    if (!state.space) { state.bound = new Map(); return; }
    // Only links the sidebar shows can own a tab: the favorites grid shows the top level of Favorites, so a link in
    // a folder inside Favorites (never drawn) must not take a tab, or that tab would be shown nowhere.
    const favTiles = state.favs ? state.favs.children.filter((c) => !c.children) : [];
    const pins = [...favTiles, ...(state.pinned ? leaves(state.pinned) : [])]
      .map((n) => ({ id: n.id, url: n.url }));
    const allIds = state.folders.flatMap((f) => leaves(f)).map((n) => n.id);
    const { bound, writes } = pinLinks.plan(state.tabs, pins, allIds);
    state.bound = bound;
    for (const { tabId, patch } of writes) writeExt(tabId, patch);
  };

  // Favorites are shared by every space (like Arc's); Pinned belongs to the space on screen.
  const ensureFolder = async (name) => {
    const owner = name === "Favorites" ? state.defaultSpace : state.space;
    const existing = owner.children.find((c) => c.children && c.title === name);
    if (existing) return existing;
    return chrome.bookmarks.create({ parentId: owner.id, title: name, index: 0 });
  };

  // An archived tab goes back to its space. Vivaldi 8.3 refuses tabsPrivate.move into a space with no tab ("invalid
  // workspaceId"), so an empty space is switched to and its landing tab opens the page. Otherwise the onCreated stamp
  // would put the new tab in the space on screen, so it is held off while the tab is moved.
  // URLs being opened in another space (one per link, links can arrive together), and tabs closed once their page was
  // opened there, which leftSpace must not take as the user closing the active tab.
  const reopening = new Set();
  const routedAway = new Set();
  window.__vm.reopenInSpace = async (url, space) => {
    const target = spacesOf.resolve(space, state.workspaces, state.active);
    if (target === state.active) return chrome.tabs.create({ url });
    const tabs = window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true }));
    if (!spacesOf.tabsIn(tabs, target).length) return switchSpace({ id: target }, { url });
    reopening.add(url);
    let tab = null;
    try {
      tab = await chrome.tabs.create({ url, active: false });
      const moved = await vivaldi.tabsPrivate.move({ tabIds: [tab.id], target: "last", tweaks: ["do-not-reparent"], workspaceId: target || null });
      if (moved?.success === false) throw new Error(moved.message);
      await chrome.tabs.update(tab.id, { active: true });
    } catch (e) {
      // The entry stays archived: drop the half-opened tab so a retry does not open a second copy.
      if (tab) chrome.tabs.remove(tab.id).catch(() => {});
      throw e;
    } finally { reopening.delete(url); }
  };
  window.__vm.pinTab = async (tab, kind) => {
    if (!state.space) return false;
    const parent = kind === "Favorites" ? await ensureFolder("Favorites") : (state.pinned || await ensureFolder("Pinned"));
    await chrome.bookmarks.create({ parentId: parent.id, title: tab.title, url: tab.url });
    return true;
  };

  window.__vm.pinFolders = () => pinLinks.folders(state.pinned);

  window.__vm.pinTabTo = async (tab, folderId) => {
    pinLinks.folderPath(state.pinned, folderId).forEach((id) => openFolders.add(id));
    saveOpen();
    const existing = pinLinks.pinFor(tab, state.pinned ? leaves(state.pinned) : [], state.bound);
    if (existing) await chrome.bookmarks.move(existing.id, { parentId: folderId });
    else await chrome.bookmarks.create({ parentId: folderId, title: tab.title, url: tab.url });
    return true;
  };

  const copy = window.__vm.copyText;

  // Removing goes to Vivaldi's bookmark trash, so it can be undone from there.
  const discard = (node) => {
    if (state.trash) return chrome.bookmarks.move(node.id, { parentId: state.trash.id });
    return node.children ? chrome.bookmarks.removeTree(node.id) : chrome.bookmarks.remove(node.id);
  };

  // The color and icon of the groups, by folder or stack id (09-looks.js). A stack's color is not here: it is Vivaldi's own.
  const { COLORS, ICONS, put, fromField } = window.__vm.looks;
  let looks = new Map();
  const looksChannel = new BroadcastChannel("vivarc-looks");
  const loadLooks = async () => { looks = await store.get("looks", new Map()); };
  const reloadLooks = async () => { await loadLooks(); refresh(false); };
  const setLook = async (id, change) => {
    looks = put(looks, id, change);
    refresh(false);
    await store.update("looks", (saved) => put(saved, id, change), new Map());
    looksChannel.postMessage(null);
    await reloadLooks(); // a read for another window's change may have come back without this one
  };

  const cloneTree = async (node, parentId, suffix = "") => {
    const made = await chrome.bookmarks.create({
      parentId, title: `${node.title}${suffix}`, ...(node.children ? {} : { url: node.url }),
    });
    if (looks.has(node.id)) await setLook(made.id, looks.get(node.id));
    for (const child of node.children ?? []) await cloneTree(child, made.id);
  };

  const newFolder = async (parent) => {
    const target = parent ?? state.pinned ?? await ensureFolder("Pinned");
    openFolders.add(target.id);
    saveOpen();
    const made = await chrome.bookmarks.create({ parentId: target.id, title: "New Folder" });
    state.renameId = made.id;
  };

  // ---- context menu ----
  // A click on the page goes to the page, never to this document: a clear shield under the menu catches it, so a
  // click anywhere closes the menu.
  let menu = null;
  let submenus = []; // the ones open beside it, outermost first
  let shield = null;
  let hovering = 0;
  const closeSubmenus = (depth) => submenus.splice(depth).forEach(({ node, item }) => { item.classList.remove("vm-open"); window.__vm.leave(node); });
  const closeMenu = () => { clearTimeout(hovering); closeSubmenus(0); window.__vm.leave(menu); menu = null; shield?.remove(); shield = null; };
  const inMenu = (node) => [menu, ...submenus.map((sub) => sub.node)].some((n) => n.contains(node));
  const addMenu = (node, left, top) => {
    (document.querySelector("#browser") || document.body).append(node);
    node.style.left = `${Math.max(8, Math.min(left, window.innerWidth - node.offsetWidth - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(top, window.innerHeight - node.offsetHeight - 8))}px`;
  };
  const openMenu = (node, left, top) => {
    closeMenu();
    menu = node;
    shield = el("div", "vm-menu-shield");
    shield.addEventListener("mousedown", (e) => { e.preventDefault(); closeMenu(); });
    shield.addEventListener("contextmenu", (e) => { e.preventDefault(); closeMenu(); });
    (document.querySelector("#browser") || document.body).append(shield);
    addMenu(node, left, top);
  };
  // items: [label, action, danger, {color, checked}], or [] for a line. An action that is a list opens beside the item.
  const menuNode = (items, depth = 0) => {
    const node = el("div", "vm-menu");
    node.addEventListener("mouseenter", () => clearTimeout(hovering));
    for (const [label, action, danger, { color, checked } = {}] of items) {
      if (!label) { node.append(el("div", "vm-menu-sep")); continue; }
      const nested = Array.isArray(action);
      const item = el("div", `vm-menu-item${danger ? " danger" : ""}${nested ? " vm-more" : ""}${checked ? " vm-checked" : ""}`, label);
      if (color != null) {
        const dot = el("span", "vm-menu-dot");
        dot.dataset.color = color;
        item.prepend(dot);
      }
      const show = () => {
        if (submenus[depth]?.item === item) { closeSubmenus(depth + 1); return; }
        closeSubmenus(depth);
        if (!nested) return;
        const sub = menuNode(action, depth + 1), box = item.getBoundingClientRect();
        item.classList.add("vm-open");
        submenus.push({ node: sub, item });
        addMenu(sub, box.right + 4, box.top - 7);
        // No room on the right: to the left, and further submenus go on that way.
        const left = box.left - sub.offsetWidth - 4;
        if (sub.offsetLeft < box.right || (node.offsetLeft < menu.offsetLeft && left >= 8)) sub.style.left = `${Math.max(8, left)}px`;
      };
      // A moment's rest, so the way to an open submenu can cross the items beside it.
      item.addEventListener("mouseenter", () => { clearTimeout(hovering); hovering = setTimeout(show, 120); });
      item.addEventListener("click", () => { if (nested) show(); else { closeMenu(); action(); } });
      node.append(item);
    }
    return node;
  };
  const showMenu = (event, items) => {
    event.preventDefault();
    event.stopPropagation();
    openMenu(menuNode(items), event.clientX, event.clientY);
  };
  // The icons, and a field that finds one by name or takes an emoji.
  // Linux has no emoji picker that every desktop opens with the same keys.
  const EMOJI_PICKER = { mac: "Ctrl+Cmd+Space opens the emoji picker", win: "Win+. opens the emoji picker" }[window.__vm.platform];
  const pickIcon = (head, current, pick) => {
    const node = el("div", "vm-menu vm-icon-pick");
    const field = el("input", "vm-preview-field");
    field.placeholder = "Search or paste an emoji";
    field.title = EMOJI_PICKER ?? "";
    field.spellcheck = false;
    const grid = el("div", "vm-icon-grid");
    const done = (icon) => { closeMenu(); pick(icon); };
    const tiles = Object.entries(ICONS).map(([name, svg]) => {
      const tile = el("button", `vm-icon-tile${name === current ? " vm-checked" : ""}`);
      tile.title = name;
      tile.innerHTML = svg;
      tile.addEventListener("click", () => done(name));
      return tile;
    });
    const list = () => grid.replaceChildren(...tiles.filter((tile) => tile.title.includes(field.value.trim().toLowerCase())));
    field.addEventListener("input", () => { const emoji = fromField(field.value); emoji ? done(emoji) : list(); });
    field.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return;
      e.stopPropagation();
      if (e.key === "Enter" && !e.isComposing && field.value.trim()) grid.firstElementChild?.click();
    });
    list();
    node.append(field, grid);
    const box = head.getBoundingClientRect();
    openMenu(node, box.left, box.bottom + 4);
    field.focus();
  };
  // The menu line for the look of a group. paint(color): saves its color.
  const customizeItem = (id, { color, icon }, paint) => ["Customize", [
    [icon ? "Change Icon…" : "Add Icon…", () => pickIcon(headOf(id), icon, (name) => setLook(id, { icon: name }))],
    ...(icon ? [["Remove Icon", () => setLook(id, { icon: "" })]] : []),
    ["Color", [
      ["None", () => paint(""), false, { color: "", checked: !color }],
      [],
      ...COLORS.map(([key, label]) => [label, () => paint(key), false, { color: key, checked: key === color }]),
    ]],
  ]];
  const outside = (e) => { if (menu && !inMenu(e.target)) closeMenu(); };
  document.addEventListener("mousedown", outside, true);
  document.addEventListener("focusin", outside, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
  // The icon field stays: its emoji may come from the emoji picker or another app.
  window.addEventListener("blur", () => { if (!menu?.contains(document.activeElement)) closeMenu(); preview.close(); });
  // With the focus in the page, Escape comes only this way: the engine's own keydown listener does not see it.
  window.__vm?.onShortcut((key) => {
    if (key !== "esc") return;
    if (dragging.active()) { dragging.cancel(); return; }
    closeMenu();
    preview.close();
    clearSelection();
  });

  // ---- drag and drop (09-dragging.js) ----
  // The window a chrome.tabs event belongs to, or undefined when the event does not say.
  const eventWindowId = (ev, [first, second, third]) => ({
    onCreated: first?.windowId, onUpdated: third?.windowId, onActivated: first?.windowId,
    onRemoved: second?.windowId, onMoved: second?.windowId, onAttached: second?.newWindowId, onDetached: second?.oldWindowId,
  })[ev];
  // While a pointer button is held on the panel, re-renders wait: replacing the pressed node between mousedown and
  // mouseup swallows the click.
  let pressing = false;
  let refreshAfterPress = false;
  const released = () => {
    if (!pressing) return;
    pressing = false;
    if (refreshAfterPress) { refreshAfterPress = false; refresh(false); }
  };
  // Dropping a tab, pin or favorite near the left, right, top or bottom edge of the page splits it in next to the active tab.
  // An overlay over #webview-container shows where; it is there only when the drop would do something.
  let pageDrop = null;
  const removePageDrop = () => { pageDrop?.node.remove(); pageDrop = null; };
  const splitDragged = (payload) => payload.type === "tab" ? payload.tab : boundTab(payload.node) ?? favoriteTabElsewhere(payload.node);
  let lifted = null; // the payload of the drag under way
  const showPageDrop = async (payload) => {
    const container = document.querySelector("#webview-container");
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!container || !active || lifted !== payload || pageDrop || payload.stack || (payload.type === "bm" && !payload.url)) return;
    const dragged = splitDragged(payload) ?? { id: -1 };
    const plan = window.__vm.commandBar.splitDropPlan({ active, dragged, side: "right", tabs: state.allTabs, newId: "" });
    if (!plan) return;
    const area = container.getBoundingClientRect();
    // An auto-hidden sidebar floats over the page: the overlay stops at its edge so the sidebar keeps its drops.
    const bar = document.querySelector("#tabs-container.left, #tabs-container.right")?.getBoundingClientRect();
    let [from, to] = [area.left, area.right];
    if (bar?.width && bar.right > from && bar.left < to) {
      if (bar.left + bar.width / 2 < (from + to) / 2) from = bar.right;
      else to = bar.left;
    }
    const box = { left: from, top: area.top, width: to - from, height: area.height };
    const label = el("div", "vm-split-label");
    label.append(el("span", "vm-split-mark", "◫"), el("span", "", ""));
    const zone = el("div", "vm-split-zone");
    zone.append(label);
    const node = el("div", "vm-split-drop");
    node.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
    node.append(zone);
    const activeLayout = window.__vm.commandBar.activeSplitLayout(active, state.allTabs);
    const over = (x, y) => {
      if (x < box.left || x > box.left + box.width || y < box.top || y > box.top + box.height) { delete node.dataset.side; return null; }
      const side = window.__vm.commandBar.splitDropSide(x, y, box, activeLayout, node.dataset.side);
      if (!side) { delete node.dataset.side; return "off"; }
      node.dataset.side = side;
      label.lastChild.textContent = `Add ${side} split`;
      return side;
    };
    pageDrop = { node, over };
    (document.querySelector("#browser") || document.body).append(node);
  };
  const dropOnPage = async (payload) => {
    const { side } = pageDrop.node.dataset;
    removePageDrop();
    const [current] = await chrome.tabs.query({ active: true, currentWindow: true });
    let target = splitDragged(payload), placed = true;
    if (!target) target = await openPin(payload.node, false);
    else if (payload.type === "bm" && !boundTab(payload.node)) await moveTabToSpace(target.id, state.active, false);
    else placed = false;
    if (!await window.__vm.commandBar.splitDrop(current, target, side) && placed) await chrome.tabs.update(target.id, { active: true });
  };
  const dragging = window.__vm.dragEngine({
    panel: () => panel,
    scroller: () => view.body,
    lifted: (payload) => { lifted = payload; closeMenu(); showPageDrop(payload); },
    ended: () => { lifted = null; pressing = false; removePageDrop(); refresh(true); },
    page: { over: (x, y) => pageDrop?.over(x, y), drop: dropOnPage },
  });

  // What is dragged: tabs, a whole stack (it has `stack`), a pin or favorite, or a pinned folder.
  const isFolder = (d) => d.type === "bm" && !!d.node.children;
  const single = (d) => !d.stack && !isFolder(d); // a group has no place among the favorites
  const listable = (d) => d.type === "tab" || leaves(d.node).length > 0; // an empty folder has no tab to list
  const insertPinned = async (data, parentId, index) => {
    if (data.stack) { await pinStack(data.stack, data.tabs, parentId, index); return; }
    if (data.type === "bm") {
      await chrome.bookmarks.move(data.node.id, { parentId, ...(index == null ? {} : { index }) });
      return;
    }
    const known = [...(state.pinned ? leaves(state.pinned) : []), ...(state.favs ? leaves(state.favs) : [])];
    let at = index;
    for (const tab of data.tabs) {
      const existing = known.find((n) => sameSite(tab.url, n.url) && n.url === tab.url);
      const place = { parentId, ...(at == null ? {} : { index: at }) };
      const node = existing ? await chrome.bookmarks.move(existing.id, place) : await chrome.bookmarks.create({ ...place, title: tab.title, url: tab.url });
      if (at != null) at = node.index + 1;
    }
  };
  const openBehind = async (url) => {
    const made = await window.__vm.createBeside({ url, active: false });
    const data = spacesOf.stamp(made, state.active, made.windowId); // now: the drop looks for it in this space
    return data ? chrome.tabs.update(made.id, { vivExtData: data }) : made;
  };
  // The pin's tab, or a new one, goes on as an open tab.
  const unpin = async (node) => {
    const tab = boundTab(node);
    discard(node);
    return tab ?? openBehind(node.url);
  };
  // A stack and a pinned folder are the same group, pinned or not. While one becomes the other the sidebar waits: a
  // render halfway would bind the tabs to the new links by their address, or list them twice.
  let regrouping = false;
  let regrouped = Promise.resolve(); // settles when the last one is done
  const regroup = async (failed, change) => {
    if (regrouping) return; // the group still shows until it is done: a second click would open its tabs twice
    regrouping = true;
    const { promise, resolve } = Promise.withResolvers();
    regrouped = promise;
    try { await change(); } catch (e) {
      console.warn("[vivarc] group:", e);
      toast(failed);
    } finally { regrouping = false; resolve(); refresh(true); }
  };
  const pinStack = (stack, tabs, parentId, index) => regroup("Could not pin the stack.", async () => {
    const folder = await chrome.bookmarks.create({ parentId, ...(index == null ? {} : { index }), title: stackTitle(tabs) });
    const links = [];
    try {
      for (const tab of tabs) {
        const url = tab.url || tab.pendingUrl; // a link with no address would be a folder
        links.push(await chrome.bookmarks.create({ parentId: folder.id, title: tab.title || url, url }));
      }
      await ungroupTabs(tabs.map((t) => t.id));
    } catch (e) {
      await chrome.bookmarks.removeTree(folder.id);
      throw e;
    }
    const kept = foldedStacks.get(stack);
    await setLook(folder.id, { color: stacksOf.colorOf(tabs), icon: looks.get(stack)?.icon });
    if (kept) keptPins.set(folder.id, links.filter((_, i) => kept.includes(tabs[i].id)).map((link) => link.id));
    else { openFolders.add(folder.id); saveOpen(); }
    for (const [i, { id, url }] of links.entries()) await writeExt(tabs[i].id, { [pinLinks.PIN]: id, [pinLinks.HOME]: pinLinks.norm(url) });
  });
  // A sleeping tab comes back only if its address was committed, and shows no name if its title was not known yet.
  const sleepOnceKnown = async (id) => {
    const check = async () => {
      const tab = await chrome.tabs.get(id).catch(() => null);
      if (tab && !(tab.url && (tab.status === "complete" || (tab.title && !tab.url.includes(tab.title))))) return;
      chrome.tabs.onUpdated.removeListener(onUpdated);
      if (tab && window.__vm.sleep.sleepable([tab], await chrome.tabs.query({ currentWindow: true })).length) chrome.tabs.discard(id).catch(() => {});
    };
    const onUpdated = (changed) => { if (changed === id) check(); };
    chrome.tabs.onUpdated.addListener(onUpdated);
    setTimeout(() => chrome.tabs.onUpdated.removeListener(onUpdated), 60000);
    check();
  };
  // place(ids) puts the tabs where they were dropped. A link with no tab gets one that is put to sleep, last: a tab
  // changes id when it falls asleep. The folder goes to the trash once its tabs are in place. If one of its links
  // cannot be a tab (a bookmarklet), it stays as it was.
  const unpinFolder = (node, place, stacked = true) => regroup("Could not unpin the folder.", async () => {
    const links = leaves(node), tabs = [], fresh = [];
    try {
      for (const link of links) {
        const tab = boundTab(link);
        tabs.push(tab ?? await openBehind(link.url));
        if (!tab) fresh.push(tabs.at(-1).id);
      }
      const ids = tabs.map((t) => t.id);
      if (stacked && ids.length > 1) {
        const grouped = tabs.filter((t) => stacksOf.groupOf(t)).map((t) => t.id);
        if (grouped.length) await ungroupTabs(grouped);
        const { group } = await makeStack(tabs);
        const { color, icon } = looks.get(node.id) ?? {};
        if (node.title || color) await vivaldi.tabsPrivate.setGroupProperties({ groupExtId: group, ...(node.title && { groupTitle: node.title }), ...(color && { groupColor: color }) });
        await setLook(group, { icon });
        if (!openFolders.has(node.id)) foldedStacks.set(group, ids.filter((_, i) => keptPins.get(node.id)?.includes(links[i].id)));
      }
      await place(ids);
    } catch (e) {
      await chrome.tabs.remove(fresh);
      throw e;
    }
    await discard(node);
    fresh.forEach(sleepOnceKnown);
  });
  const moveBeside = async (ids, anchor, after) => {
    const all = (await chrome.tabs.query({ currentWindow: true })).sort((a, b) => a.index - b.index).map((t) => t.id);
    for (const { id, index } of window.__vm.dragPlan.moveBlock(all, ids, anchor, after)) await chrome.tabs.move(id, { index });
  };
  // Beside the row of an open tab, which counts a stack as one row. An index move leaves the tabs in their stack.
  const placeStack = async (ids, zone, beside) => {
    await loadTabs();
    const row = stacksOf.layout(state.tabs.filter(isLoose)).map((e) => e.tabs ?? [e.tab]).find((tabs) => tabs.some((t) => t.id === beside));
    if (!row) return;
    const above = zone === "before"; // the list shows the highest index first
    await moveBeside(ids, row.at(above ? -1 : 0).id, above);
  };
  // Drops tabs, a pin as a tab or a group as a stack beside an open tab: in its stack (`stack`), which a group then
  // joins, or in the main list, where a stack counts as one row. Moving a tab by index neither puts it in a stack nor
  // takes it out: tabsPrivate.move does.
  const dropInTabs = async (zone, data, beside, stack) => {
    if (isFolder(data)) return unpinFolder(data.node, (ids) => (stack || ids.length === 1 ? placeTabs(zone, ids, beside, stack) : placeStack(ids, zone, beside)), !stack);
    const ids = data.type === "bm" ? [(await unpin(data.node)).id] : data.tabs.map((t) => t.id);
    return data.stack && !stack ? placeStack(ids, zone, beside) : placeTabs(zone, ids, beside, stack);
  };
  const placeTabs = async (zone, ids, beside, stack) => {
    await loadTabs();
    const byId = (id) => state.tabs.find((t) => t.id === id);
    if (stack && ids.some((id) => stacksOf.groupOf(byId(id)) !== stack)) {
      const elsewhere = ids.filter((id) => !["", stack].includes(stacksOf.groupOf(byId(id))));
      if (elsewhere.length && ids.length > 1) await ungroupTabs(elsewhere); // else the moves below put them back in the stack they left
      await regroupTabs({ tabIds: ids, target: beside, workspaceId: spacesOf.of(byId(beside)) || null,
        tweaks: zone === "after" ? ["below"] : [], debug: "Vivarc.dropInStack" });
      if (ids.length === 1) return; // several land in an order of Vivaldi's: they are put right below
    }
    const stacked = stack ? [] : ids.filter((id) => stacksOf.groupOf(byId(id)));
    if (stacked.length) await unstack(stacked);
    let next = beside, side = zone;
    for (const id of ids) {
      await loadTabs();
      const rows = stack ? state.tabs.filter((t) => stacksOf.groupOf(t) === stack).map((t) => [t.index])
        : stacksOf.layout(state.tabs.filter(isLoose)).map((e) => (e.type === "stack" ? e.tabs.map((t) => t.index) : [e.tab.index]));
      const at = rows.findIndex((r) => r.includes(byId(next)?.index));
      const index = window.__vm.dragPlan.tabIndex(at + (side === "after" ? 1 : 0), rows, byId(id).index);
      if (at >= 0 && index !== null) await chrome.tabs.move(id, { index });
      [next, side] = [id, "after"];
    }
  };
  // Resting on a tab's row with other tabs stacks them with it, or splits the one that is dragged with it. A tab in a
  // stack only offers the split: beside it is in its stack already.
  const restOnTab = (data, tab, stack) => {
    if (data.type !== "tab" || data.stack || data.tabs.some((t) => t.id === tab.id)) return null;
    const plan = data.count === 1 && window.__vm.commandBar.splitDropPlan({ active: liveTab(tab), dragged: data.tab, side: "right", tabs: state.allTabs, newId: "" });
    return { stack: !stack, split: plan && plan[0].tiling.layout };
  };
  const dropOnTab = async (zone, data, tab, stack) => {
    if (["left", "right", "top", "bottom"].includes(zone)) return window.__vm.commandBar.splitDrop(liveTab(tab), data.tab, zone);
    if (zone !== "stack") return dropInTabs(zone, data, tab.id, stack?.id);
    const { tabs } = data;
    await stackTabs([liveTab(tab), ...tabs]);
    await loadTabs();
    await dropInTabs("after", { type: "tab", tabs }, tab.id, stacksOf.groupOf(liveTab(tab)));
  };
  // On the line above the open tabs or on New Tab: the top of the list.
  const dropOnTop = async (_zone, data) => {
    const first = stacksOf.layout(state.tabs.filter(isLoose))[0];
    const dragged = data.type === "tab" ? data.tabs.map((t) => t.id) : [];
    if (first) await dropInTabs("before", data, first.type === "stack" ? window.__vm.dragPlan.staying(first.tabs.map((t) => t.id), dragged) : first.tab.id);
    else if (isFolder(data)) await unpinFolder(data.node, ([top, ...rest]) => moveBeside(rest, top, true));
    else await unpin(data.node);
  };

  // ---- sound: like Arc, a tab that plays sound (or was muted) shows a speaker that mutes it ----
  const isMuted = (tab) => !!tab?.mutedInfo?.muted;
  const toggleMute = (tab) => chrome.tabs.update(tab.id, { muted: !isMuted(tab) }).catch(() => {});
  const muteItem = (tab) => [isMuted(tab) ? "Unmute Tab" : "Mute Tab", () => toggleMute(tab)];
  // The menu line that puts tabs to sleep, or nothing when none of them can.
  const sleepItem = (label, tabs) => {
    const { sleepable } = window.__vm.sleep;
    const list = sleepable(tabs, state.allTabs);
    if (!list.length) return [];
    return [[label(list.length), async () => {
      // Read again: a tab may have started playing, or come on screen, while the menu was open.
      const all = await chrome.tabs.query({ currentWindow: true });
      const now = all.filter((t) => list.some((l) => l.id === t.id));
      for (const t of sleepable(now, all)) chrome.tabs.discard(t.id).catch(() => {});
    }]];
  };
  const soundButton = (tab) => {
    if (!tab?.audible && !isMuted(tab)) return [];
    const b = el("span", `vm-sound${isMuted(tab) ? " muted" : ""}`);
    b.innerHTML = isMuted(tab) ? ICON_MUTED : ICON_SOUND;
    b.title = isMuted(tab) ? "Unmute tab" : "Mute tab";
    b.addEventListener("click", (e) => { e.stopPropagation(); toggleMute(tab); });
    b.addEventListener("auxclick", (e) => e.stopPropagation()); // a middle click on a tab row closes the tab
    return [b];
  };

  // ---- rows ----
  const actIcon = (path) => `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const ICON_CLOSE = actIcon("M1.5 1.5l9 9M10.5 1.5l-9 9");
  const ICON_MINUS = actIcon("M1.5 6h9");
  const ICON_BACK = actIcon("M4.5 1.5 1.5 4.5l3 3M1.5 4.5H8a2.75 2.75 0 0 1 0 5.5H5.5");
  const ICON_TIDY = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.5 5.5 11.4 11l5.6 2-5.6 2-1.9 5.5L7.6 15 2 13l5.6-2zM18 2l1 2.9 3 1.1-3 1.1-1 2.9-1-2.9L14 6l3-1.1zM19 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2L16 18l2.2-.8z"/></svg>`;
  const ICON_CLEAR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5"/></svg>`;
  // An icon on the divider. Its name opens beside it under the pointer (CSS).
  const dividerButton = (name, label, icon, onClick) => {
    const b = el("span", name);
    const ico = el("span", "vm-clear-ico");
    ico.innerHTML = icon;
    b.append(el("span", "vm-clear-label", label), ico);
    b.addEventListener("click", onClick);
    return b;
  };
  const actionButton = (icon, title, onClick) => {
    const b = el("span", "vm-act");
    b.innerHTML = icon;
    b.title = title;
    b.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
    return b;
  };

  // Enter and a click away hand `onDone` the trimmed text, Escape hands it null.
  const editTitle = (field, title, onDone) => {
    field.value = title;
    field.focus();
    field.select();
    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      onDone(commit ? field.value.trim() : null);
    };
    field.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return; // the input method's own key
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    field.addEventListener("blur", () => finish(true));
    field.addEventListener("click", (e) => e.stopPropagation());
  };
  const saveTitle = (node, title) => {
    if (title && title !== node.title) chrome.bookmarks.update(node.id, { title });
    else refresh(true);
  };
  const startRename = (titleEl, node) => {
    const field = el("input", "vm-rename");
    titleEl.replaceWith(field);
    editTitle(field, node.title, (title) => saveTitle(node, title));
  };
  // A field floating over the sidebar: a render while you type leaves it alone.
  const floatField = (left, top, width, title, onDone) => {
    const field = el("input", "vm-rename-float");
    field.style.left = `${left}px`;
    field.style.top = `${top}px`;
    field.style.width = `${width}px`;
    (document.querySelector("#browser") || document.body).append(field);
    editTitle(field, title, (value) => { field.remove(); onDone(value); });
  };
  // A favorite tile only shows its icon, so its name is edited in a field floating under its row of the grid.
  const renameFavorite = (tile, node) => {
    const grid = tile.closest(".vm-favs");
    if (!grid) return;
    const box = grid.getBoundingClientRect();
    floatField(box.left, tile.getBoundingClientRect().bottom + 6, box.width, node.title, (title) => saveTitle(node, title));
  };

  const bookmarkMenu = (node, isFav) => (e) => {
    const tab = boundTab(node);
    showMenu(e, [
      ["Open in New Tab", () => chrome.tabs.create({ url: node.url })],
      ["Copy Link", () => copy(node.url)],
      ["Rename…", () => { state.renameId = node.id; refresh(true); }],
      ...(isAway(tab, node) ? [
        [isFav ? "Back to Favorite Page" : "Back to Pinned Page", () => backToPin(tab, node)],
        ["Separate From Pinned Tab", () => separate(tab, node)],
      ] : []),
      [isFav ? "Move to Pinned" : "Move to Favorites", async () => {
        const target = isFav ? state.pinned : await ensureFolder("Favorites");
        if (target) chrome.bookmarks.move(node.id, { parentId: target.id });
      }],
      ...(tab ? [muteItem(tab), ...sleepItem(() => "Unload", [tab]), ["Close Tab", () => closeTabs(tab.id)]] : []),
      [],
      [isFav ? "Remove from Favorites" : "Remove from Pinned", () => discard(node), true],
    ]);
  };

  const pinnedLink = (node, outer) => {
    const row = el("div", "vm-row vm-link");
    row.dataset.nodeId = node.id;
    row.style.paddingLeft = "8px";
    const tab = boundTab(node);
    const away = isAway(tab, node);
    row.title = away ? `${node.title || node.url}\n${tab.url}` : node.url;
    if (tab?.active) row.classList.add("active");
    if (away) row.classList.add("away");
    // Away, the icon is also the way back: it turns into an arrow under the pointer, so the end of the row keeps one button.
    let icon = iconEl(node.url, away ? undefined : tab?.favIconUrl);
    if (away) {
      const home = el("span", "vm-ico vm-home");
      home.append(icon, actionButton(ICON_BACK, "Back to pinned page", () => backToPin(tab, node)));
      icon = home;
    }
    row.append(icon);
    if (away) row.append(el("span", "vm-away-mark", "/"));
    const title = el("span", "vm-title", away ? (tab.title || tab.url) : (node.title || node.url));
    row.append(title, ...soundButton(tab));
    const trailing = pinLinks.minusAction(!!tab, away, window.__vm.settings.get("closeAwayPin"));
    if (trailing === "remove") row.append(actionButton(ICON_CLOSE, "Remove from Pinned", () => discard(node)));
    else if (trailing === "separate") row.append(actionButton(ICON_MINUS, "Separate From Pinned Tab", () => separate(tab, node)));
    else row.append(actionButton(ICON_MINUS, "Close tab", () => closeTabs(tab.id)));
    row.addEventListener("click", () => focusOrOpen(node));
    row.addEventListener("contextmenu", bookmarkMenu(node, false));
    dragging.source(row, { type: "bm", node, url: node.url });
    dragging.target(row, { outer, onDrop: (zone, data) => insertPinned(data, node.parentId, node.index + (zone === "after" ? 1 : 0)) });
    if (state.renameId === node.id) {
      state.renameId = null;
      setTimeout(() => startRename(title, node), 0);
    }
    return row;
  };

  // The row of a group, a stack of open tabs or a pinned folder: its title, which folds and unfolds it, and its rows
  // under it. look: its {color, icon}. rows(head): the rows. close: [label, action], if there is something to close. outer: the header of the
  // group it is in, if any.
  const groupRow = ({ id, title, look, count, close, rows, isOpen, toggle, menu, payload, accept, outer, onDrop }) => {
    const wrap = el("div", "vm-tab-stack");
    const head = el("div", "vm-row vm-stack-head");
    head.setAttribute("role", "button");
    head.tabIndex = 0;
    head.title = title;
    const glyph = el("span", "vm-glyph vm-stack-glyph");
    if (look.icon && !ICONS[look.icon]) glyph.textContent = look.icon; // an emoji
    else glyph.innerHTML = ICONS[look.icon] ?? STACK_ICON;
    if (COLORS.some(([key]) => key === look.color)) wrap.dataset.color = glyph.dataset.color = look.color; // the glyph too: a drag shows the header alone
    head.append(glyph, el("span", "vm-title", title), el("span", "vm-stack-count", count ? String(count) : ""), ...(close ? [actionButton(ICON_CLOSE, ...close)] : []));
    const content = el("div", "vm-stack-content");
    content.append(...rows(() => head));
    dragging.source(head, payload);
    dragging.target(head, {
      into: true,
      accept,
      box: wrap,
      outer: outer && (() => (isOpen() ? null : outer())),
      place: (zone) => (zone === "after" && isOpen() ? [content, content.firstChild] : [wrap.parentNode, zone === "before" ? wrap : wrap.nextSibling]),
      onDrop,
    });
    head.addEventListener("click", () => toggle(wrap));
    head.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); head.click(); } });
    head.addEventListener("contextmenu", (e) => showMenu(e, menu()));
    preview.watch(head, id);
    wrap.append(head, content);
    return wrap;
  };

  // Its links go up to where it was.
  const ungroupFolder = async (node) => {
    for (const child of [...node.children].reverse()) await chrome.bookmarks.move(child.id, { parentId: node.parentId, index: node.index });
    await discard(node);
  };
  // The links of a folder that have a tab, the only ones it can still list when it is folded.
  const openLinks = (node) => leaves(node).filter(boundTab).map((link) => ({ id: link.id, active: !!boundTab(link).active }));
  // Folding never rebuilds a folder either: every pinned row is shown or shrunk in place.
  const paintPinned = () => {
    const rows = new Map([...view.pinned.querySelectorAll("[data-node-id]")].map((row) => [row.dataset.nodeId, row]));
    const keptOf = (node) => {
      if (openFolders.has(node.id)) return null;
      keptPins.set(node.id, stacksOf.shownRows(keptPins.get(node.id) ?? [], openLinks(node)));
      return keptPins.get(node.id);
    };
    for (const { id, hidden, fold } of stacksOf.foldTree(state.pinned?.children ?? [], keptOf)) {
      const row = rows.get(id);
      if (!row) continue;
      row.inert = hidden;
      row.classList.toggle("vm-folded", hidden);
      if (!fold) continue;
      row.parentNode.dataset.fold = fold;
      row.setAttribute("aria-expanded", String(openFolders.has(id)));
    }
  };

  const pinnedNode = (node, outer) => {
    if (!node.children) return pinnedLink(node, outer);
    const links = leaves(node);
    const tabs = links.map(boundTab).filter(Boolean);
    const close = () => closeTabs(tabs.map((t) => t.id));
    const isOpen = () => openFolders.has(node.id);
    const look = looks.get(node.id) ?? {};
    const wrap = groupRow({
      id: node.id,
      title: node.title || "Untitled",
      look,
      count: links.length,
      close: tabs.length ? ["Close tabs", close] : null,
      rows: (head) => node.children.map((child) => pinnedNode(child, head)),
      isOpen,
      toggle: () => {
        const kept = stacksOf.clickHead(isOpen() ? null : keptPins.get(node.id) ?? [], openLinks(node));
        if (kept) { openFolders.delete(node.id); keptPins.set(node.id, kept); } else openFolders.add(node.id);
        saveOpen();
        paintPinned();
      },
      menu: () => [
        ["New Nested Folder…", () => newFolder(node)],
        ["Rename…", () => { state.renameId = node.id; refresh(true); }],
        ["Copy All Links", () => copy(links.map((l) => l.url).join("\n"))],
        ["Open All in New Tabs", () => links.forEach((l) => chrome.tabs.create({ url: l.url, active: false }))],
        ["Duplicate", () => cloneTree(node, node.parentId, " copy")],
        ...sleepItem(() => "Sleep Tabs", tabs),
        [],
        ...(links.length ? [["Unpin Folder", () => dropOnTop(null, { type: "bm", node })]] : []),
        customizeItem(node.id, look, (color) => setLook(node.id, { color })),
        ["Ungroup Folder", () => ungroupFolder(node)],
        ...(tabs.length ? [["Close Tabs", close]] : []),
        ["Delete", () => discard(node), true],
      ],
      payload: { type: "bm", node, url: "" },
      outer,
      onDrop: async (zone, data) => {
        if (zone === "into") {
          openFolders.add(node.id);
          saveOpen();
          await insertPinned(data, node.id, null);
        } else if (zone === "after" && isOpen()) await insertPinned(data, node.id, 0);
        else await insertPinned(data, node.parentId, node.index + (zone === "before" ? 0 : 1));
      },
    });
    const head = wrap.firstElementChild;
    head.dataset.nodeId = node.id;
    if (state.renameId === node.id) {
      state.renameId = null;
      setTimeout(() => startRename(head.querySelector(".vm-title"), node), 0);
    }
    return wrap;
  };

  // The favorite the current series of quick clicks began on: not its speaker, nor a menu's shield over it.
  let clicksBeganOn = null;
  document.addEventListener("mousedown", (e) => {
    if (e.detail === 1) clicksBeganOn = e.target.closest(".vm-sound") ? null : e.target.closest(".vm-fav")?.dataset.favId ?? null;
  }, true);

  const favTile = (node) => {
    const tile = el("div", "vm-fav");
    tile.dataset.favId = node.id;
    tile.title = node.title || node.url;
    const tab = boundTab(node);
    const away = isAway(tab, node);
    if (tab?.active) tile.classList.add("active");
    if (away) tile.classList.add("away");
    tile.append(iconEl(node.url, away ? undefined : (tab || favoriteTabElsewhere(node))?.favIconUrl), ...soundButton(tab));
    // The first click may have rebuilt the tile, so a dblclick event cannot be counted on. A tab it brought from
    // another space may not be bound here yet.
    tile.addEventListener("click", (e) => {
      const known = boundTab(node) ?? favoriteTabElsewhere(node);
      const action = pinLinks.favoriteClick(e.detail, clicksBeganOn === node.id, isAway(known, node));
      if (action === "go") focusOrOpen(node);
      else if (action === "reset") backToPin(known, node);
    });
    tile.addEventListener("contextmenu", bookmarkMenu(node, true));
    dragging.source(tile, { type: "bm", node, url: node.url });
    dragging.target(tile, { grid: true, accept: single, onDrop: (zone, data) => insertPinned(data, node.parentId, node.index + (zone === "after" ? 1 : 0)) });
    if (state.renameId === node.id) {
      state.renameId = null;
      setTimeout(() => renameFavorite(tile, node), 0);
    }
    return tile;
  };

  // ---- tab stacks and selecting several tabs (#122) ----
  // Cmd+click (Ctrl+click on Windows and Linux) picks a tab, Shift+click a range; a right-click on a picked tab then acts on
  // all of them. Escape or a plain click lets go. The tab you are on counts as the first one picked.
  const stacksOf = window.__vm.stacks;
  const foldedStacks = new Map(); // by stack id, the tabs a folded stack still lists (stacksOf.shownRows); an open stack is not in it
  const selected = new Set();
  let selectAnchor = null;
  const visibleTabIds = () => [...(panel?.querySelectorAll(".vm-tab[data-tab-id]:not(.vm-leaving, .vm-folded)") ?? [])]
    .filter((r) => r.offsetParent).map((r) => Number(r.dataset.tabId));
  const paintSelection = () => panel?.querySelectorAll(".vm-tab[data-tab-id]:not(.vm-leaving)")
    .forEach((r) => r.classList.toggle("vm-selected", selected.has(Number(r.dataset.tabId))));
  const clearSelection = () => { if (!selected.size) return; selected.clear(); selectAnchor = null; paintSelection(); };
  const picks = (e) => (window.__vm.platform === "mac" ? e.metaKey : e.ctrlKey);
  const selectWith = (e, tab) => {
    if (e.shiftKey && selectAnchor != null) {
      stacksOf.range(visibleTabIds(), selectAnchor, tab.id).forEach((id) => selected.add(id));
    } else {
      if (!selected.size) {
        const active = state.tabs.find((t) => t.active && t.id !== tab.id);
        if (active && visibleTabIds().includes(active.id)) selected.add(active.id);
      }
      selected.has(tab.id) ? selected.delete(tab.id) : selected.add(tab.id);
      selectAnchor = tab.id;
    }
    paintSelection();
  };
  const selectedTabs = () => state.tabs.filter((t) => selected.has(t.id)).sort((a, b) => a.index - b.index);
  // Vivaldi 8.3 makes a stack with tabsPrivate.move and the "create-new-group" tweak, and takes a tab out of one with
  // "ungroup" (what its own Stack Tabs and Remove from Tab Stack do). The move needs the space, or the new stack
  // lands in the default space (null is the default space itself).
  const regroupTabs = async (options) => {
    const done = await vivaldi.tabsPrivate.move(options);
    if (done?.success === false) throw new Error(done.message);
    return done;
  };
  const makeStack = (tabs) => regroupTabs({ tabIds: tabs.map((t) => t.id), target: tabs[0].id, workspaceId: spacesOf.of(tabs[0]) || null,
    tweaks: ["do-not-reparent", "create-new-group"], debug: "Vivarc.stackTabs" });
  const stackTabs = async (tabs) => {
    if (tabs.length < 2) return;
    await makeStack(tabs);
    refresh(false);
  };
  const ungroupTabs = (tabIds) => regroupTabs({ tabIds, target: "last", tweaks: ["ungroup"], debug: "Vivarc.unstack" });
  const unstack = async (tabIds) => {
    await ungroupTabs(tabIds);
    refresh(false);
  };
  const selectionMenu = () => {
    const tabs = selectedTabs();
    const n = tabs.length;
    return [
      [`Stack ${n} Tabs`, () => { clearSelection(); stackTabs(tabs); }],
      ...sleepItem((count) => `Sleep ${count} ${count === 1 ? "Tab" : "Tabs"}`, tabs),
      [],
      ["Clear Selection", clearSelection],
      [`Close ${n} Tabs`, () => { clearSelection(); closeTabs(tabs.map((t) => t.id)); }],
    ];
  };

  // In a space Tidy sorted, a new page opens loose and on top: Vivaldi puts it beside the active tab, and in its stack a
  // moment after it is created. A tab that has to stay beside another is made with createBeside.
  const beside = new Set(), landing = new Set();
  let making = Promise.resolve();
  window.__vm.createBeside = (options) => {
    const made = chrome.tabs.create(options).then((tab) => { beside.add(tab.id); return tab; });
    making = made.catch(() => {});
    return made;
  };
  const opensOnTop = (tab) => {
    if (tab.url && tab.url !== "about:blank") return false; // reopened or duplicated: a new page has no address yet
    const made = window.__vm.tidy.madeStacks(state.tabs);
    const from = state.tabs.find((t) => t.id === tab.openerTabId) ?? state.tabs.find((t) => t.active);
    const stack = stacksOf.groupOf(from);
    return made.size > 0 && (!stack || made.has(stack)); // a stack of the user's keeps its new pages
  };
  const surface = async (id) => {
    await making;
    await regrouped;
    if (beside.has(id)) return;
    try {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      const tab = tabs.find((t) => t.id === id);
      if (!tab) return;
      if (stacksOf.groupOf(tab)) {
        if (!window.__vm.tidy.stray(tab, tabs)) return; // Tidy, or the user, has put it there meanwhile
        await ungroupTabs([id]);
      }
      await chrome.tabs.move(id, { index: -1 });
    } catch (_) {} // closed meanwhile
  };
  chrome.tabs.onUpdated.addListener((id, _change, tab) => {
    if (!landing.has(id) || !stacksOf.groupOf(tab)) return;
    landing.delete(id);
    surface(id);
  });
  // The new tab goes last. It is not listed while blank, like any other.
  const newTabInStack = async (tabs) => {
    const last = liveTab(tabs.at(-1));
    const made = await window.__vm.createBeside({ active: true });
    await vivaldi.tabsPrivate.move({ tabIds: [made.id], target: last.id, workspaceId: spacesOf.of(last) || null,
      tweaks: ["below"], debug: "Vivarc.newTabInStack" });
    refresh(false);
  };
  // Vivaldi drops a stack title written through vivExtData: setGroupProperties is its own call for it. "" clears the name.
  const renameStack = (id, tabs) => {
    const name = stacksOf.nameOf(tabs);
    const box = stackHead(id).getBoundingClientRect();
    floatField(box.left, box.top, box.width, name, async (title) => {
      if (title === null || title === name) return;
      await vivaldi.tabsPrivate.setGroupProperties({ groupExtId: id, groupTitle: title });
      refresh(false);
    });
  };

  const stackHead = (id) => tabNodes.get(`s${id}`)?.firstElementChild;
  const headOf = (id) => stackHead(id) ?? view.pinned.querySelector(`.vm-stack-head[data-node-id="${id}"]`);
  // Bookmark ids are strings and tab ids numbers, so the preview's ids tell a folder's links from a stack's tabs.
  const pinnedById = (id, node = state.pinned) => (node?.id === id ? node : node?.children?.map((c) => pinnedById(id, c)).find(Boolean));
  const previewLink = (link) => {
    const tab = boundTab(link);
    return { id: link.id, title: isAway(tab, link) ? tab.title : link.title, url: tab?.url || link.url, favIconUrl: tab?.favIconUrl, active: !!tab?.active, lastAccessed: tab?.lastAccessed };
  };
  const preview = window.__vm.stackPreview.create({
    panel: () => panel,
    headOf,
    tabsOf: (id) => {
      const folder = pinnedById(id);
      if (folder) return openFolders.has(id) || !leaves(folder).length ? null : leaves(folder).map(previewLink);
      const tabs = foldedStacks.has(id) ? state.tabs.filter((t) => isLoose(t) && stacksOf.groupOf(t) === id) : [];
      return tabs.length > 1 ? tabs : null;
    },
    icon: (tab) => iconEl(tab.url, tab.favIconUrl),
    pick: (id) => { clearSelection(); typeof id === "string" ? focusOrOpen(pinnedById(id)) : chrome.tabs.update(id, { active: true }); },
    busy: () => dragging.active() || !!menu,
  });

  // The card shows how much of the stack is listed: two lines when open, one when folded with a tab in sight, none when closed.
  const STACK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="7.5" y="7.5" width="12" height="12" rx="2.5"/><path d="M4.5 15.5v-8a3 3 0 0 1 3-3h8"/><path class="vm-stack-line" d="M10.75 11.75h5.5"/><path class="vm-stack-line" d="M10.75 15.25h5.5"/></svg>';
  // Folding never rebuilds a stack: its rows shrink in place, so a click midway turns them back from where they are.
  const paintFold = (node, kept) => {
    node.dataset.fold = stacksOf.foldState(kept);
    node.firstElementChild.setAttribute("aria-expanded", String(!kept));
    node.querySelectorAll(".vm-tab[data-tab-id]").forEach((row) => {
      row.inert = !!kept && !kept.includes(Number(row.dataset.tabId));
      row.classList.toggle("vm-folded", row.inert);
    });
  };
  // A stack's title is its name (Vivaldi's own) or else its first tab's.
  const stackTitle = (tabs) => stacksOf.nameOf(tabs) || tabs[0].title || tabs[0].url || "Tab stack";
  const stackLook = (id, tabs) => ({ color: stacksOf.colorOf(tabs), icon: looks.get(id)?.icon });
  const tabStack = (id, tabs) => {
    const look = stackLook(id, tabs);
    const close = () => closeTabs(tabs.map((t) => t.id));
    const isOpen = () => !foldedStacks.has(id);
    const wrap = groupRow({
      id,
      title: stackTitle(tabs),
      look,
      count: tabs.length,
      close: ["Close stack", close],
      rows: (head) => tabs.map((tab) => tabRow(tab, { id, head })),
      isOpen,
      toggle: (wrap) => {
        const kept = stacksOf.clickHead(foldedStacks.get(id) ?? null, tabs);
        kept ? foldedStacks.set(id, kept) : foldedStacks.delete(id);
        paintFold(wrap, kept);
      },
      menu: () => [
        ["New Tab in Stack", () => newTabInStack(tabs)],
        ["Rename…", () => renameStack(id, tabs)],
        ["Copy All Links", () => copy(tabs.map((t) => t.url).join("\n"))],
        ...sleepItem(() => "Sleep Tabs", tabs.map(liveTab)),
        [],
        ...(state.space ? [["Pin Stack", async () => pinStack(id, tabs.map(liveTab), (state.pinned || await ensureFolder("Pinned")).id)]] : []),
        customizeItem(id, look, async (color) => {
          await vivaldi.tabsPrivate.setGroupProperties({ groupExtId: id, groupColor: color });
          refresh(false);
        }),
        ["Ungroup Stack", () => unstack(tabs.map((t) => t.id))],
        ["Close Stack", close],
      ],
      payload: { type: "tab", stack: id, url: "", get tabs() { return tabs.map(liveTab); } },
      accept: listable,
      onDrop: (zone, data) => {
        const ids = tabs.map((t) => t.id), dragged = data.type === "tab" ? data.tabs.map((t) => t.id) : [];
        const beside = window.__vm.dragPlan.staying(zone === "into" ? ids.reverse() : ids, dragged);
        if (zone === "into") return dropInTabs("after", data, beside, id);
        if (zone === "after" && isOpen()) return dropInTabs("before", data, beside, id);
        return dropInTabs(zone === "before" ? "before" : "after", data, beside);
      },
    });
    paintFold(wrap, foldedStacks.get(id) ?? null);
    return wrap;
  };

  // Rows are reused across renders while their sig is unchanged (see syncTabs), so a handler never trusts the tab
  // object the row was built from: whatever is not in the sig (index, window, space, vivExtData) is read live.
  const liveTab = (tab) => state.tabs.find((t) => t.id === tab.id) || tab;
  // stack: the stack it is in, its {id, head()}, if any.
  const tabRow = (built, stack) => {
    const tab = built;
    const row = el("div", "vm-row vm-tab");
    row.dataset.tabId = String(tab.id);
    row.style.paddingLeft = "8px";
    if (tab.active) row.classList.add("active");
    if (selected.has(tab.id)) row.classList.add("vm-selected");
    if (tab.discarded) row.classList.add("discarded");
    row.title = tab.url;
    row.append(iconEl(tab.url, tab.favIconUrl), el("span", "vm-title", tab.title || tab.url), ...soundButton(tab));
    if (window.__vm.tilingOf(tab)) row.append(el("span", "vm-split-mark", "◫"));
    row.append(actionButton(ICON_CLOSE, "Close tab", () => closeTabs(tab.id)));
    row.addEventListener("click", (e) => {
      if (picks(e) || e.shiftKey) { e.preventDefault(); selectWith(e, tab); return; }
      clearSelection();
      chrome.tabs.update(tab.id, { active: true });
    });
    row.addEventListener("auxclick", (e) => { if (e.button === 1) closeTabs(tab.id); });
    // One of several picked tabs brings the others along.
    const tabs = () => (selected.size > 1 && selected.has(tab.id) ? selectedTabs() : [liveTab(tab)]);
    dragging.source(row, { type: "tab", get tab() { return liveTab(tab); }, get url() { return liveTab(tab).url; }, get tabs() { return stacksOf.asShown(tabs()); }, get count() { return tabs().length; } });
    dragging.target(row, { accept: listable, outer: stack && stack.head, onDrop: (zone, data) => dropOnTab(zone, data, tab, stack), rest: (data) => restOnTab(data, tab, stack) });
    // The menu waits for the other windows, so the browser's own menu is held back first.
    row.addEventListener("contextmenu", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const tab = liveTab(built);
      if (selected.size > 1 && selected.has(tab.id)) { showMenu(e, selectionMenu()); return; }
      const windows = (await chrome.windows.getAll({ populate: true, windowTypes: ["normal"] }).catch(() => []))
        .filter((w) => w.id !== tab.windowId);
      const spaces = spacesOf.moveTargets(state.workspaces, defaultSpaceName(), tab);
      showMenu(e, [
        ...(state.space ? [
          ["Pin Tab", async () => chrome.bookmarks.create({
            parentId: (state.pinned || await ensureFolder("Pinned")).id, title: tab.title, url: tab.url })],
          ["Add to Favorites", async () => chrome.bookmarks.create({
            parentId: (await ensureFolder("Favorites")).id, title: tab.title, url: tab.url })],
          [],
        ] : []),
        ["Reload Tab", () => chrome.tabs.reload(tab.id)],
        ["Duplicate Tab", () => chrome.tabs.duplicate(tab.id)],
        ["Copy Link", () => copy(tab.url)],
        muteItem(tab),
        ...sleepItem(() => "Sleep Tab", [tab]),
        ...sleepItem(() => "Sleep Other Tabs", state.tabs.filter((t) => t.id !== tab.id && !t.pinned && !BLANK.test(t.url || ""))),
        [],
        ["Split View: Side by Side", () => window.__vm.commandBar.splitView(tab, "row")],
        ["Split View: Top and Bottom", () => window.__vm.commandBar.splitView(tab, "column")],
        ...(window.__vm.tilingOf(tab) ? [["Close Split View", () => window.__vm.commandBar.closeSplitView(tab)]] : []),
        ["Move to New Window", () => chrome.windows.create({ tabId: tab.id })],
        ...windows.map((w) => [`Move to Window: ${w.tabs?.find((t) => t.active)?.title || "Window"}`,
          () => chrome.tabs.move(tab.id, { windowId: w.id, index: -1 })]),
        ...spaces.map((s) => [`Move to Space: ${s.emoji ? `${s.emoji} ` : ""}${s.name}`, () => moveTabToSpace(tab.id, s.id, false)]),
        [],
        ...(stacksOf.groupOf(tab) ? [["Remove from Stack", () => unstack([tab.id])]] : []),
        ["Close Tab", () => closeTabs(tab.id)],
        ["Close Other Tabs", () => {
          const ids = state.tabs.filter((t) => t.id !== tab.id && !t.pinned).map((t) => t.id);
          if (ids.length) closeTabs(ids);
        }],
        ...(duplicates(state.tabs).length ? [["Close Duplicate Tabs", closeDuplicateTabs]] : []),
      ]);
    });
    return row;
  };

  // ---- profile switcher ----
  const openProfile = (path) => vivaldi.runtimePrivate.openNamedProfile(path, (ok) => {
    if (!ok) console.warn("[vivarc] could not open profile", path);
  });
  window.__vm.otherProfiles = () => window.__vm.spaces.profileChips(state.profiles).filter((chip) => !chip.active);
  window.__vm.openProfile = openProfile;

  const profileChip = (chip, index) => {
    const node = el("div", `vm-space-chip${chip.active ? " active" : ""}`);
    const chord = window.__vm.platform === "mac" ? `⌃⌘${index + 1}` : `${window.__vm.keyLabel(window.__vm.keys.profileMods)}+${index + 1}`;
    node.title = chip.active ? chip.name : `${chip.name}${index < 9 ? ` (${chord})` : ""}`;
    const letter = () => {
      const span = el("span", "vm-space-letter", chip.letter);
      span.style.backgroundColor = `hsl(${chip.hue} 38% 40%)`;
      return span;
    };
    if (chip.avatar) {
      const img = el("img");
      img.addEventListener("error", () => img.replaceWith(letter()));
      img.src = chip.avatar;
      node.append(img);
    } else {
      node.append(letter());
    }
    if (chip.active) {
      node.addEventListener("contextmenu", (e) => showMenu(e, [
        ["Manage Profiles…", () => vivaldi.runtimePrivate.openProfileSelectionWindow()],
      ]));
    } else {
      node.addEventListener("click", () => openProfile(chip.path));
    }
    return node;
  };

  const promptProfileName = (bar, plus) => {
    const field = el("input", "vm-space-input");
    field.placeholder = "New profile";
    try { vivaldi.runtimePrivate.getProfileDefaults((name) => { if (!field.value) field.value = name || ""; field.select(); }); } catch (_) {}
    plus.replaceWith(field);
    field.focus();
    let done = false;
    const finish = async (commit) => {
      if (done) return;
      done = true;
      const name = field.value.trim();
      if (commit && name) {
        const images = await new Promise((resolve) => vivaldi.runtimePrivate.getUserProfileImages(resolve));
        const index = Math.floor(Math.random() * (images?.length || 1));
        vivaldi.runtimePrivate.createProfile(name, index, false, (ok) => { if (!ok) console.warn("[vivarc] could not create the profile"); });
      }
      renderProfileBar();
    };
    field.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return; // the input method's own key
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    field.addEventListener("blur", () => finish(false));
  };

  let profileBarEl = null;
  const renderProfileBar = () => {
    const chips = window.__vm.spaces.profileChips(state.profiles);
    if (!chips.length) { profileBarEl?.remove(); return; }
    profileBarEl ||= el("div", "vm-spaces");
    const plus = el("div", "vm-space-chip vm-space-plus", "+");
    plus.title = "New profile";
    plus.addEventListener("click", () => promptProfileName(profileBarEl, plus));
    profileBarEl.replaceChildren(...chips.map(profileChip), plus);
  };

  const placeProfileBar = () => {
    if (!profileBarEl?.isConnected && profileBarEl) {
      const toolbar = document.querySelector("#tabs-tabbar-container .toolbar-tabbar-after");
      toolbar?.prepend(profileBarEl);
    }
  };

  const loadProfiles = () => {
    try {
      vivaldi.runtimePrivate.getUserProfiles((list) => {
        state.profiles = list || [];
        renderProfileBar();
        placeProfileBar();
        window.__vm.spaces.syncBottomBar(window.__vm.spaces.wantsAccountButton(state.profiles)).catch((e) => console.warn("[vivarc] bottom bar:", e));
      });
    } catch (e) {
      console.warn("[vivarc] profile list unavailable:", e);
    }
  };

  // ---- space bar: Vivaldi workspaces as Arc-style spaces ----
  // A space with open pages: activate its most recent tab (Vivaldi follows it into the workspace). An empty space
  // (or one with only Vivaldi's blank start page): Vivaldi's own workspace action, which opens its landing tab
  // there; then the command bar opens on it, ready for an address (#57). While the switch runs, the landing tab is
  // neither stamped with the old space nor taken by the command bar for a new-tab request.
  // The space Vivaldi's own switch action was last told, which is where Vivaldi opens new tabs (see workspaces.follow).
  let toldSpace = null;
  // url: open it on the landing tab of an empty space instead of the command bar (reopening an archived tab).
  const switchSpace = async (item, { force = false, url = null } = {}) => {
    if (item.id === state.active && !force) return;
    const tabs = window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true }));
    const pages = spacesOf.tabsIn(tabs, item.id).filter((t) => !BLANK.test(t.pendingUrl || t.url || ""));
    const tab = spacesOf.recentTab(pages, item.id);
    if (tab) { await chrome.tabs.update(tab.id, { active: true }); return; }
    const activate = spacesOf.findSwitcher(chrome.extension.getBackgroundPage?.()?.webpackChunkgapp_browser_react);
    if (!activate) {
      if (url) { await chrome.tabs.create({ url }); return; }
      const blank = spacesOf.recentTab(tabs, item.id);
      if (blank) await chrome.tabs.update(blank.id, { active: true });
      else window.dispatchEvent(new CustomEvent("vm-toast", { detail: "Could not switch space. Use Vivaldi's Workspaces button." }));
      return;
    }
    window.__vm.switchingSpace = true;
    try {
      await activate(window.vivaldiWindowId, item.id);
      toldSpace = item.id;
      // A space left with only its blank landing tab from an earlier visit: Vivaldi may not switch to it again, so
      // land on that tab ourselves.
      const [after] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (after && spacesOf.of(after) !== item.id) {
        const landing = spacesOf.recentTab(window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true })), item.id);
        if (landing) await chrome.tabs.update(landing.id, { active: true });
      }
    } finally { window.__vm.switchingSpace = false; }
    refresh(false);
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    // Not if the user switched again while the activation was in flight.
    const landed = active && spacesOf.of(active) === item.id && BLANK.test(active.pendingUrl || active.url || "");
    if (url) await (landed ? chrome.tabs.update(active.id, { url }) : chrome.tabs.create({ url }));
    else if (landed) window.dispatchEvent(new CustomEvent("vm-open-command-bar"));
  };

  const spacePill = (item) => {
    const pill = el("div", `vm-space-pill${item.id === state.active ? " active" : ""}`, item.emoji || (item.icon ? "" : item.name.trim().charAt(0).toUpperCase() || "?"));
    // The icon picked in Vivaldi's workspace editor is its own SVG markup from the profile's preferences, drawn in currentColor.
    if (!item.emoji && item.icon) pill.innerHTML = item.icon;
    pill.title = item.name;
    pill.addEventListener("click", () => switchSpace(item));
    if (item.id) pill.addEventListener("contextmenu", (e) => showMenu(e, [
      ["Rename Space", () => spaceField(pill, item.name, "Space name", "", (value) => renameSpace(item, value))],
      ["Change Emoji…", () => spaceField(pill, item.emoji, "Emoji (empty to clear)",
        `Type or paste an emoji${EMOJI_PICKER ? ` (${EMOJI_PICKER})` : ""}`, (value) => setSpaceEmoji(item, value))],
      [],
      ["Delete Space…", () => confirmDeleteSpace(item, e), true],
    ]));
    return pill;
  };

  // A field floating just above the space bar, near the tile: Enter commits, Escape or a click away cancels.
  const spaceField = (pill, value, placeholder, title, onCommit) => {
    document.querySelector(".vm-space-field")?.remove();
    const field = el("input", "vm-rename-float vm-space-field");
    field.value = value || "";
    field.placeholder = placeholder;
    if (title) field.title = title;
    const width = 200;
    const tile = pill.getBoundingClientRect();
    const bar = (pill.parentElement || pill).getBoundingClientRect();
    field.style.width = `${width}px`;
    field.style.left = `${Math.max(8, Math.min(tile.left + tile.width / 2 - width / 2, window.innerWidth - width - 8))}px`;
    field.style.top = `${bar.top - 40}px`;
    (document.querySelector("#browser") || document.body).append(field);
    field.focus();
    field.select();
    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      field.remove();
      if (commit) onCommit(field.value);
    };
    field.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return; // the input method's own key
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    });
    field.addEventListener("blur", () => finish(false));
  };

  const spaceManager = () => spacesOf.findManager(chrome.extension.getBackgroundPage?.()?.webpackChunkgapp_browser_react);
  const toast = (detail) => window.dispatchEvent(new CustomEvent("vm-toast", { detail }));
  const waitForWorkspaces = async (done) => {
    for (let i = 0; i < 20; i++) {
      if (done(await readWorkspaces())) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return false;
  };

  // The pinned folder is renamed first, and applySpace is told to wait: a workspace without a folder of its name
  // would get a new empty one. If Vivaldi does not take the new name, the folder gets its old title back.
  let renaming = 0;
  const renameSpace = async (item, value) => {
    try {
      const folder = spacesOf.assign(state.folders, state.workspaces).byId[item.id];
      const taken = [
        ...state.workspaces.filter((w) => w.id !== item.id).map((w) => w.name),
        ...state.folders.filter((f) => f !== folder).map(spacesOf.label),
      ];
      const plan = spacesOf.renamePlan(item.name, folder?.title ?? null, value, taken);
      if (!plan) return;
      if (plan.taken) { toast("Another space already uses that name."); return; }
      const manager = spaceManager();
      if (typeof manager?.setName !== "function") { toast("Could not rename the space. Use Vivaldi's Workspaces button."); return; }
      renaming++;
      let renamedFolder = false;
      try {
        if (plan.folderTitle) {
          await chrome.bookmarks.update(folder.id, { title: plan.folderTitle });
          renamedFolder = true;
        }
        await Promise.resolve(manager.setName(item.id, plan.name));
        if (!await waitForWorkspaces((list) => list.some((w) => w.id === item.id && w.name === plan.name))) throw new Error("rename timed out");
      } catch (_) {
        // setName may have landed late, and someone else may have renamed the folder meanwhile: roll back only when safe.
        const landed = (await readWorkspaces()).some((w) => w.id === item.id && w.name === plan.name);
        if (!landed) {
          if (renamedFolder) {
            const [now] = await chrome.bookmarks.get(folder.id).catch(() => []);
            if (now?.title === plan.folderTitle) await chrome.bookmarks.update(folder.id, { title: folder.title }).catch(() => {});
          }
          toast("Could not rename the space.");
        }
      } finally {
        renaming--;
        refresh(true);
      }
    } catch (_) {}
  };

  // An emoji and an icon replace each other: setIcon(id, undefined) clears both, then the emoji is set.
  const setSpaceEmoji = async (item, value) => {
    try {
      const emoji = spacesOf.firstGrapheme(value);
      const manager = spaceManager();
      if (typeof manager?.setIcon !== "function" || typeof manager.setEmoji !== "function") {
        toast("Could not change the emoji. Use Vivaldi's Workspaces button.");
        return;
      }
      try {
        await Promise.resolve(manager.setIcon(item.id, undefined));
        if (emoji) await Promise.resolve(manager.setEmoji(item.id, emoji));
        if (!await waitForWorkspaces((list) => list.some((w) => w.id === item.id && (w.emoji || "") === emoji && (emoji || !w.icon)))) throw new Error("emoji timed out");
      } catch (_) {
        toast("Could not change the emoji.");
      }
      refresh(false);
    } catch (_) {}
  };

  const confirmDeleteSpace = (item, event) => {
    const label = spacesOf.removalLabel(item.name, spacesOf.tabsIn(state.allTabs, item.id).length);
    const at = { clientX: event.clientX, clientY: event.clientY, preventDefault() {}, stopPropagation() {} };
    showMenu(at, [[label, () => deleteSpace(item), true], ["Cancel", () => {}]]);
  };

  const deleteSpace = async (item) => {
    const remove = spacesOf.findRemover(chrome.extension.getBackgroundPage?.()?.webpackChunkgapp_browser_react);
    if (!remove) {
      window.dispatchEvent(new CustomEvent("vm-toast", { detail: "Could not delete the space. Use Vivaldi's Workspaces button." }));
      return;
    }
    await remove(window.vivaldiWindowId, item.id);
    refresh(false);
  };

  // The update pill (46-update.js): a click opens vivarc://update, which the Update Vivarc app answers by running the
  // update in Terminal (vivarc.py write_update_app); a right-click has the manual ways.
  const UPDATE_COMMANDS = {
    mac: "python3 ~/.vivarc/app/vivarc.py update",
    win: "irm https://raw.githubusercontent.com/KASOGIT/vivarc/main/install.ps1 | iex",
  };
  // On Windows and Linux the link opens in a tab in front so Vivaldi's "Open Update Vivarc?" question shows. That tab stays
  // blank after the answer, so it is closed as soon as another tab of its window is picked.
  const openUpdate = async () => {
    const tab = await chrome.tabs.create(window.__vm.update.updateTab(window.__vm.platform));
    if (!tab.active) return;
    const leave = ({ tabId, windowId }) => {
      if (windowId !== tab.windowId || tabId === tab.id) return;
      chrome.tabs.onActivated.removeListener(leave);
      chrome.tabs.remove(tab.id).catch(() => {});
    };
    chrome.tabs.onActivated.addListener(leave);
  };
  const updatePill = () => {
    const note = window.__vm.update?.state?.();
    if (!note?.show) return null;
    const pill = el("div", "vm-update", "Update Vivarc");
    pill.addEventListener("click", openUpdate);
    pill.addEventListener("contextmenu", (event) => showMenu(event, [
      ["Copy Update Command", () => {
        copy(UPDATE_COMMANDS[window.__vm.platform] || UPDATE_COMMANDS.mac);
        window.dispatchEvent(new CustomEvent("vm-toast", { detail: "Copied. Paste it in a terminal." }));
      }],
      ["What's New", () => chrome.tabs.create({ url: note.url })],
      [],
      ["Later", () => window.__vm.update.dismiss()],
    ]));
    return pill;
  };

  const spaceBar = () => {
    const items = spacesOf.items(state.workspaces, defaultSpaceName());
    if (!items.length) return null;
    const bar = el("div", "vm-space-bar");
    const plus = el("div", "vm-space-pill vm-space-plus", "+");
    plus.title = "New space";
    plus.addEventListener("click", () => window.dispatchEvent(new CustomEvent("vm-toast", { detail: spacesOf.CREATE_HINT })));
    bar.append(...items.map(spacePill), plus);
    return bar;
  };

  // ---- render ----
  const fitHeight = () => {
    if (!panel?.isConnected) return;
    const top = panel.getBoundingClientRect().top;
    panel.style.height = `${Math.max(120, window.innerHeight - top - bottomToolbar())}px`;
  };

  const isLoose = (t) => !BLANK.test(t.url || "") && ![...state.bound.values()].some((b) => b.id === t.id);
  const clearTabs = () => {
    const loose = state.tabs.filter(isLoose);
    if (loose.length) closeTabs(loose.map((t) => t.id));
  };

  const duplicates = (tabs) => window.__vm.duplicates.extras(tabs, [...state.bound.values()].map((t) => t.id));
  // Read again: the tabs may have changed since the last render, or while a menu was open.
  const readTabs = async () => {
    const all = window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true }));
    return spacesOf.scope(all, state.workspaces).tabs;
  };
  const closeDuplicateTabs = async () => {
    const extra = duplicates(await readTabs());
    if (extra.length && !(await closeTabs(extra.map((t) => t.id)))) return undefined;
    return extra.length;
  };
  window.__vm.closeDuplicateTabs = closeDuplicateTabs;

  const tidyPlan = (tabs) => window.__vm.tidy.plan(tabs, (t) => !isLoose(t));
  // Puts those tabs in a stack of that name. One that is there already takes those it lacks: it keeps its look and fold.
  // A new stack that cannot be named would pass for the user's, so it is undone. made: the tabs that stay in the stacks
  // Tidy made, by stack. Returns the ids of the whole stack.
  const stackAs = async (name, members, made) => {
    const [kept, own] = [...made].find(([, tabs]) => tabs.length > 1 && stacksOf.nameOf(tabs) === name) ?? [null, []];
    const added = members.filter((t) => !own.includes(t));
    const ids = added.map((t) => t.id);
    if (kept && ids.length) {
      const elsewhere = added.filter((t) => stacksOf.groupOf(t)).map((t) => t.id);
      if (elsewhere.length) await ungroupTabs(elsewhere);
      await regroupTabs({ tabIds: ids, target: own.at(-1).id, workspaceId: spacesOf.of(own[0]) || null, tweaks: ["below"], debug: "Vivarc.tidy" });
    } else if (!kept) {
      const { group } = await makeStack(members);
      try { await vivaldi.tabsPrivate.setGroupProperties({ groupExtId: group, groupTitle: name }); } catch (e) {
        await ungroupTabs(ids);
        throw e;
      }
    }
    for (const id of ids) await writeExt(id, { [window.__vm.tidy.MARK]: name });
    return [...own.map((t) => t.id), ...ids];
  };
  // Each group goes last in turn, the biggest at the end: the list shows the highest index first.
  window.__vm.tidyTabs = async () => {
    let done;
    await regroup("Could not tidy the tabs.", async () => {
      const tabs = await readTabs();
      const byId = new Map(tabs.map((t) => [t.id, t]));
      const { groups, alone } = tidyPlan(tabs);
      const sorted = new Set([...alone, ...groups.flatMap(({ ids }) => ids)]);
      const left = alone.filter((id) => stacksOf.groupOf(byId.get(id)));
      if (left.length) await ungroupTabs(left);
      const madeStacks = window.__vm.tidy.madeStacks(tabs);
      const filed = [];
      let failed = null;
      for (const { name, ids } of groups.toReversed()) {
        try {
          // A tab that is not sorted, in a split view for example, stays in its stack.
          const staying = tabs.filter((t) => madeStacks.has(stacksOf.groupOf(t)) && (ids.includes(t.id) || !sorted.has(t.id)));
          const whole = await stackAs(name, ids.map((id) => byId.get(id)), Map.groupBy(staying, stacksOf.groupOf));
          await chrome.tabs.move(whole, { index: -1 });
          filed.push(ids);
        } catch (e) {
          console.warn("[vivarc] tidy:", e);
          failed = e;
        }
      }
      if (failed && !filed.length) throw failed;
      done = { tabs: filed.flat().length, stacks: filed.length };
    });
    return done;
  };

  // The scroll body and its zones are built once and kept: a render only refills the head, pinned and tabs zones
  // and swaps the grid, update pill and space bar around the body. Detaching the body would reset its scroll.
  // The divider and the New Tab row hold no data (they only call tidyTabs, clearTabs, unpin and the command bar), so their
  // listeners are bound once here.
  let view = null;
  // The indicator only transitions while .vm-sliding is on (an active change between two top-level rows): any other
  // movement of its anchor (a row above collapsing, a stack expanding) must follow the row at once.
  let slideTimer = 0;
  const stopSliding = () => {
    clearTimeout(slideTimer);
    view?.indicator.classList.remove("vm-sliding");
  };
  const startSliding = () => {
    stopSliding();
    view.indicator.classList.add("vm-sliding");
    slideTimer = setTimeout(stopSliding, 400);
  };
  let lastActiveTop = null;
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
  // The pill over an edge of the list, on the side where the active tab's row is out of view: a click brings the row back.
  const activePill = (body) => {
    const pill = el("div", "vm-active-pill");
    const arrow = el("span", "vm-active-arrow");
    arrow.innerHTML = ARROW;
    let row = null;
    const update = (rendered) => {
      // A folded row is out of reach.
      const side = !row || row.closest("[inert]") ? null
        : window.__vm.activePill.side(row.getBoundingClientRect(), body.getBoundingClientRect());
      const shown = pill.classList.contains("vm-shown");
      pill.classList.toggle("vm-shown", !!side);
      if (!side) return;
      pill.dataset.side = side; // kept while it fades out
      if (rendered || !shown) pill.replaceChildren(arrow, ...[".vm-ico:not(.vm-home)", ".vm-title"].map((part) => row.querySelector(part).cloneNode(true)));
    };
    // What moves the row besides a render: scrolling, a fold, the list's height, and the end of a drag (the row was hidden).
    const sizes = new ResizeObserver(() => update());
    body.addEventListener("scroll", () => update(), { passive: true });
    body.addEventListener("transitionend", () => update());
    pill.addEventListener("click", () => {
      const at = row.getBoundingClientRect(), list = body.getBoundingClientRect();
      body.scrollBy({ top: (at.top + at.bottom - list.top - list.bottom) / 2, behavior: scrollBehavior() });
    });
    const follow = () => {
      const next = body.querySelector(".vm-row.active");
      if (next !== row) {
        sizes.disconnect();
        row = next;
        if (row) [body, row].forEach((node) => sizes.observe(node));
      }
      update(true);
    };
    return { pill, follow };
  };
  const buildView = () => {
    const zone = () => el("div", "vm-zone");
    const body = el("div", "vm-scroll");
    const head = zone(), pinned = zone(), tabs = zone();
    tabs.classList.add("vm-zone-tabs");
    const divider = el("div", "vm-divider");
    const clear = dividerButton("vm-clear", "Clear", ICON_CLEAR, clearTabs);
    const tidy = dividerButton("vm-clear vm-tidy", "Tidy", ICON_TIDY, (e) => {
      if (e.detail < 2) window.__vm.commandBar.tidy(); // the second click of a double click would say "Nothing to tidy"
    });
    divider.append(tidy, clear);
    dragging.target(divider, { accept: listable, place: () => [tabs, tabs.firstChild], onDrop: dropOnTop });
    const fresh = el("div", "vm-row vm-newtab");
    fresh.style.paddingLeft = "8px";
    fresh.append(el("span", "vm-plus", "+"), el("span", "vm-title", "New Tab"));
    fresh.addEventListener("click", () => window.dispatchEvent(new CustomEvent("vm-open-command-bar")));
    dragging.target(fresh, { accept: listable, place: () => [tabs, tabs.firstChild], onDrop: dropOnTop });
    const indicator = el("div", "vm-tab-indicator");
    indicator.setAttribute("aria-hidden", "true");
    indicator.addEventListener("transitionend", (e) => { if (e.propertyName === "top") stopSliding(); });
    body.append(head, pinned, divider, fresh, tabs, indicator);
    return { body, head, pinned, tabs, indicator, active: activePill(body), grid: null, pill: null, bar: null };
  };
  const swapNode = (old, next, place) => {
    if (old && next) old.replaceWith(next);
    else if (next) place(next);
    else old?.remove();
    return next;
  };

  // The open-tab rows keep their node while their sig (every value the builders read) is unchanged: tabRows is the
  // list rendered last ({key, sig}), tabNodes holds each row's node by key. The keyed planner says which nodes to touch.
  let tabRows = [];
  const tabNodes = new Map();
  const tabSig = (tab) => window.__vm.keyed.tabSig(tab, { muted: isMuted(tab), tiled: !!window.__vm.tilingOf(tab),
    selected: selected.has(tab.id), hasIcon: !!icons[originOf(tab.url)] });
  const stackSig = (id, tabs) => window.__vm.keyed.stackSig([stacksOf.nameOf(tabs), stackLook(id, tabs)], tabs.map(tabSig));
  // Ids of tabs the user closed (chrome.tabs.onRemoved): their top-level row collapses before it goes.
  const closedIds = new Set();
  const collapseRows = (nodes) => {
    if (!nodes.length) return;
    const heights = nodes.map((n) => n.offsetHeight); // rows only have a min-height: pin the current one so it can transition
    nodes.forEach((n, i) => { n.style.height = `${heights[i]}px`; });
    view.tabs.getBoundingClientRect(); // flush the style once so every transition starts from it
    nodes.forEach((n) => { n.classList.remove("active"); window.__vm.leave(n); n.style.height = ""; });
  };
  const syncTabs = (reset, ops, next, built) => {
    if (reset) { view.tabs.replaceChildren(); tabNodes.clear(); }
    const closing = [];
    for (const { op, key, before } of ops) {
      if (op === "remove") {
        const node = tabNodes.get(key);
        tabNodes.delete(key);
        if (window.__vm.keyed.exitOf(key, [...closedIds]) === "collapse") { closedIds.delete(Number(key.slice(1))); closing.push(node); }
        else node.remove();
        continue;
      }
      if (op === "replace") {
        const old = tabNodes.get(key), node = built.get(key);
        node.classList.toggle("vm-hovered", old.matches(":is(:hover, .vm-hovered)")); // until settle: a new node is not :hover yet, and a stack's box would blink
        old.replaceWith(node);
        tabNodes.set(key, node);
        continue;
      }
      const node = op === "insert" ? built.get(key) : tabNodes.get(key);
      view.tabs.insertBefore(node, before === null ? null : tabNodes.get(before));
      tabNodes.set(key, node);
    }
    collapseRows(closing);
    tabRows = next.map(({ key, sig }) => ({ key, sig }));
    for (const id of closedIds) if (!tabNodes.has(`t${id}`)) closedIds.delete(id);
  };

  // A tab activated in a folded stack joins its listed rows. A stack is built as it was folded before, so once in place
  // (its style read) the row that joins grows; on a reset nothing animates.
  const syncFolds = (reset, stacks) => {
    for (const { id, tabs } of stacks) {
      if (!foldedStacks.has(id)) continue;
      const kept = stacksOf.shownRows(foldedStacks.get(id), tabs);
      const node = tabNodes.get(`s${id}`);
      if (!reset) node.getBoundingClientRect();
      foldedStacks.set(id, kept);
      paintFold(node, kept);
    }
  };

  // Pinned rows are rebuilt on every render: for a moment a row under the cursor is not :hover, so its button would blink.
  let settleTimer = 0;
  const settle = () => {
    view.body.classList.add("vm-settling");
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      if (dragging.active()) return; // its boxes are the drag's now; the render after it settles again
      view.body.classList.remove("vm-settling");
      view.body.querySelectorAll(".vm-hovered").forEach((node) => node.classList.remove("vm-hovered"));
    }, 120);
  };

  const render = () => {
    if (!panel || dragging.active()) return;
    if (pressing) { refreshAfterPress = true; return; } // the pressed row must live to be lifted or clicked
    let fresh = false;
    if (!view || view.body.parentNode !== panel) {
      fresh = true;
      view = buildView();
      panel.replaceChildren(view.body, view.active.pill);
    }
    const favLeaves = state.favs ? state.favs.children.filter((c) => !c.children) : [];
    let grid = null;
    if (state.defaultSpace) {
      grid = el("div", "vm-favs");
      favLeaves.forEach((n) => grid.append(favTile(n)));
      dragging.target(grid, { grid: true, tiles: true, accept: single, place: () => [grid, null],
        onDrop: async (_zone, data) => insertPinned(data, (await ensureFolder("Favorites")).id, null) });
    }
    const head = [];
    if (state.space) {
      const label = el("div", "vm-space");
      label.append(el("span", "vm-space-name", spacesOf.label(state.space)));
      label.append(actionButton("🎨", "Edit theme", () => window.dispatchEvent(new CustomEvent("vm-open-theme"))));
      dragging.target(label, { place: () => [view.pinned, view.pinned.firstChild],
        onDrop: async (_zone, data) => insertPinned(data, (state.pinned || await ensureFolder("Pinned")).id, 0) });
      head.push(label);
    }
    const pinned = state.pinned ? state.pinned.children.map((c) => pinnedNode(c)) : [];
    const open = state.tabs.filter(isLoose);
    const reset = fresh || (renderedSpace !== null && renderedSpace !== state.active);
    const entries = stacksOf.layout(open);
    const next = entries.map((entry) => (entry.type === "stack"
      ? { key: `s${entry.id}`, sig: stackSig(entry.id, entry.tabs), build: () => tabStack(entry.id, entry.tabs) }
      : { key: `t${entry.tab.id}`, sig: tabSig(entry.tab), build: () => tabRow(entry.tab) }));
    const ops = window.__vm.keyed.plan(reset ? [] : tabRows, next);
    const built = new Map(ops.filter((o) => o.op === "replace" || o.op === "insert")
      .map((o) => [o.key, next.find((r) => r.key === o.key).build()]));
    const pill = updatePill();
    const bar = spaceBar();

    // Everything is built: only now touch the DOM, so a throw above leaves the previous sidebar intact.
    for (const id of selected) if (!open.some((t) => t.id === id)) selected.delete(id);
    view.head.replaceChildren(...head);
    const groupsUnder = view.pinned.querySelectorAll(".vm-tab-stack:is(:hover, .vm-hovered) > .vm-stack-head");
    const focused = view.pinned.contains(document.activeElement) ? document.activeElement.dataset.nodeId : null;
    const inPlace = (id) => view.pinned.querySelector(`[data-node-id="${id}"]`);
    view.pinned.replaceChildren(...pinned);
    for (const { dataset } of groupsUnder) inPlace(dataset.nodeId)?.parentNode.classList.add("vm-hovered"); // as for a stack, see syncTabs
    if (focused) inPlace(focused)?.focus({ preventScroll: true });
    paintPinned();
    syncTabs(reset, ops, next, built);
    syncFolds(reset, entries.filter((entry) => entry.type === "stack"));
    view.grid = swapNode(view.grid, grid, (node) => panel.insertBefore(node, view.body));
    view.pill = swapNode(view.pill, pill, (node) => panel.insertBefore(node, view.bar));
    view.bar = swapNode(view.bar, bar, (node) => panel.append(node));
    const activeTab = open.find((t) => t.active);
    const activeTop = activeTab && tabNodes.has(`t${activeTab.id}`) ? activeTab.id : null;
    // A previous active row that is gone (closed, collapsing) is not a slide origin: the indicator follows the new row at once.
    const from = lastActiveTop === null ? null : { id: lastActiveTop, topLevel: tabNodes.has(`t${lastActiveTop}`) };
    const to = activeTop === null ? null : { id: activeTop, topLevel: true };
    if (window.__vm.keyed.slides(from, to, reset)) startSliding();
    else if (reset) stopSliding();
    lastActiveTop = activeTop;
    view.active.follow();
    preview.update();
    settle();
    dragging.rendered();
    fitHeight();
    if (renderedSpace !== null && renderedSpace !== state.active) animateSpaceChange();
    renderedSpace = state.active;
  };

  const ICON_MAX = 20000;
  const dataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  // Some favicons are multi-size .ico files (Gmail's is 26 KB): too big to keep as is, so they are
  // redrawn at 64px, enough for the 24px tiles on a Retina screen.
  const shrinkIcon = async (blob) => {
    const bitmap = await createImageBitmap(blob, { resizeWidth: 64, resizeHeight: 64, resizeQuality: "high" });
    const canvas = new OffscreenCanvas(64, 64);
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    return dataUrl(await canvas.convertToBlob({ type: "image/png" }));
  };
  const cacheIcons = async () => {
    for (const t of state.allTabs) {
      const src = t.favIconUrl;
      const origin = originOf(t.url);
      if (!src || !/^https?:/.test(origin) || icons[origin] === src || icons[origin]?.startsWith("data:")) continue;
      let value = src;
      try {
        const blob = await (await fetch(src)).blob();
        value = await dataUrl(blob);
        if (value.length >= ICON_MAX) value = await shrinkIcon(blob);
      } catch (_) {}
      if (value.length < ICON_MAX) icons[origin] = value;
    }
    store.set("icons", icons);
  };

  // Vivaldi's favicon database (filled by browsing and by Sync) knows icons for sites that are not open. For a
  // site it does not know it returns a stock globe instead of an error, so that globe is fingerprinted once and
  // treated as "no icon". Found icons join the per-profile cache like the ones learned from open tabs.
  const FAVICON_DB = "chrome://favicon/size/32@2x/";
  const loadImage = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  const pixelsOf = (img) => {
    const canvas = new OffscreenCanvas(img.naturalWidth || 1, img.naturalHeight || 1);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return { canvas, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data };
  };
  const samePixels = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let stockGlobe = null;
  const globePixels = () => (stockGlobe ||= loadImage(`${FAVICON_DB}https://vivarc-no-icon.invalid/`)
    .then((img) => (img ? pixelsOf(img).data : null)).catch(() => null));
  const fromHistory = new Map();
  let saveTimer = null;
  const saveIconsSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.set("icons", icons), 2000);
  };
  const historyIcon = (url) => {
    const origin = originOf(url);
    if (!/^https?:/.test(origin)) return Promise.resolve(null);
    if (!fromHistory.has(origin)) {
      fromHistory.set(origin, (async () => {
        const img = await loadImage(FAVICON_DB + url);
        if (!img) return null;
        const { canvas, data } = pixelsOf(img);
        const globe = await globePixels();
        if (!globe || samePixels(data, globe)) return null;
        const value = await dataUrl(await canvas.convertToBlob({ type: "image/png" }));
        if (value.length >= ICON_MAX) return null;
        if (!icons[origin]) {
          icons[origin] = value;
          saveIconsSoon();
        }
        return value;
      })().catch(() => null));
    }
    return fromHistory.get(origin);
  };

  const STARTER_FAVORITES = [
    ["Gmail", "https://mail.google.com/"],
    ["Calendar", "https://calendar.google.com/"],
    ["Drive", "https://drive.google.com/"],
    ["YouTube", "https://www.youtube.com/"],
    ["GitHub", "https://github.com/"],
    ["Maps", "https://www.google.com/maps"],
  ];

  // A pinned link, a folder with two links, and a folder nested inside it, so the layout is visible on day one.
  const addStarterPins = async (pinnedId) => {
    if (cfg.startUrl) await chrome.bookmarks.create({ parentId: pinnedId, title: "Vivarc Guide", url: cfg.startUrl });
    const reading = await chrome.bookmarks.create({ parentId: pinnedId, title: "Reading" });
    await chrome.bookmarks.create({ parentId: reading.id, title: "Hacker News", url: "https://news.ycombinator.com/" });
    await chrome.bookmarks.create({ parentId: reading.id, title: "Wikipedia", url: "https://www.wikipedia.org/" });
    const dev = await chrome.bookmarks.create({ parentId: reading.id, title: "Dev" });
    await chrome.bookmarks.create({ parentId: dev.id, title: "MDN Web Docs", url: "https://developer.mozilla.org/" });
    await chrome.bookmarks.create({ parentId: dev.id, title: "Stack Overflow", url: "https://stackoverflow.com/" });
    openFolders.add(reading.id);
    openFolders.add(dev.id);
    saveOpen();
  };

  let triedFirstRun = false;
  const createSpace = async (tree) => {
    const bar = tree[0]?.children?.[0];
    if (!bar) return;
    const space = await chrome.bookmarks.create({ parentId: bar.id, title: cfg.spaceFolderTitle });
    const favs = await chrome.bookmarks.create({ parentId: space.id, title: "Favorites" });
    for (const [title, url] of STARTER_FAVORITES) await chrome.bookmarks.create({ parentId: favs.id, title, url });
    const pinned = await chrome.bookmarks.create({ parentId: space.id, title: "Pinned" });
    await addStarterPins(pinned.id);
  };

  const loadBookmarks = async () => {
    let tree = await chrome.bookmarks.getTree();
    if (!findSpaces(tree).length && !triedFirstRun) {
      triedFirstRun = true;
      await createSpace(tree);
      tree = await chrome.bookmarks.getTree();
    }
    state.folders = findSpaces(tree);
    state.trash = (tree[0]?.children ?? []).find((c) => c.trash === true || /^trash$/i.test(c.title)) ?? null;
  };

  // The folder of the space on screen. A workspace Vivarc meets for the first time gets its own empty Pinned folder.
  const madeFolderFor = new Set();
  const applySpace = async () => {
    const pick = (folders = state.folders, workspaces = state.workspaces) => {
      const { default: base, byId } = spacesOf.assign(folders, workspaces);
      return { base, space: state.active ? byId[state.active] ?? null : base };
    };
    let picked = pick();
    const workspace = state.workspaces.find((w) => w.id === state.active);
    if (renaming === 0 && !picked.space && workspace && picked.base && !madeFolderFor.has(workspace.id)) {
      madeFolderFor.add(workspace.id);
      // Another window or a refresh in flight (a rename) may have changed things since: wait for a rename in another
      // window to write the workspace pref, then decide on fresh values.
      await new Promise((r) => setTimeout(r, 400));
      const list = await readWorkspaces();
      const fresh = list.find((w) => w.id === workspace.id);
      const freshPick = fresh && pick(findSpaces(await chrome.bookmarks.getTree()), list);
      if (renaming === 0 && freshPick && !freshPick.space && freshPick.base) {
        const folder = await chrome.bookmarks.create({ parentId: freshPick.base.parentId, title: fresh.name });
        await chrome.bookmarks.create({ parentId: folder.id, title: "Pinned" });
        await loadBookmarks();
        picked = pick();
      }
    }
    state.defaultSpace = picked.base;
    state.space = picked.space;
    state.favs = picked.base?.children.find((c) => c.children && c.title === "Favorites") ?? null;
    state.pinned = picked.space?.children.find((c) => c.children && c.title === "Pinned") ?? null;
  };

  const readWorkspaces = async () => {
    try { return (await vivaldi.prefs.get("vivaldi.workspaces.list"))?.value || []; } catch (_) { return []; }
  };
  const loadTabs = async () => {
    state.allTabs = window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true }));
    state.workspaces = await readWorkspaces();
    ({ active: state.active, tabs: state.tabs } = spacesOf.scope(state.allTabs, state.workspaces));
    // The theme editor (40-theme.js) keeps one theme per space: tell it which space is on screen.
    window.__vm.workspaceList = state.workspaces;
    if (window.__vm.activeSpace !== state.active) {
      window.__vm.activeSpace = state.active;
      window.dispatchEvent(new CustomEvent("vm-active-space-changed", { detail: state.active }));
    }
  };

  // Calls inside the debounce window are merged, and a request to reload bookmarks is never lost to a later
  // tab-only refresh (at start-up the tab events used to cancel the first bookmark load, leaving the sidebar empty).
  let timer = 0;
  let wantBookmarks = false;
  let failures = 0;
  function refresh(withBookmarks) {
    wantBookmarks ||= !!withBookmarks;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (dragging.active() || regrouping) return; // a render would detach the row being dragged: the drag ends with a refresh
      if (pressing) { refreshAfterPress = true; return; }
      const bookmarks = wantBookmarks || !state.defaultSpace;
      wantBookmarks = false;
      try {
        await loadTabs();
        if (bookmarks) await loadBookmarks();
        await applySpace();
        if (regrouping) return; // it began meanwhile, and ends with a refresh
        bindTabs();
        cacheIcons();
        render();
        failures = 0;
      } catch (e) {
        console.warn("[vivarc] sidebar:", e);
        if (++failures <= 5) { wantBookmarks = bookmarks; setTimeout(() => refresh(false), 1500); }
      }
    }, 80);
  }

  // ---- placement ----
  const place = () => {
    const container = document.querySelector("#tabs-container.left, #tabs-container.right");
    const strip = container?.querySelector(".tab-strip");
    if (!strip) return;
    let anchor = strip;
    while (anchor.parentElement !== container) anchor = anchor.parentElement;
    if (!panel) {
      panel = el("div");
      panel.id = "vm-panel";
      // The panel sits inside Vivaldi's vertical tab container, whose double-click handler opens a new tab (and the
      // blank tab then opens the command bar). Two quick clicks on a folder header must only toggle the folder.
      panel.addEventListener("dblclick", (e) => e.stopPropagation());
      panel.addEventListener("pointerdown", () => { pressing = true; }, true);
      // Vivaldi cancels the mouse press in its tab container, which leaves the focus in the address field: the field
      // would stay open. On the click and not the press, or the rows could move under the pointer as it closes.
      panel.addEventListener("click", () => {
        if (document.activeElement?.matches(".UrlBar-UrlField")) document.activeElement.blur();
      }, true);
      panel.addEventListener("dragstart", (e) => e.preventDefault()); // an icon would start the browser's own drag
      panel.addEventListener("contextmenu", (e) => showMenu(e, [
        ["New Folder", async () => { await newFolder(null); }],
        ["Edit Theme…", () => window.dispatchEvent(new CustomEvent("vm-open-theme"))],
        ["Vivarc Settings…", () => window.dispatchEvent(new CustomEvent("vm-open-settings"))],
        ...(cfg.startUrl ? [["Vivarc Guide", () => chrome.tabs.create({ url: cfg.startUrl })]] : []),
        ["Vivarc on Reddit", () => chrome.tabs.create({ url: window.__vm.communityUrl })],
        ["New Tab", () => window.dispatchEvent(new CustomEvent("vm-open-command-bar"))],
        ["Reopen Closed Tab", () => chrome.sessions.restore()],
      ]));
      refresh(true);
    }
    anchor.classList.add("vm-strip-hidden");
    for (const row of container.children) {
      if (row === panel || row === anchor) continue;
      const bare = ![...row.querySelectorAll("button, a, [role=button], .button-toolbar")]
        .some((n) => !n.closest(".UrlBar-AddressField"));
      row.classList.toggle("vm-collapsed", bare && !!row.querySelector(".UrlBar-AddressField"));
    }
    placeProfileBar();
    fitHeight();
    if (panel.parentElement !== container || panel.nextElementSibling !== anchor) {
      container.insertBefore(panel, anchor);
    }
  };

  // Like Arc, opening the command bar scrolls the sidebar down to the new-tab area.
  window.addEventListener("vm-folders", (e) => {
    for (const id of pinLinks.folderIds(state.pinned)) {
      keptPins.delete(id);
      e.detail === "expand" ? openFolders.add(id) : openFolders.delete(id);
    }
    saveOpen();
    render();
  });
  window.addEventListener("vm-clear-tabs", clearTabs);
  window.addEventListener("vm-update", render);
  window.addEventListener("vm-command-bar-opened", () => {
    const scroller = panel?.querySelector(".vm-scroll");
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: scrollBehavior() });
  });

  const start = () => {
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; place(); });
    }).observe(document.body, { childList: true, subtree: true });
    place();
    window.addEventListener("resize", fitHeight);
    for (const ev of ["pointerup", "pointercancel", "blur"]) window.addEventListener(ev, () => setTimeout(released), true);
    let closeAwayPin = window.__vm.settings.get("closeAwayPin");
    window.__vm.settings.onChange((values) => {
      fitHeight();
      if (values.closeAwayPin !== closeAwayPin) { closeAwayPin = values.closeAwayPin; render(); }
    });
    for (const ev of ["onCreated", "onRemoved", "onChanged", "onMoved", "onImportEnded"]) {
      chrome.bookmarks[ev]?.addListener(() => refresh(true));
    }
    // Whether this window has focus, for link rules. Not document.hasFocus(): it is false whenever a web page has
    // the focus. macOS creates an external link's tab before it focuses the window, so the flag is still false then.
    let windowFocused = true;
    chrome.windows.onFocusChanged.addListener((id) => { windowFocused = id === window.vivaldiWindowId; });
    chrome.tabs.onCreated.addListener((tab) => {
      if (window.__vm.switchingSpace) return; // the landing tab of a space switch belongs to the new space
      if (reopening.has(tab.pendingUrl || tab.url)) return;
      if (window.__vm.peek.creatingTab() || window.__vm.peek.isPeekTab(tab, window.__vm.peek.tabIds())) return; // Peek keeps its tabs out of the space
      const active = state.active;
      const focused = windowFocused;
      chrome.windows.getCurrent().then(async (win) => {
        if (window.__vm.routes.external(tab, focused, win.id)
          && await routeTab(tab).catch((e) => { console.warn("[vivarc] link rule:", e); return true; })) return;
        const data = spacesOf.stamp(tab, active, win.id);
        if (data) chrome.tabs.update(tab.id, { vivExtData: data });
      }).catch(() => {});
      if (tab.windowId !== window.vivaldiWindowId || !opensOnTop(tab)) return;
      landing.add(tab.id);
      setTimeout(() => landing.delete(tab.id), 2000);
      surface(tab.id);
    });
    chrome.tabs.onActivated.addListener(async ({ tabId }) => {
      if (!state.workspaces?.length || window.__vm.switchingSpace) return;
      const tab = await chrome.tabs.get(tabId).catch(() => null);
      if (!tab || window.__vm.peek.isPeekTab(tab, window.__vm.peek.tabIds())) return;
      const space = spacesOf.follow(tab, toldSpace, window.vivaldiWindowId);
      if (space == null) return;
      const activate = spacesOf.findSwitcher(chrome.extension.getBackgroundPage?.()?.webpackChunkgapp_browser_react);
      if (!activate) return;
      toldSpace = space;
      activate(window.vivaldiWindowId, space);
    });
    const unhookClose = spacesOf.onClose(chrome.extension.getBackgroundPage?.()?.webpackChunkgapp_browser_react, window.vivaldiWindowId, closeTabs);
    if (unhookClose) window.addEventListener("pagehide", unhookClose);
    // Closing the active tab (or moving it to another window) can make Vivaldi activate a tab of another space;
    // stay in the space instead, on its most recent tab, or in it empty (#75). The removals of one action (closing
    // several tabs) are gathered first.
    let leaving = null;
    const leftSpace = (tabId) => {
      const tab = state.allTabs.find((t) => t.id === tabId);
      if (routedAway.delete(tabId) || !tab || !state.workspaces?.length || window.__vm.switchingSpace) return;
      leaving ||= { space: spacesOf.of(tab), removed: new Set(), wasActive: false };
      leaving.removed.add(tabId);
      leaving.wasActive ||= !!tab.active;
      clearTimeout(leaving.timer);
      leaving.timer = setTimeout(async () => {
        const { space, removed, wasActive } = leaving;
        leaving = null;
        if (!wasActive || window.__vm.switchingSpace) return;
        const next = spacesOf.stayIn(window.__vm.peek.withoutPeekTabs(await chrome.tabs.query({ currentWindow: true })), space, removed);
        if (next?.tab) {
          await chrome.tabs.update(next.tab.id, { active: true });
          if (BLANK.test(next.tab.pendingUrl || next.tab.url || "")) window.dispatchEvent(new CustomEvent("vm-open-command-bar"));
        }
        else if (next?.empty) await switchSpace({ id: space }, { force: true });
      }, 150);
    };
    chrome.tabs.onRemoved.addListener((id, info) => {
      if (info?.windowId === window.vivaldiWindowId && !info.isWindowClosing) closedIds.add(id);
      if (info?.windowId === window.vivaldiWindowId && !info.isWindowClosing) leftSpace(id);
    });
    chrome.tabs.onDetached.addListener((id, info) => { if (info?.oldWindowId === window.vivaldiWindowId) leftSpace(id); });
    chrome.tabs.onReplaced?.addListener((added, removed) => {
      // A refresh under way may still hold the old id, and would drop the new one from the lists below.
      for (const t of state.allTabs) if (t.id === removed) t.id = added;
      if (selected.delete(removed)) selected.add(added);
      if (selectAnchor === removed) selectAnchor = added;
      for (const [id, kept] of foldedStacks) foldedStacks.set(id, window.__vm.sleep.carry(kept, added, removed));
    });
    for (const ev of ["onCreated", "onRemoved", "onUpdated", "onMoved", "onActivated", "onAttached", "onDetached", "onReplaced"]) {
      // Every window runs its own sidebar and sees the tab events of all windows (a popup loading, another window's
      // titles): only this window's events, or ones that do not say, re-render it.
      chrome.tabs[ev]?.addListener((...args) => {
        const id = eventWindowId(ev, args);
        if (id == null || id === window.vivaldiWindowId) refresh(false);
      });
    }
    setInterval(async () => {
      const brief = (list) => JSON.stringify(list.map((w) => [w.id, w.name, w.emoji, w.icon]));
      if (brief(await readWorkspaces()) !== brief(state.workspaces)) refresh(false);
    }, 3000);
    try {
      vivaldi.runtimePrivate.onProfilesUpdated.addListener(loadProfiles);
      let ownWindow = null;
      chrome.windows.getCurrent().then((win) => { ownWindow = win; }).catch(() => {});
      const peers = window.__vm.spaces.presence(vivaldi.prefs, () => window.__vm.spaces.ownPath(ownWindow, state.profiles));
      window.__vm.onShortcut(async (key) => {
        const path = await window.__vm.spaces.shortcutTarget(state.profiles, key, peers.ask);
        if (path) openProfile(path);
      });
    } catch (e) {
      console.warn("[vivarc] profile switching unavailable:", e);
    }
    loadProfiles();
    console.log("[vivarc] sidebar started");
  };

  const init = async () => {
    if (!(await window.__vm.ready)) return;
    (await store.get("open", [])).forEach((id) => openFolders.add(id));
    await loadLooks();
    icons = await store.get("icons", {});
    looksChannel.onmessage = reloadLooks; // the pinned folders are in every window
    start();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
