// Duplicate tabs: which ones Close Duplicate Tabs closes. Pure helper, tested.
(() => {
  const BLANK = /^(chrome|vivaldi):\/\/(newtab|vivaldi-webui\/startpage)/;
  // In a split view, or stamped as the tab of a pin (08-pins.js), which may belong to another space.
  const placed = (tab) => {
    try { const ext = JSON.parse(tab.vivExtData || "{}"); return !!ext.tiling || ext.vivarcPin !== undefined; } catch (_) { return false; }
  };
  // For each address open more than once, every tab but the active one, or else the one used last. `bound` holds the
  // ids of the tabs that belong to a pin or favorite here: those stay,
  // and so do tabs playing sound or in a split view.
  const extras = (tabs, bound) => {
    const kept = new Map();
    const urlOf = (t) => t.pendingUrl || t.url || "";
    const beats = (t, other) => !other || (!other.active && (t.active || (t.lastAccessed ?? 0) > (other.lastAccessed ?? 0)));
    for (const t of tabs) if (beats(t, kept.get(urlOf(t)))) kept.set(urlOf(t), t);
    return tabs.filter((t) => urlOf(t) && !BLANK.test(urlOf(t)) && kept.get(urlOf(t)) !== t
      && !t.audible && !t.pinned && !placed(t) && !bound.includes(t.id));
  };
  window.__vm.duplicates = { extras };
})();
