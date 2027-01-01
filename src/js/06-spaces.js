// The space bar's data: the other Vivaldi profiles as switchable chips. A profile is Arc's "Profile": its own
// logins, cookies and extensions, in its own window.
(() => {
  const hueOf = (name) => {
    let hash = 0;
    for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
    return hash;
  };

  // A single profile needs no switcher. Chips are sorted by name so the numbered shortcuts stay predictable.
  const profileChips = (profiles) => {
    const real = (profiles || []).filter((p) => !p.guest);
    if (real.length < 2) return [];
    return real
      .map((p) => ({
        path: p.path,
        name: p.name,
        active: !!p.active,
        avatar: p.customAvatar || p.image,
        letter: (p.name || "?").trim().charAt(0).toUpperCase() || "?",
        hue: hueOf(p.name || ""),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  };

  const split = (combo) => String(combo).toLowerCase().split("+").map((k) => k.trim()).filter(Boolean);

  // The profile modifiers (Cmd+Ctrl on macOS, Ctrl+Alt+Shift on Windows, Alt+Shift on Linux) plus one other key: that
  // key, or null.
  const keyWithMods = (combo) => {
    const mods = split(window.__vm.keys?.profileMods || "ctrl+meta");
    const keys = split(combo);
    const rest = keys.filter((k) => !mods.includes(k));
    return keys.length === mods.length + 1 && rest.length === 1 ? rest[0] : null;
  };

  const isKey = (combo, key) => split(combo).sort().join("+") === split(key).sort().join("+");
  const stepOf = (combo) => (isKey(combo, window.__vm.keys?.profileNext || "ctrl+meta+right") ? 1
    : isKey(combo, window.__vm.keys?.profilePrev || "ctrl+meta+left") ? -1 : 0);

  // The previous/next keys go to the previous/next profile that is open (wrapping; `open` lists their paths, see `presence`);
  // 1..9 opens the nth chip, open or not, unless it is the profile on screen.
  const pathForShortcut = (profiles, combo, open) => {
    const chips = profileChips(profiles);
    const key = keyWithMods(combo);
    if (/^[1-9]$/.test(key)) {
      const chip = chips[Number(key) - 1];
      return chip && !chip.active ? chip.path : null;
    }
    const step = stepOf(combo);
    if (!step) return null;
    const reachable = chips.filter((c) => c.active || open.includes(c.path));
    const at = reachable.findIndex((c) => c.active);
    if (reachable.length < 2 || at === -1) return null;
    return reachable[(at + step + reachable.length) % reachable.length].path;
  };

  // Which profiles have a window open. Vivaldi does not say, and its messages, shared data and mutexes stop at the
  // profile, so the windows ask each other through a preference that all profiles share: "who" gets a "here" from
  // every open window. The preference is the version of a custom browser brand, which Vivaldi reads only when the user
  // has set such a brand; then it is left alone and nobody is asked. It is empty again after each question.
  const CHANNEL = "vivaldi.ClientHintsCustomBrandVersion";
  const BRAND = "vivaldi.ClientHintsBrand";
  const CUSTOM_BRAND = 2;
  const ANSWER_MS = 150; // answers take about 1 ms; a closed profile never answers

  // `own` returns this window's profile path, or null for a window that must not count (a private one).
  const presence = (prefs, own) => {
    const self = Math.random().toString(36).slice(2);
    let count = 0;
    let pending = null;
    let asking = null;
    const send = (value) => prefs.set({ path: CHANNEL, value });

    prefs.onChanged.addListener((changed, change) => {
      if (changed !== CHANNEL) return;
      const [, kind, id, from] = /^vivarc:(who|here):([^:]+):(.*)$/.exec(change?.value) || [];
      if (kind === "who" && !id.startsWith(self)) {
        const path = own();
        if (path) send(`vivarc:here:${id}:${path}`);
      } else if (kind === "here" && id === pending?.id) {
        pending.answer(from);
      } else if (kind === "here" && id.startsWith(self)) {
        send(""); // too late to count, but it must not stay in the preference
      }
    });

    const askAll = async (expected) => {
      const read = async (path) => (await prefs.get(path))?.value;
      const [current, brand] = await Promise.all([read(CHANNEL), read(BRAND)]);
      if (brand === CUSTOM_BRAND || (current && !current.startsWith("vivarc:"))) {
        console.warn("[vivarc] a custom browser brand is set: the profile arrows are off");
        return [];
      }
      const id = `${self}-${++count}`;
      const open = new Set();
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, ANSWER_MS);
        pending = { id, answer: (path) => {
          open.add(path);
          if (!expected.every((p) => open.has(p))) return;
          clearTimeout(timer);
          resolve();
        } };
        send(`vivarc:who:${id}:`);
      });
      pending = null;
      send("");
      return [...open];
    };

    // The paths of the open profiles; returns early once every `expected` one has answered.
    const ask = (expected) => {
      asking ||= askAll(expected).finally(() => { asking = null; });
      return asking;
    };
    return { ask };
  };

  // A private window alone does not make its profile open: switching to it would open a new window.
  const ownPath = (win, profiles) => (win && !win.incognito && profiles.find((p) => p.active)?.path) || null;

  // The path a shortcut goes to, or null. `ask` (see `presence`) is called only for the arrows.
  const shortcutTarget = async (profiles, combo, ask) => {
    const others = profileChips(profiles).filter((c) => !c.active).map((c) => c.path);
    let open = [];
    if (stepOf(combo) && others.length) {
      try { open = await ask(others); } catch (e) { console.warn("[vivarc] cannot tell which profiles are open:", e); }
    }
    return pathForShortcut(profiles, combo, open);
  };

  const wantsAccountButton = (profiles) => profileChips(profiles).length === 0;

  // With a profile switcher in the bottom bar, Vivaldi's own account button is redundant.
  const withAccountButton = (list, wanted) => {
    if (list.includes("AccountButton") === wanted) return list;
    if (!wanted) return list.filter((item) => item !== "AccountButton");
    const spacer = list.indexOf("FlexibleSpacer");
    return [...list.slice(0, spacer + 1), "AccountButton", ...list.slice(spacer + 1)];
  };

  const withDownloads = (list) => {
    if (list.includes("PanelDownloads")) return list;
    const update = list.indexOf("UpdateButton");
    return update === -1 ? [...list, "PanelDownloads"] : [...list.slice(0, update), "PanelDownloads", ...list.slice(update)];
  };

  // Every profile gets the Downloads button; the account button gives way to the profile chips.
  const syncBottomBar = async (wantAccount) => {
    const read = async (path) => (await vivaldi.prefs.get(path))?.value;
    const path = "vivaldi.toolbars.tabbar_after";
    const list = await read(path);
    if (Array.isArray(list)) {
      const next = withDownloads(withAccountButton(list, wantAccount));
      if (next.join() !== list.join()) await vivaldi.prefs.set({ path, value: next });
      return;
    }
    const whole = await read("vivaldi.toolbars");
    if (!Array.isArray(whole?.tabbar_after)) return;
    const next = withDownloads(withAccountButton(whole.tabbar_after, wantAccount));
    if (next.join() !== whole.tabbar_after.join()) await vivaldi.prefs.set({ path: "vivaldi.toolbars", value: { ...whole, tabbar_after: next } });
  };

  window.__vm.spaces = { profileChips, stepOf, pathForShortcut, presence, shortcutTarget, ownPath, wantsAccountButton, withAccountButton, withDownloads, syncBottomBar };
})();
