// Vivarc settings window: the settings of 01-settings.js in panes, one per section, listed in the left column under a
// search field. Typing there puts the results in place of the panes. A setting that depends on another shows only while
// that one is on.
(() => {
  const { settings } = window.__vm;
  let overlay = null, search = null, nav = null, status = null, title = null, body = null;
  let pane = null; // the section on show
  let results = [], picked = 0;
  settings.isOpen = () => !!overlay;
  let unsubs = [], unwatch = null;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };

  const forget = () => { unsubs.forEach((off) => off()); unsubs = []; };
  // Runs now and after each change, another window's included, until the pane goes.
  const follow = (sync) => { unsubs.push(settings.onChange(sync)); sync(); };
  const close = () => {
    if (!overlay) return;
    window.__vm.leave(overlay);
    overlay = null;
    forget();
    unwatch();
  };

  const versionLink = (version) => (/^\d+(\.\d+)*$/.test(version)
    ? { label: `Vivarc ${version}`, url: `https://github.com/KASOGIT/vivarc/releases/tag/v${version}` }
    : null);

  const guideLink = (startUrl) => (startUrl ? { label: "Vivarc Guide", url: startUrl } : null);

  const visit = (url) => { close(); chrome.tabs.create({ url }); };

  // The About pane: rows with a button, listed and searched like the settings.
  const about = () => {
    const link = (at, hint, action) => at && { section: "About", group: "Vivarc", type: "action", label: at.label, hint, action, run: () => visit(at.url) };
    return [
      link(versionLink(window.__vm.config.version), "What changed in this version.", "Release Notes"),
      link(guideLink(window.__vm.config.startUrl), "What Vivarc does and its shortcuts.", "Open"),
      link({ label: "Vivarc on Reddit", url: window.__vm.communityUrl }, "Questions, ideas and news.", "Open"),
      { section: "About", group: "This profile", type: "action", label: "Reset to defaults", hint: "Settings are saved for this profile. This puts all of them back.", action: "Reset", run: () => settings.reset() },
    ].filter(Boolean);
  };
  const rows = () => [...settings.SCHEMA, ...about()];

  const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const ICONS = {
    Appearance: icon('<path d="M12 4c3 3.6 5 6.2 5 9a5 5 0 0 1-10 0c0-2.8 2-5.4 5-9z"/>'),
    Sidebar: icon('<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M10 5v14"/>'),
    Tabs: icon('<rect x="4" y="9" width="16" height="10" rx="2.5"/><path d="M7 5h10"/>'),
    "Link preview": icon('<path d="M13 5h6v6M19 5l-8 8M10 6H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-3"/>'),
    General: icon('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.5"/><circle cx="8" cy="16" r="2.5"/>'),
    About: icon('<path d="M12 11v6M12 7v.01"/>'),
  };
  const badge = (section) => {
    const mark = el("span", "vm-set-icon");
    mark.innerHTML = ICONS[section];
    mark.dataset.pane = section;
    return mark;
  };

  // ---- rows ----
  const textOf = (item) => {
    const text = el("div", "vm-set-text");
    text.append(el("div", "vm-set-label", item.label));
    const hint = settings.hint(item, window.__vm.platform);
    if (hint) text.append(el("div", "vm-set-hint", hint));
    return text;
  };

  const rangeRow = (item) => {
    const line = el("label", "vm-set-row");
    const value = el("span", "vm-set-value");
    const slider = el("input", "vm-set-slider");
    Object.assign(slider, { type: "range", min: String(item.min), max: String(item.max), step: String(item.step) });
    const ends = el("div", "vm-set-ends");
    ends.append(el("span", null, item.low), value, el("span", null, item.high));
    slider.addEventListener("input", () => settings.set(item.key, Number(slider.value)));
    follow(() => {
      slider.value = String(settings.get(item.key));
      value.textContent = `${slider.value}${item.unit || ""}`;
    });
    const control = el("div", "vm-set-range");
    control.append(slider, ends);
    line.append(textOf(item), control);
    return line;
  };

  // One radio button per option, drawn as segments, or as cards with a picture (vivarc.css draws it from data-picture).
  const choiceRow = (item) => {
    const line = el("div", "vm-set-row");
    const group = el("div", item.pictures ? "vm-set-cards" : "vm-set-segments");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", item.label);
    group.append(...item.options.map(([value, name]) => {
      const option = el("label", "vm-set-option");
      const radio = el("input");
      Object.assign(radio, { type: "radio", name: `vm-set-${item.key}`, value });
      follow(() => { radio.checked = settings.get(item.key) === value; });
      radio.addEventListener("change", () => settings.set(item.key, value));
      option.append(radio);
      if (item.pictures) {
        const picture = el("i", "vm-set-picture");
        picture.dataset.picture = `${item.key}-${value}`;
        picture.append(el("b"), el("b"), el("b"));
        option.append(picture);
      }
      option.append(el("span", null, settings.optionName([value, name])));
      return option;
    }));
    line.append(textOf(item), group);
    return line;
  };

  const switchRow = (item) => {
    const line = el("label", "vm-set-row");
    const box = el("input", "vm-set-switch");
    box.type = "checkbox";
    follow(() => { box.checked = !!settings.get(item.key); });
    box.addEventListener("change", () => settings.set(item.key, box.checked));
    line.append(textOf(item), box);
    return line;
  };

  const actionRow = (item) => {
    const line = el("div", "vm-set-row");
    const button = el("button", "vm-set-action", item.action);
    button.addEventListener("click", item.run);
    line.append(textOf(item), button);
    return line;
  };

  const ROWS = { range: rangeRow, choice: choiceRow, action: actionRow };
  const row = (item) => {
    const line = (ROWS[item.type] ?? switchRow)(item);
    if (item.needs) follow(() => { line.hidden = !settings.shownRows([item], settings.all()).length; });
    return line;
  };

  // ---- the window ----
  const sections = () => settings.sections(rows(), window.__vm.config);
  // Shows a pane, or the pane of the setting `found`, on its row.
  const show = (section, found = null) => {
    pane = section;
    forget();
    title.textContent = section;
    let target = null;
    body.replaceChildren(...sections().find((s) => s.title === section).groups.map((group) => {
      const part = el("section", "vm-set-section");
      const card = el("div", "vm-set-group");
      card.append(...group.items.map((item) => {
        const line = row(item);
        if (item.label === found?.label) target = line;
        return line;
      }));
      part.append(el("div", "vm-set-section-title", group.title), card);
      return part;
    }));
    body.scrollTop = 0;
    if (target) {
      target.classList.add("vm-set-flash");
      target.scrollIntoView({ block: "center" });
      // A button would be pressed by the Enter that opened the result, if it is held: its row takes the focus instead.
      target.tabIndex = -1;
      (target.querySelector("input:checked") ?? target.querySelector("input") ?? target).focus({ preventScroll: true });
    }
    list();
  };

  const paneRow = ({ title: name }) => {
    const button = el("button", "vm-set-pane");
    button.append(badge(name), el("span", "vm-set-pane-name", name));
    if (name === pane) button.setAttribute("aria-current", "page");
    // The list is made again: the focus goes to the same pane in the new one.
    button.addEventListener("click", () => { show(name); nav.querySelector("[aria-current]").focus(); });
    return button;
  };
  const resultRow = (item, i) => {
    const button = el("button", "vm-set-result");
    const text = el("span", "vm-set-result-text");
    text.append(el("span", "vm-set-result-name", item.label), el("span", "vm-set-result-place", `${item.section} › ${item.group}`));
    button.append(badge(item.section), text);
    button.classList.toggle("sel", i === picked);
    button.id = `vm-set-result-${i}`;
    button.tabIndex = -1;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(i === picked));
    button.addEventListener("click", () => { picked = i; show(item.section, item); });
    return button;
  };
  // The focus stays in the search field while the arrows pick a result: the field tells screen readers which one.
  const describe = (found) => {
    search.setAttribute("aria-expanded", String(found));
    if (found) {
      nav.setAttribute("role", "listbox");
      nav.setAttribute("aria-label", "Settings");
      search.setAttribute("aria-activedescendant", `vm-set-result-${picked}`);
    } else {
      nav.removeAttribute("role");
      nav.removeAttribute("aria-label");
      search.removeAttribute("aria-activedescendant");
    }
  };
  // The left column: the panes, or what the search finds.
  const list = () => {
    const query = search.value;
    if (!query.trim()) {
      nav.replaceChildren(...sections().map(paneRow));
      status.textContent = "";
      describe(false);
      return;
    }
    results = settings.search(query, rows(), window.__vm.config, settings.all(), window.__vm.platform);
    picked = Math.min(picked, Math.max(0, results.length - 1));
    nav.replaceChildren(...(results.length ? results.map(resultRow) : [el("div", "vm-set-none", "No settings found")]));
    status.textContent = results.length ? `${results.length} setting${results.length === 1 ? "" : "s"} found` : "No settings found";
    describe(results.length > 0);
  };
  const onSearchKey = (e) => {
    if (e.isComposing || e.keyCode === 229) return; // the input method's own key
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!search.value.trim() || !(step || e.key === "Enter")) return;
    e.preventDefault();
    if (step) {
      picked = Math.max(0, Math.min(results.length - 1, picked + step));
      list();
      nav.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
    } else if (results[picked]) show(results[picked].section, results[picked]);
  };

  const open = () => {
    if (!window.__vm.cssLoaded) return;
    if (overlay) return close();
    overlay = el("div", "vm-set-overlay");
    const card = el("div", "vm-set-card");
    card.tabIndex = -1;
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", "Vivarc Settings");
    const side = el("div", "vm-set-side");
    search = el("input", "vm-set-search");
    Object.assign(search, { type: "text", placeholder: "Search settings", spellcheck: false, autocomplete: "off" });
    for (const [name, value] of [["aria-label", "Search settings"], ["role", "combobox"], ["aria-autocomplete", "list"], ["aria-controls", "vm-set-nav"]]) {
      search.setAttribute(name, value);
    }
    search.addEventListener("input", () => { picked = 0; list(); });
    search.addEventListener("keydown", onSearchKey);
    nav = el("div", "vm-set-nav");
    nav.id = "vm-set-nav";
    status = el("div", "vm-set-status");
    status.setAttribute("role", "status");
    side.append(search, nav, status);
    const main = el("div", "vm-set-main");
    const head = el("div", "vm-set-head");
    title = el("div", "vm-set-title");
    const x = el("button", "vm-set-close", "✕");
    x.setAttribute("aria-label", "Close");
    x.addEventListener("click", close);
    head.append(title, x);
    body = el("div", "vm-set-body");
    main.append(head, body);
    card.append(side, main);
    // "/" goes to the search, and Tab goes round the window: the sidebar and the page are still behind it.
    card.addEventListener("keydown", (e) => {
      let to = null;
      if (e.key === "/" && e.target !== search) to = search;
      if (e.key === "Tab") {
        const stops = [...card.querySelectorAll("input:not([type=radio]), input:checked, button")].filter((n) => n.checkVisibility());
        if (e.shiftKey && (e.target === stops[0] || e.target === card)) to = stops.at(-1);
        if (!e.shiftKey && e.target === stops.at(-1)) to = stops[0];
      }
      if (!to) return;
      e.preventDefault();
      to.focus();
    });
    overlay.append(card);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
    show("Appearance");
    unwatch = settings.onChange(() => { if (search.value.trim()) list(); });
    (document.querySelector("#browser") || document.body).append(overlay);
    card.focus();
  };

  window.__vm.settingsPanel = { versionLink, guideLink };

  window.__vm.onShortcut((key) => {
    if (key !== "esc" || !overlay) return;
    if (search.value) { search.value = ""; list(); } else close();
  });
  window.addEventListener("vm-open-settings", open);
})();
