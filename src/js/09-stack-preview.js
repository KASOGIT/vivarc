// The preview of a collapsed stack: rest the pointer on its header and its tabs show beside the sidebar, the last used
// first, with a field to search them. It takes the keyboard while it is open and gives it back when it closes.
(() => {
  const REST = 800; // ms on the header before it opens
  const CROSS = 250; // ms to go from the header to the preview
  const GAP = 8; // px around it
  const { byUse, step } = window.__vm.recent;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };

  const ago = (then, now) => {
    if (!then) return "";
    const minutes = Math.floor((now - then) / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;
    return minutes < 1440 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} d ago`;
  };

  // The tabs that hold every word of the query in their title or address.
  const matching = (tabs, query) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return tabs.filter((t) => words.every((word) => `${t.title} ${t.url}`.toLowerCase().includes(word)));
  };

  const typing = (field) => !!field && (field.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName));

  // On the page's side of the sidebar, level with the header as far as the window's height allows.
  const place = (head, side, size, page) => ({
    left: side.left > page.width - side.right ? side.left - GAP - size.width : side.right + GAP,
    top: Math.max(GAP, Math.min(head.top, page.height - GAP - size.height)),
  });

  // panel: the sidebar. headOf(id): a stack's header as it is now. tabsOf(id): its tabs, null unless it is collapsed.
  // icon(tab): a tab's icon. pick(id): goes to a tab. busy(): true while nothing may open, as during a drag.
  const create = ({ panel, headOf, tabsOf, icon, pick, busy }) => {
    let resting = null; // the timer of a header under the pointer
    let leaving = null; // the timer of a pointer that left the header or the preview
    let open = null;
    let done = null; // the stack it was closed on, by a pick, Escape or a press, while the pointer is still on its header

    const select = (id) => {
      open.at = id;
      for (const [tabId, { row }] of open.rows) {
        row.classList.toggle("sel", tabId === id);
        row.setAttribute("aria-selected", String(tabId === id));
      }
      open.rows.get(id)?.row.scrollIntoView({ block: "nearest" });
    };

    // A row lives as long as its tab looks the same: a tab that loads must not swallow a click on another one.
    const rowOf = (tab) => {
      const sig = JSON.stringify([tab.title, tab.url, tab.favIconUrl, tab.active]);
      const known = open.rows.get(tab.id);
      if (known?.sig === sig) return known.row;
      const row = el("div", "vm-preview-row");
      row.setAttribute("role", "option");
      const text = el("div", "vm-preview-text");
      text.append(el("span", "vm-title", tab.title || tab.url), el("span", "vm-preview-ago", tab.active ? "Just now" : ago(tab.lastAccessed, Date.now())));
      row.append(icon(tab), text);
      row.addEventListener("mousemove", () => { if (open.at !== tab.id) select(tab.id); });
      row.addEventListener("click", () => go(tab.id));
      open.rows.set(tab.id, { sig, row });
      return row;
    };

    const list = (tabs) => {
      const found = matching(byUse(tabs), open.field.value);
      const rows = found.map(rowOf);
      open.found = found.map((t) => t.id);
      open.list.replaceChildren(...(rows.length ? rows : [el("div", "vm-preview-none", "No tabs found")]));
      select(open.found.includes(open.at) ? open.at : open.found[0]);
    };

    // It leaves the timer of another header alone: the pointer may already rest there.
    const close = () => {
      stay();
      if (!open) return;
      const { node, field, back } = open;
      open = null;
      if (document.activeElement === field) back?.focus();
      window.__vm.leave(node);
    };
    const forget = () => { clearTimeout(resting?.timer); resting = null; };
    const hovered = (id) => !!headOf(id)?.matches(":hover");
    const dismiss = (id = open?.id ?? resting?.id) => { forget(); close(); if (hovered(id)) done = id; };
    const go = (id) => { dismiss(); pick(id); };

    // It never moves down, so a search that shortens the list leaves the field where it is.
    const fit = () => {
      const { node, id } = open;
      const { left, top } = place(headOf(id).getBoundingClientRect(), panel().getBoundingClientRect(),
        { width: node.offsetWidth, height: node.offsetHeight }, { width: window.innerWidth, height: window.innerHeight });
      open.top = Math.min(open.top, top);
      node.style.left = `${left}px`;
      node.style.top = `${open.top}px`;
    };

    const onKey = (e) => {
      if (e.isComposing) return;
      const { found, at } = open;
      if (e.key === "Escape") dismiss();
      else if (e.key === "Enter") { if (found.length) go(at); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (found.length) select(found[step(found.indexOf(at), e.key === "ArrowDown" ? 1 : -1, found.length)]);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };

    const show = (id) => {
      const tabs = tabsOf(id);
      // A header that a render replaced never says that the pointer left.
      if (!tabs || busy() || typing(document.activeElement) || !hovered(id)) return;
      close();
      const node = el("div", "vm-menu vm-stack-preview");
      const field = el("input", "vm-preview-field");
      field.placeholder = "Search Tabs";
      field.spellcheck = false;
      const box = el("div", "vm-preview-list");
      box.setAttribute("role", "listbox");
      node.append(field, box);
      open = { id, node, field, list: box, rows: new Map(), found: [], at: null, top: Infinity, back: document.activeElement };
      list(tabs);
      field.addEventListener("input", () => { open.at = null; list(tabsOf(id)); });
      field.addEventListener("keydown", onKey);
      node.addEventListener("mousedown", (e) => { if (e.target !== field) e.preventDefault(); });
      node.addEventListener("mouseenter", stay);
      node.addEventListener("mouseleave", leave);
      (document.querySelector("#browser") || document.body).append(node);
      fit();
      field.focus();
    };

    const stay = () => { clearTimeout(leaving); leaving = null; };
    const leave = () => {
      forget();
      stay();
      if (open) leaving = setTimeout(close, CROSS);
    };

    // A menu's shield covers the header, which then says that the pointer left: only a pointer seen elsewhere counts.
    const moved = () => { if (done && !busy() && !hovered(done)) done = null; };
    document.addEventListener("mousemove", moved);

    const watch = (head, id) => {
      head.addEventListener("mouseenter", () => {
        if (open?.id === id) return stay();
        if (resting?.id === id || done === id) return;
        forget();
        resting = { id, timer: setTimeout(() => { resting = null; show(id); }, REST) };
      });
      head.addEventListener("mouseleave", () => { moved(); leave(); });
      head.addEventListener("pointerdown", () => dismiss(id));
    };

    // After a render: the stack may have gained or lost a tab, or be gone or open.
    const update = () => {
      if (!open) return;
      const tabs = tabsOf(open.id);
      if (!tabs) return close();
      list(tabs);
      fit();
      if (!leaving && !hovered(open.id) && !open.node.matches(":hover")) leave();
    };

    return { watch, update, close: () => dismiss() };
  };

  window.__vm.stackPreview = { ago, matching, place, create };
})();
