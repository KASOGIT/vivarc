// One-step Arc import: `./vivarc.py import-arc` bundles the Arc spaces as window.__vmArcImport, and the command bar's
// Import from Arc turns each into an "Arc - <space>" folder in the profile it runs in.
(() => {
  const PREFIX = "Arc - ";

  // A space already imported has a folder of that name outside the trash (renamed or emptied ones count, so deleting
  // the folder is how to import it again). New folders go after the last space folder, so the default space stays.
  const plan = (tree, seed) => {
    const taken = new Set();
    let parentId = tree[0]?.children?.[0]?.id ?? null;
    const walk = (node) => {
      if (node.trash === true || !node.children) return;
      if (node.title?.startsWith(PREFIX)) taken.add(node.title.slice(PREFIX.length));
      for (const child of node.children) {
        if (child.children?.some((c) => c.children && c.title === "Pinned") && child.trash !== true) parentId = node.id;
        walk(child);
      }
    };
    tree.forEach(walk);
    return { parentId, spaces: (seed?.spaces || []).filter((s) => !taken.has(s.title)) };
  };

  window.__vm.arcImport = { plan };
  if (!window.__vm.store) return;

  const add = async (parentId, nodes) => {
    for (const n of nodes) {
      if (!n.children) await chrome.bookmarks.create({ parentId, title: n.title, url: n.url });
      else await add((await chrome.bookmarks.create({ parentId, title: n.title })).id, n.children);
    }
  };
  // Pinned is made last: a folder with a Pinned child is a space, so a half-made one is never read as one.
  window.__vm.arcImport.run = async () => {
    const { parentId, spaces } = plan(await chrome.bookmarks.getTree(), window.__vmArcImport);
    for (const s of spaces) {
      const folder = await chrome.bookmarks.create({ parentId, title: PREFIX + s.title });
      for (const [title, nodes] of [["Favorites", s.favorites], ["Unpinned (today)", s.unpinned], ["Pinned", s.pinned]]) {
        await add((await chrome.bookmarks.create({ parentId: folder.id, title })).id, nodes);
      }
    }
    return { spaces: spaces.length };
  };
})();
