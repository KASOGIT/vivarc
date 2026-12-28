// Sleeping tabs: which ones Vivaldi may unload, and their new ids. Pure helpers, tested.
(() => {
  const splitOf = (tab) => {
    try { return JSON.parse(tab?.vivExtData || "{}").tiling?.id; } catch (_) { return undefined; }
  };
  // The tabs of the list that can sleep: not on screen (the active tab and the ones in a split with it), silent and
  // awake. `all` is every tab of the window.
  const sleepable = (tabs, all) => {
    const active = all.find((t) => t.active);
    const split = splitOf(active);
    return tabs.filter((t) => t.id !== active?.id && !t.discarded && !t.audible && !(split && splitOf(t) === split));
  };
  // Vivaldi gives a tab a new id when it falls asleep (chrome.tabs.onReplaced): the same list of ids, up to date.
  const carry = (ids, added, removed) => ids.map((id) => (id === removed ? added : id));
  window.__vm.sleep = { sleepable, carry };
})();
