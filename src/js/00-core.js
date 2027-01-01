// Vivarc core: config, the "vm-on" marker class (all CSS is scoped to it), a small IndexedDB store,
// and a hook on Vivaldi's keyboard-shortcut event, shared by the other modules through window.__vm.
(() => {
  const defaults = {
    hideWorkspaceButton: true,
    compactBottomBar: true,
    suggestions: "on", // "off" turns them off; "ddg" from older configs still means on
    spaceFolderTitle: "Vivarc",
  };
  const config = { ...defaults, ...(window.__vmConfig || {}) };

  // The installer passes its platform's shortcut table (vivarc.py KEYS). These copies only cover a bundle built
  // before the table existed. On Windows Ctrl stands in for Cmd: the OS keeps most Win-key chords for itself. Linux has
  // the Windows keys, except that GNOME keeps Ctrl+Alt(+Shift)+arrows for its own workspaces.
  const KEYMAPS = {
    mac: { commandBar: "meta+t", copyUrl: "shift+meta+c", toggleSidebar: "meta+s", profilePrev: "ctrl+meta+left",
      profileNext: "ctrl+meta+right", profileMods: "ctrl+meta", spacePrev: "alt+meta+left", spaceNext: "alt+meta+right",
      spaceNew: "ctrl+meta+n", tabNext: "ctrl+tab", tabPrev: "ctrl+shift+tab", editAddress: "meta+l" },
    win: { commandBar: "ctrl+t", copyUrl: "ctrl+shift+c", toggleSidebar: "ctrl+s", profilePrev: "ctrl+alt+shift+left",
      profileNext: "ctrl+alt+shift+right", profileMods: "ctrl+alt+shift", spacePrev: "ctrl+alt+left",
      spaceNext: "ctrl+alt+right", spaceNew: "ctrl+alt+n", tabNext: "ctrl+tab", tabPrev: "ctrl+shift+tab", editAddress: "ctrl+l" },
    linux: { commandBar: "ctrl+t", copyUrl: "ctrl+shift+c", toggleSidebar: "ctrl+s", profilePrev: "alt+shift+up",
      profileNext: "alt+shift+down", profileMods: "alt+shift", spacePrev: "alt+shift+left", spaceNext: "alt+shift+right",
      spaceNew: "ctrl+alt+n", tabNext: "ctrl+tab", tabPrev: "ctrl+shift+tab", editAddress: "ctrl+l" },
  };
  const LABELS = { mac: { meta: "Cmd", alt: "Option", ctrl: "Ctrl", shift: "Shift" },
    win: { meta: "Win", alt: "Alt", ctrl: "Ctrl", shift: "Shift" },
    linux: { meta: "Super", alt: "Alt", ctrl: "Ctrl", shift: "Shift" } };
  const system = navigator.userAgentData?.platform || navigator.platform || "";
  const detected = /win/i.test(system) ? "win" : /linux/i.test(system) ? "linux" : "mac";
  const platform = KEYMAPS[config.platform] ? config.platform : detected;
  const keys = { ...KEYMAPS[platform], ...(config.keys || {}) };
  const labels = { ...LABELS[platform], ...(config.keyLabels || {}) };
  // "ctrl+alt+n" -> "Ctrl+Alt+N" (macOS: "ctrl+meta+n" -> "Ctrl+Cmd+N")
  const keyLabel = (combo) => String(combo).split("+")
    .map((k) => labels[k] || (k.length === 1 ? k.toUpperCase() : k.charAt(0).toUpperCase() + k.slice(1))).join("+");

  const subscribers = new Set();
  const dbReady = new Promise((resolve, reject) => {
    const req = indexedDB.open("vivarc", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const store = {
    get: (key, fallback) => dbReady.then((db) => new Promise((resolve) => {
      const q = db.transaction("kv").objectStore("kv").get(key);
      q.onsuccess = () => resolve(q.result ?? fallback);
      q.onerror = () => resolve(fallback);
    })).catch(() => fallback),
    set: (key, value) => dbReady.then((db) => new Promise((resolve) => {
      const t = db.transaction("kv", "readwrite");
      t.objectStore("kv").put(value, key);
      t.oncomplete = () => resolve();
      t.onerror = () => resolve();
    })).catch(() => {}),
    // Read and write in one transaction: every window runs the mod, and IndexedDB serializes these across them.
    update: (key, fn, fallback) => dbReady.then((db) => new Promise((resolve) => {
      const t = db.transaction("kv", "readwrite");
      const kv = t.objectStore("kv");
      const q = kv.get(key);
      q.onsuccess = () => kv.put(fn(q.result ?? fallback), key);
      t.oncomplete = () => resolve();
      t.onerror = () => resolve();
    })).catch(() => {}),
  };

  const normalise = (combo) => String(combo).toLowerCase().split("+").map((s) => s.trim()).sort().join("+");
  let last = { key: "", at: 0 };
  const handler = (...args) => {
    const combo = args.find((a) => typeof a === "string");
    if (!combo) return;
    const key = normalise(combo);
    const now = Date.now();
    if (key === last.key && now - last.at < 250) return;
    last = { key, at: now };
    subscribers.forEach((fn) => fn(key, combo));
  };
  try {
    vivaldi.tabsPrivate.onKeyboardShortcut.addListener(handler);
  } catch (e) {
    console.warn("[vivarc] shortcut hook unavailable:", e);
  }

  // Vivaldi keeps a tab's tile ("split view") membership in its vivExtData JSON: {tiling: {id, layout, type, index}}.
  const tilingOf = (tab) => {
    try { return JSON.parse(tab?.vivExtData || "{}").tiling; } catch (_) { return undefined; }
  };

  // navigator.clipboard rejects while the page's webview holds focus, which it does after a click in the sidebar.
  // A copy event fired by execCommand works regardless, as Vivaldi's own UI does it.
  const copyText = (text) => {
    const onCopy = (e) => { e.clipboardData.setData("text/plain", text); e.preventDefault(); e.stopPropagation(); };
    document.addEventListener("copy", onCopy);
    document.execCommand("copy");
    document.removeEventListener("copy", onCopy);
  };

  const TRACKERS = new Set(["fbclid", "gclid", "dclid", "msclkid", "mc_cid", "mc_eid", "igshid", "ref_src"]);
  // Filters the raw query so the parameters that stay keep their exact encoding.
  const cleanUrl = (url) => {
    let parsed;
    try { parsed = new URL(url); } catch (_) { return url; }
    if (!/^https?:$/.test(parsed.protocol) || !parsed.search) return url;
    const pairs = parsed.search.slice(1).split("&");
    const kept = pairs.filter((pair) => {
      const key = pair.split("=")[0].toLowerCase();
      return pair && !key.startsWith("utm_") && !TRACKERS.has(key);
    });
    if (kept.length === pairs.length) return url;
    parsed.search = kept.length ? `?${kept.join("&")}` : "";
    return parsed.toString();
  };

  // An overlay fades out (inert meanwhile), then goes: removed on its own transition's end, or after 250 ms if none runs.
  const leave = (node) => {
    if (!node) return;
    node.classList.add("vm-leaving");
    node.inert = true;
    let gone = false;
    const done = () => { if (!gone) { gone = true; node.remove(); } };
    node.addEventListener("transitionend", (e) => { if (e.target === node) done(); });
    setTimeout(done, 250);
  };

  window.__vm = { config, store, normalise, tilingOf, platform, keys, keyLabel, copyText, cleanUrl, leave,
    onShortcut: (fn) => subscribers.add(fn) };
  document.documentElement.classList.add(`vm-platform-${platform}`);

  // Vivaldi re-renders #browser's class list, so the marker classes are re-applied whenever they go missing.
  const markListeners = new Set();
  let watched = null;
  const mark = () => {
    const browser = document.querySelector("#browser");
    if (!browser) return false;
    browser.classList.add("vm-on");
    browser.classList.toggle("vm-hide-workspaces", !!config.hideWorkspaceButton);
    markListeners.forEach((fn) => fn(browser));
    if (watched !== browser) {
      watched = browser;
      new MutationObserver(() => { if (!browser.classList.contains("vm-on")) mark(); })
        .observe(browser, { attributes: true, attributeFilter: ["class"] });
    }
    return true;
  };
  window.__vm.onMark = (fn) => { markListeners.add(fn); if (watched) fn(watched); };
  if (!mark()) {
    const observer = new MutationObserver(() => { if (mark()) observer.disconnect(); });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  // The UI modules stay dormant unless the stylesheet is loaded too (e.g. a profile not set up yet).
  let cssResolve;
  window.__vm.cssLoaded = false;
  window.__vm.ready = new Promise((resolve) => { cssResolve = resolve; });
  const checkCss = (tries = 0) => {
    const browser = document.querySelector("#browser");
    if (browser && getComputedStyle(browser).getPropertyValue("--vm-css").trim() === "1") {
      window.__vm.cssLoaded = true;
      cssResolve(true);
    } else if (tries < 20) {
      setTimeout(() => checkCss(tries + 1), 250);
    } else {
      cssResolve(false);
    }
  };
  checkCss();
  console.log("[vivarc] core started");
})();
