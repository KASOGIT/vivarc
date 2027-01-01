// Vivarc settings: switches that apply live, saved per profile (like the theme) and shared by the profile's windows.
// Precedence: what the user saved, then the install config (~/.vivarc/config.json), then the default.
(() => {
  // hint: one string, or { mac, win } (and linux, where it is not as on Windows) when it names a key or a system option.
  // onClass / offClass: a marker class on #browser while the setting is on / off (the stylesheet reacts to it).
  // classPrefix (choice settings): one class per option, <prefix>-<value>, on for the chosen one.
  // needs: the row shows only while that other setting is on. requires: the row shows only when the install config
  // has that flag (Peek is optional, see 03-peek.js). section: its pane in the settings window, in SECTIONS order (About is
  // the window's own, see 45-settings.js). group: the heading it sits under there. pictures: a choice drawn as cards.
  const SECTIONS = ["Appearance", "Sidebar", "Tabs", "Link preview", "General", "About"];
  const SCHEMA = [
    { key: "glass", section: "Appearance", group: "Colour", label: "Liquid glass", hint: { mac: "Translucent, blurred sidebar, menus and dialogs. Follows Reduce Transparency.", win: "Translucent, blurred sidebar, menus and dialogs." },
      default: false, onClass: "vm-glass" },
    { key: "glassOpacity", section: "Appearance", group: "Colour", type: "range", min: 15, max: 95, step: 1, default: 55, unit: "%", needs: "glass", cssVar: "--vm-glass-opacity",
      label: "Glass opacity", low: "Clear", high: "Frosted" },
    { key: "spaceGradient", section: "Appearance", group: "Colour", label: "Space gradient", hint: "Blend each space's colour into a soft gradient.", default: true, onClass: "vm-gradient" },
    { key: "density", section: "Appearance", group: "Shape and motion", type: "choice", default: "default", classPrefix: "vm-density", pictures: true,
      options: [["compact", "Compact"], ["default", "Default"], ["comfortable", "Comfortable"]],
      label: "Density", hint: "Height of the rows in the sidebar." },
    { key: "corners", section: "Appearance", group: "Shape and motion", type: "choice", default: "default", classPrefix: "vm-corners", pictures: true,
      options: [["sharp", "Sharp"], ["default", "Default"], ["round", "Round"]],
      label: "Corners", hint: "Roundness of rows, menus and dialogs." },
    { key: "motion", section: "Appearance", group: "Shape and motion", type: "choice", default: "full", classPrefix: "vm-motion",
      options: [["full", "Full"], ["reduced", "Reduced"], ["off", "Off"]],
      label: "Motion", hint: { mac: "Reduced keeps fades and drops movement. Reduce Motion in macOS settings always applies.", win: "Reduced keeps fades and drops movement. Turning off animation effects in Windows always applies.", linux: "Reduced keeps fades and drops movement. Turning off animations in your desktop settings always applies." } },
    { key: "urlBar", section: "Sidebar", group: "Address", label: "URL bar", hint: "Always show the address bar. Off, it appears when you edit the address.",
      default: false, onClass: "vm-url-bar" },
    { key: "commandBarAddress", section: "Sidebar", group: "Address", label: "Edit the address in the command bar", hint: { mac: "Cmd+L opens the address in the command bar, like Arc. Off, it is edited in the sidebar.", win: "Ctrl+L opens the address in the command bar, like Arc. Off, it is edited in the sidebar." },
      default: false },
    { key: "spaceBar", section: "Sidebar", group: "Bars", label: "Space bar", hint: "The row of space tiles at the bottom.", default: true, offClass: "vm-no-space-bar" },
    { key: "sidebarSlide", section: "Sidebar", group: "Show and hide", label: "Slide the sidebar", hint: { mac: "Cmd+S slides the page over the sidebar and back. Off, it hides and shows at once.", win: "Ctrl+S slides the page over the sidebar and back. Off, it hides and shows at once." },
      default: true },
    { key: "hideDelay", section: "Sidebar", group: "Show and hide", type: "range", min: 100, max: 1500, step: 50, default: 150, unit: " ms",
      label: "Auto-hide after", hint: "How long a hidden sidebar stays after the pointer leaves. Vivaldi uses the same delay for every bar that auto-hides, the panel bar included.",
      low: "Quick", high: "Slow" }, // applied to Vivaldi's own auto-hide by 11-autohide.js
    { key: "compactBottomBar", section: "Sidebar", group: "Bars", label: "Compact bottom bar", hint: "A tighter row for profiles and downloads.", default: true,
      fromConfig: (c) => c.compactBottomBar, onClass: "vm-compact-bottom" },
    { key: "archive", section: "Tabs", group: "Archive", label: "Archive inactive tabs", hint: "Close tabs left unopened, like Arc. Pins, favorites and tabs playing sound stay.",
      default: false },
    { key: "archiveHours", section: "Tabs", group: "Archive", type: "range", min: 1, max: 168, step: 1, default: 12, unit: " h", needs: "archive",
      label: "Archive after", low: "1 hour", high: "7 days" },
    { key: "backCloses", section: "Tabs", group: "Closing", label: "Back closes opened tabs", hint: "Going back on a tab a link opened, with no page to go back to, closes it and returns to the page it came from, like Arc.",
      default: true },
    { key: "closeAwayPin", section: "Tabs", group: "Closing", label: "Close navigated pinned tabs",
      hint: "The – button on a pinned tab that navigated away closes the tab instead of separating it. The pin stays, and Separate stays in the right-click menu.",
      default: true },
    { key: "peek", section: "Link preview", group: "Peek", label: "Link preview (Peek)", hint: "Open some links in a floating window over the page. Esc closes it.",
      default: true, requires: "peekInstalled" },
    { key: "peekPinned", section: "Link preview", group: "Peek", label: "From pinned tabs", hint: "A link to another site opens in the preview, like Arc.",
      default: true, needs: "peek", requires: "peekInstalled" },
    { key: "peekShortcut", section: "Link preview", group: "Peek", type: "choice", default: "alt", needs: "peek", requires: "peekInstalled",
      options: [["alt", null], ["shift", null], ["none", "Off"]],
      label: "Shortcut", hint: { mac: "Click a link with this key held. Cmd+click still opens a new tab.", win: "Click a link with this key held. Ctrl+click still opens a new tab." } },
    { key: "peekDim", section: "Link preview", group: "Peek", label: "Dim the page behind", default: true, needs: "peek", requires: "peekInstalled" },
    { key: "searchSuggestions", section: "General", group: "Command bar", label: "Search suggestions", hint: "From your default search engine, in the command bar.",
      default: true, fromConfig: (c) => (c.suggestions === undefined ? undefined : c.suggestions !== "off" && c.suggestions !== false) },
    { key: "updateCheck", section: "General", group: "Updates", label: "Check for updates", hint: "Ask GitHub now and then for a new Vivarc release. Off, nothing is requested.",
      default: true },
    { key: "releaseNotes", section: "General", group: "Updates", label: "Show release notes after an update", hint: "Opens what changed in a new tab the first time Vivaldi starts after a Vivarc update.",
      default: true },
  ];

  const resolve = (schema, config, saved) => Object.fromEntries(schema.map((s) => {
    const mine = saved?.[s.key];
    if (s.type === "choice") return [s.key, s.options.some(([value]) => value === mine) ? mine : s.default];
    if (s.type === "range") {
      return [s.key, typeof mine === "number" && Number.isFinite(mine) ? Math.min(s.max, Math.max(s.min, Math.round(mine))) : s.default];
    }
    const fromConfig = s.fromConfig?.(config || {});
    const base = typeof fromConfig === "boolean" ? fromConfig : s.default;
    return [s.key, typeof mine === "boolean" ? mine : base];
  }));

  // CSS custom properties for the range settings, set on #browser.
  const vars = (schema, values) => Object.fromEntries(schema.filter((s) => s.cssVar).map((s) => [s.cssVar, `${values[s.key]}${s.unit || ""}`]));

  const classes = (schema, values) => Object.fromEntries(schema.flatMap((s) => [
    ...(s.onClass ? [[s.onClass, !!values[s.key]]] : []),
    ...(s.offClass ? [[s.offClass, !values[s.key]]] : []),
    ...(s.classPrefix ? s.options.map(([value]) => [`${s.classPrefix}-${value}`, values[s.key] === value]) : []),
  ]));

  const reduceMotion = (values, systemReduce) => values.motion !== "full" || !!systemReduce;

  const visible = (schema, config) => schema.filter((s) => !s.requires || !!config?.[s.requires]);

  const sections = (schema, config) => SECTIONS
    .map((title) => ({ title, items: visible(schema, config).filter((s) => s.section === title) }))
    .filter((section) => section.items.length)
    .map(({ title, items }) => ({ title, items,
      groups: [...new Set(items.map((s) => s.group))].map((group) => ({ title: group, items: items.filter((s) => s.group === group) })) }));

  const shownRows = (schema, values) => schema.filter((s) => !s.needs || !!values[s.needs]);

  // A hint is one string, or { mac, win } when the text names a key or a system option.
  // Linux has the keys of Windows, so it has the Windows hint unless an entry says otherwise.
  const hint = (item, platform) => (typeof item.hint === "object" ? item.hint[platform] ?? item.hint.win : item.hint) ?? null;

  // An option with no name of its own is a key held while clicking.
  const optionName = ([value, name]) => name ?? `${window.__vm.keyLabel(value)}+click`;

  // The rows on show that hold every word typed, in their texts or in the names of their pane and heading. Those that
  // hold them all in their label come first.
  const search = (query, schema, config, values, platform) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const holds = (text) => words.every((word) => text.toLowerCase().includes(word));
    const found = shownRows(visible(schema, config), values)
      .filter((s) => holds([s.label, hint(s, platform), s.section, s.group, s.low, s.high, ...(s.options ?? []).map(optionName)].join(" ")));
    return [...found.filter((s) => holds(s.label)), ...found.filter((s) => !holds(s.label))];
  };

  const api = { SCHEMA, resolve, classes, vars, visible, sections, shownRows, optionName, search, hint, reduceMotion };
  window.__vm.settings = api;
  if (!window.__vm.store) return;

  const { store, config } = window.__vm;
  const listeners = new Set();
  const channel = new BroadcastChannel("vivarc-settings");
  // A copy of the saved values in localStorage is read synchronously, so the first modules to start (Peek injects
  // into the restored pages right away) see the user's settings rather than the defaults until IndexedDB answers.
  const CACHE = "vivarc-settings";
  const cached = () => { try { return JSON.parse(localStorage.getItem(CACHE) || "{}") || {}; } catch (_) { return {}; } };
  let saved = cached();
  let values = resolve(SCHEMA, config, saved);

  const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const apply = (browser) => {
    browser.classList.toggle("vm-reduce-motion", reduceMotion(values, systemMotion.matches));
    for (const [name, on] of Object.entries(classes(SCHEMA, values))) browser.classList.toggle(name, on);
    for (const [name, value] of Object.entries(vars(SCHEMA, values))) browser.style.setProperty(name, value);
  };
  const update = (next) => {
    saved = next || {};
    try { localStorage.setItem(CACHE, JSON.stringify(saved)); } catch (_) {}
    values = resolve(SCHEMA, config, saved);
    const browser = document.querySelector("#browser");
    if (browser) apply(browser);
    listeners.forEach((fn) => fn(values));
  };
  const persist = () => { store.set("settings", saved); channel.postMessage(saved); };

  Object.assign(api, {
    get: (key) => values[key],
    all: () => ({ ...values }),
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    set: (key, value) => { update({ ...saved, [key]: value }); persist(); },
    reset: () => { update({}); persist(); },
  });

  systemMotion.addEventListener("change", () => {
    const browser = document.querySelector("#browser");
    if (browser) apply(browser);
  });
  channel.onmessage = (e) => update(e.data);
  window.__vm.onMark(apply);
  store.get("settings", {}).then(update);
})();
