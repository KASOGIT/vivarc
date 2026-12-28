// Tab stacks (#122): Vivaldi's own tab stacks, which the sidebar shows as a group. Pure helpers, tested.
(() => {
  // The stack a tab belongs to: Vivaldi keeps it in the tab's vivExtData ("group"); "" for a loose tab.
  const groupOf = (tab) => {
    try { return JSON.parse(tab?.vivExtData || "{}").group || ""; } catch (_) { return ""; }
  };
  // A stack's name: Vivaldi's own stack title ("fixedGroupTitle" on its tabs), or "" when it has none.
  const nameOf = (tabs) => {
    for (const t of tabs) { try { const n = JSON.parse(t.vivExtData || "{}").fixedGroupTitle; if (n) return n; } catch (_) {} }
    return "";
  };
  // Its color, one of Vivaldi's ("groupColor" on its tabs), or "".
  const colorOf = (tabs) => {
    for (const t of tabs) { try { const c = JSON.parse(t.vivExtData || "{}").groupColor; if (c) return c; } catch (_) {} }
    return "";
  };
  // What the sidebar lists, newest first as for loose tabs: a tab, or a stack where its newest tab would be. A
  // stack's tabs keep their order (oldest first). A "stack" of one tab is shown as a plain tab.
  const layout = (tabs) => {
    const stacks = new Map();
    for (const t of tabs) {
      const id = groupOf(t);
      if (id) stacks.set(id, [...(stacks.get(id) || []), t]);
    }
    const entries = [];
    for (const t of tabs) {
      const id = groupOf(t);
      if (!id || stacks.get(id).length < 2) entries.push({ type: "tab", tab: t, index: t.index });
    }
    for (const [id, members] of stacks) {
      if (members.length < 2) continue;
      const ordered = members.slice().sort((a, b) => a.index - b.index);
      entries.push({ type: "stack", id, tabs: ordered, index: ordered.at(-1).index });
    }
    return entries.sort((a, b) => b.index - a.index);
  };
  // Shift+click: every visible tab between the anchor and the clicked one, both included.
  const range = (order, from, to) => {
    const [a, b] = [order.indexOf(from), order.indexOf(to)].sort((x, y) => x - y);
    return a < 0 || b < 0 ? [to] : order.slice(a, b + 1);
  };
  // A folded stack still lists the active tab and every tab activated since it was folded. `kept` holds their ids; null
  // means the stack is open. Here, what is kept for the stack's tabs as they are now.
  const shownRows = (kept, tabs) => kept && tabs.filter((t) => t.active || kept.includes(t.id)).map((t) => t.id);
  // A click on the header: an open stack folds, a folded one first hides the tabs listed besides the active one, then opens.
  const clickHead = (kept, tabs) => {
    const least = shownRows([], tabs);
    return !kept || shownRows(kept, tabs).length > least.length ? least : null;
  };
  const foldState = (kept) => (!kept ? "open" : kept.length ? "ajar" : "closed");
  // Every row of the pinned tree, from top to bottom, with what folding does to it. keptOf(folder): the links a folded
  // folder still lists, null when it is open. A link shows when every folded folder around it keeps it, the header of a
  // folder inside a folded one never does.
  const foldTree = (nodes, keptOf, around = []) => nodes.flatMap((node) => {
    if (!node.children) return [{ id: node.id, hidden: around.some((kept) => !kept.includes(node.id)) }];
    const kept = keptOf(node);
    const rows = foldTree(node.children, keptOf, kept ? [...around, kept] : around);
    const shown = rows.filter((row) => !row.fold && !row.hidden);
    return [{ id: node.id, hidden: around.length > 0, fold: foldState(kept || around.length ? shown : null) }, ...rows];
  });
  const tiled = (tab) => {
    try { return !!JSON.parse(tab.vivExtData || "{}").tiling; } catch (_) { return false; }
  };
  // Tidy Tabs: loose web tabs grouped by site ("www." ignored), in tab order; a site with a single tab stays loose.
  const tidyPlan = (tabs, isBound) => {
    const bySite = new Map();
    for (const t of tabs.slice().sort((a, b) => a.index - b.index)) {
      if (t.pinned || groupOf(t) || tiled(t) || isBound(t)) continue;
      let url;
      try { url = new URL(t.url); } catch (_) { continue; }
      if (!/^https?:$/.test(url.protocol)) continue;
      const site = url.hostname.replace(/^www\./, "");
      bySite.set(site, [...(bySite.get(site) || []), t.id]);
    }
    return [...bySite.values()].filter((ids) => ids.length > 1);
  };
  // Tabs from top to bottom, as the sidebar lists them.
  const asShown = (tabs) => layout(tabs).flatMap((e) => e.tabs ?? [e.tab]);
  window.__vm.stacks = { groupOf, nameOf, colorOf, layout, asShown, range, shownRows, clickHead, foldState, foldTree, tidyPlan };
})();
