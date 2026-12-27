// Link routing, like Arc's Air Traffic Control: a link opened from another app goes to the space a rule names.
// A rule is { contains, space, name }: the text to find in the URL, the workspace id (0 is the default space) and
// the space's name when the rule was made, which finds the space again if its id is gone (Arc rules have no id).
(() => {
  const norm = (text) => String(text ?? "").trim().toLowerCase();

  const match = (rules, url) => {
    const target = norm(url);
    return (rules || []).find((r) => norm(r.contains) && target.includes(norm(r.contains))) || null;
  };

  const target = (rule, workspaces, defaultName) => {
    if (rule.space === 0 || (workspaces || []).some((w) => w.id === rule.space)) return rule.space;
    const name = norm(rule.name);
    if (!name) return null;
    const byName = (workspaces || []).find((w) => norm(w.name) === name);
    if (byName) return byName.id;
    return name === norm(defaultName) ? 0 : null;
  };

  const add = (rules, rule) => {
    const list = [...(rules || [])];
    const at = list.findIndex((r) => norm(r.contains) === norm(rule.contains));
    if (at < 0) list.push(rule); else list[at] = rule;
    return list;
  };

  const remove = (rules, contains) => (rules || []).filter((r) => norm(r.contains) !== norm(contains));

  const merge = (rules, arcRoutes) => {
    let list = [...(rules || [])];
    let added = 0;
    for (const r of arcRoutes || []) {
      if (!norm(r.contains) || list.some((x) => norm(x.contains) === norm(r.contains))) continue;
      list = add(list, { contains: r.contains, space: null, name: r.space });
      added++;
    }
    return { rules: list, added };
  };

  // A link from another app: Vivaldi opens it active, with no opener, while its window does not have focus yet (the
  // spike in docs/plans/arc-like-features.md). A tab opened from Vivaldi itself needs the window focused first. An
  // extension's tab (Claude in Chrome) looks the same when it opens active; only a background one can be told apart.
  const external = (tab, focused, windowId) => tab?.windowId === windowId && !!tab.active && !tab.openerTabId && !focused;

  const siteOf = (url) => {
    try {
      const u = new URL(url);
      return /^https?:$/.test(u.protocol) && u.hostname ? u.hostname.toLowerCase().replace(/^www\./, "") : null;
    } catch (_) { return null; }
  };

  window.__vm.routes = { match, target, add, remove, merge, external, siteOf };
  if (!window.__vm.store) return;

  const read = async () => (await window.__vm.store.get("routes", [])) || [];
  const where = (rule) => {
    const id = target(rule, window.__vm.workspaceList, window.__vm.spaceName?.(0));
    return id == null ? null : id;
  };
  const list = async () => (await read()).map((r) => {
    const id = where(r);
    return { ...r, spaceName: id == null ? `${r.name} (missing)` : window.__vm.spaceName(id) };
  });
  const addHere = async (tab) => {
    const space = window.__vm.activeSpace ?? 0;
    const rule = { contains: siteOf(tab.url), space, name: window.__vm.spaceName(space) };
    await window.__vm.store.update("routes", (rules) => add(rules, rule), []);
    return { contains: rule.contains, name: rule.name };
  };
  const removeRule = (rule) => window.__vm.store.update("routes", (rules) => remove(rules, rule.contains), []);
  // The space a new tab's URL goes to, or null when no rule names one that exists.
  const spaceFor = async (url) => {
    const rule = match(await read(), url);
    return rule ? where(rule) : null;
  };
  Object.assign(window.__vm.routes, { list, addHere, removeRule, spaceFor });
})();
