// Dragging in the sidebar: where a pointer lands. Pure helpers, tested; 10-sidebar.js does the rest.
(() => {
  const LIFT = 10; // px a press may wander before it is a drag
  const REACH = 40; // px outside the sidebar where a drag still aims at it
  const EDGE = 28; // px at the top and bottom of the list that scroll it
  const lifts = (dx, dy) => Math.hypot(dx, dy) > LIFT;
  const inReach = (x, y, box) => x >= box.left - REACH && x <= box.right + REACH && y >= box.top - REACH && y <= box.bottom + REACH;
  // The slot a pointer aims at: before the first row whose centre is below it, or after the last one.
  const slot = (y, rows) => {
    const i = rows.findIndex((r) => (r.top + r.bottom) / 2 > y);
    return i < 0 ? rows.length : i;
  };
  // On a folder's or stack's header, the middle third drops into it.
  const zone = (y, row) => {
    const t = (y - row.top) / (row.bottom - row.top);
    return t < 1 / 3 ? "before" : t > 2 / 3 ? "after" : "into";
  };
  // Resting on a tab's row counts in its middle half, and once armed (it would stack or split) nearly to its edges.
  const rests = (y, row, armed) => {
    const t = (y - row.top) / (row.bottom - row.top), edge = armed ? 0.1 : 0.25;
    return t > edge && t < 1 - edge;
  };
  // What the pointer aims at: into a header, after the row it is on, or before the next one. "keep" while it is in the
  // gap that is open, which would otherwise move from under it; null when there is no row. On the last row of a folder
  // or stack, the lower quarter and all that follows is "below": out of the folder.
  const aim = (y, rows, gap) => {
    if (gap && y >= gap.top && y <= gap.bottom) return "keep";
    const header = rows.findIndex((r) => r.into && y >= r.top && y <= r.bottom && zone(y, r) === "into");
    if (header >= 0) return { row: header, zone: "into" };
    const at = slot(y, rows), above = rows[at - 1];
    if (above && (y <= above.bottom || at === rows.length)) {
      return { row: at - 1, zone: above.last && y > above.bottom - (above.bottom - above.top) / 4 ? "below" : "after" };
    }
    return rows.length ? { row: at, zone: "before" } : null;
  };
  // How far the list scrolls in a 60 Hz frame: up to 7 px, faster the deeper the pointer is in the edge.
  const scrollStep = (y, box) => {
    const up = box.top + EDGE - y, down = y - (box.bottom - EDGE);
    const depth = Math.max(up, down);
    if (depth <= 0) return 0;
    const step = Math.min(7, Math.ceil(depth / 4));
    return up > down ? -step : step;
  };
  // The tab a stack is placed by: its first member that is not itself dragged (all are when the whole stack is picked).
  const staying = (members, dragged) => members.find((id) => !dragged.includes(id)) ?? members[0];
  // The index chrome.tabs.move needs to put the tab at index `moved` in a slot, or null when it is there already. Each
  // row lists the indexes of its tabs: one, or a stack's. A tab of the list may be shown in either order; one from
  // elsewhere joins the main list, which shows the highest index first.
  const tabIndex = (at, rows, moved) => {
    const from = rows.findIndex((r) => r.includes(moved));
    const above = rows[at - 1], below = rows[at];
    if (from >= 0) {
      if (at === from || at === from + 1) return null;
      const down = at > from, highFirst = rows[0][0] > rows.at(-1)[0];
      return down === highFirst ? Math.min(...(down ? above : below)) : Math.max(...(down ? above : below));
    }
    if (below) return Math.max(...below) + (moved < Math.max(...below) ? 0 : 1);
    return above ? Math.min(...above) - (moved < Math.min(...above) ? 1 : 0) : null;
  };
  // The moves, one chrome.tabs.move each, that put the tabs of a block together, in order, right after or before the
  // anchor. order: every tab of the window.
  const moveBlock = (order, block, anchor, after) => {
    const steps = [];
    let now = order, last = null;
    for (const id of block) {
      const rest = now.filter((other) => other !== id);
      const index = last === null ? rest.indexOf(anchor) + (after ? 1 : 0) : rest.indexOf(last) + 1;
      if (now.indexOf(id) !== index) steps.push({ id, index });
      now = rest.toSpliced(index, 0, id);
      last = id;
    }
    return steps;
  };
  window.__vm.dragPlan = { lifts, inReach, slot, zone, rests, aim, staying, scrollStep, tabIndex, moveBlock };
})();
