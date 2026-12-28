// Which tab belongs to which pin or favorite. Like Arc, a tab stays on its pin when it navigates elsewhere.
// The link is kept in the tab's vivExtData JSON (Vivaldi saves it with the session), next to Vivaldi's own keys:
// vivarcPin = the bookmark id, vivarcHome = where the pin landed after its redirects (so a site that
// redirects off its root is not shown as "away" the moment it opens). A tab that came to the pin on another page of
// its site, from a link, has the pinned page for home: it is away, and can go back to it.
(() => {
  const PIN = "vivarcPin";
  const HOME = "vivarcHome";

  // A null value counts as no key (see patched).
  const read = (tab) => {
    try {
      return Object.fromEntries(Object.entries(JSON.parse(tab?.vivExtData || "{}") || {}).filter(([, v]) => v !== null));
    } catch (_) { return {}; }
  };
  const pinOf = (tab) => read(tab)[PIN];
  const homeOf = (tab) => read(tab)[HOME];

  // A patch value of undefined removes the key. Vivaldi merges what is written into the tab's vivExtData, so a key
  // that is only left out stays: it has to be written as null, which Vivaldi takes as "remove".
  const patched = (tab, patch) => JSON.stringify({ ...read(tab),
    ...Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v])) });
  const needsWrite = (tab, patch) => {
    const current = read(tab);
    return Object.keys(patch).some((k) => (current[k] === undefined ? undefined : current[k]) !== patch[k]);
  };

  const sameSite = (tabUrl, url) => {
    try {
      const a = new URL(tabUrl), b = new URL(url);
      if (a.origin !== b.origin) return false;
      return b.pathname.length > 1 ? a.pathname.startsWith(b.pathname) : a.pathname === "/";
    } catch (_) { return false; }
  };

  const pathLength = (url) => {
    try { return new URL(url).pathname.length; } catch (_) { return 0; }
  };

  const origin = (url) => {
    try { return new URL(url).origin; } catch (_) { return null; }
  };

  const norm = (url) => {
    try {
      const u = new URL(url);
      return u.origin + u.pathname.replace(/\/+$/, "") + u.search;
    } catch (_) { return url || ""; }
  };

  // Until the landing page is known (the pin is still loading or redirecting) the tab is not shown as away.
  const away = (tab, pinUrl) => {
    const home = homeOf(tab);
    if (home === undefined) return false;
    const here = norm(tab.url);
    return here !== norm(pinUrl) && here !== home;
  };

  // pins: [{ id, url }] of the space being shown, tabs: that space's tabs. allIds: every pin id of every space, so a
  // tab bound to a pin of another space is left alone instead of being cleared as an orphan.
  // Returns which tab each pin owns, and the vivExtData patches that make it so.
  const plan = (tabs, pins, allIds = []) => {
    const bound = new Map();
    const writes = [];
    if (!pins.length) return { bound, writes };
    const here = new Set(pins.map((p) => p.id));
    const known = new Set([...here, ...allIds]);
    const claimed = new Set();

    for (const tab of [...tabs].sort((a, b) => a.index - b.index)) {
      const id = pinOf(tab);
      if (id === undefined) continue;
      if (known.has(id) && !here.has(id)) continue;
      if (known.has(id) && !bound.has(id)) {
        bound.set(id, tab);
        claimed.add(tab.id);
        const pin = pins.find((p) => p.id === id);
        if (homeOf(tab) === undefined && tab.status === "complete" && sameSite(tab.url, pin.url)) {
          writes.push({ tabId: tab.id, patch: { [HOME]: norm(tab.url) } });
        }
      } else {
        writes.push({ tabId: tab.id, patch: { [PIN]: undefined, [HOME]: undefined } });
      }
    }

    for (const tab of [...tabs].sort((a, b) => (b.active - a.active) || (a.index - b.index))) {
      if (claimed.has(tab.id) || pinOf(tab) !== undefined) continue;
      let best = null;
      for (const pin of pins) {
        if (bound.has(pin.id) || !sameSite(tab.url, pin.url)) continue;
        if (!best || pathLength(pin.url) > pathLength(best.url)) best = pin;
      }
      if (!best) continue;
      bound.set(best.id, tab);
      // Still loading the pinned page, it may be redirected: its home is known once it has loaded.
      const landing = tab.status !== "complete" && norm(tab.url) === norm(best.url);
      writes.push({ tabId: tab.id, patch: { [PIN]: best.id, ...(landing ? {} : { [HOME]: norm(best.url) }) } });
    }
    return { bound, writes };
  };

  // Every folder under a Pinned tree, at any depth (the tree's own root is not one of them).
  const folderIds = (root) => (root?.children || []).flatMap((n) => (n.children ? [n.id, ...folderIds(n)] : []));

  const folders = (root) => (root?.children || []).flatMap((n) => (n.children ? [{ id: n.id, title: n.title }, ...folders(n)] : []));

  const folderPath = (root, id) => {
    for (const n of root?.children || []) {
      const rest = n.children ? (n.id === id ? [] : folderPath(n, id)) : null;
      if (rest && (n.id === id || rest.length)) return [n.id, ...rest];
    }
    return [];
  };

  const pinFor = (tab, leaves, bound) =>
    leaves.find((l) => bound.get(l.id)?.id === tab.id) ?? leaves.find((l) => l.url === tab.url) ?? null;

  // What the trailing button on a pinned row does: remove an unloaded pin, separate a navigated-away tab unless the
  // user prefers closing it instead, or close a loaded tab on its pinned page.
  const minusAction = (hasTab, isAway, closeAway = false) => {
    if (!hasTab) return "remove";
    if (isAway && !closeAway) return "separate";
    return "close";
  };

  // What a click on a favorite does. count: its place in a quick series (event.detail). beganHere: the series began on
  // this favorite. The first click goes to the tab without waiting for a second, which brings a navigated-away tab back
  // to its saved page.
  const favoriteClick = (count, beganHere, isAway) => {
    if (count < 2 || !beganHere) return "go";
    return count === 2 && isAway ? "reset" : null;
  };

  // The home to remember once a page opened for a pin has loaded, or null. again: the tab was sent back to its pinned
  // page, so its old home may be wrong. A sign-in page on another site, met on the way, is not home; one on
  // the same site is, until the tab goes back again.
  // left: a link was followed before the pinned page had loaded, so where it lands is not known.
  const landing = (tab, pin, again, left = false) => {
    if (pinOf(tab) !== pin.id) return null;
    if (left) return homeOf(tab) === undefined ? { [HOME]: norm(pin.url) } : null;
    return (again ? origin(tab.url) === origin(pin.url) : homeOf(tab) === undefined) ? { [HOME]: norm(tab.url) } : null;
  };

  // loads: the transitionQualifiers of each page load of the tab, from the pinned page's own on. A redirect goes on to
  // where the pinned page lands, any other load goes elsewhere.
  const leftPinned = (loads) => loads.slice(1).some((qualifiers) => !qualifiers.some((q) => q.endsWith("_redirect")));

  window.__vm.pins = { leftPinned, landing, pinFor, minusAction, favoriteClick, folderIds, folders, folderPath, PIN, HOME, pinOf, homeOf, patched, needsWrite, sameSite, norm, away, plan };
})();
