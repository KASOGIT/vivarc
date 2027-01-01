// Dragging in the sidebar with pointer events: the row under the pointer, the gap it lands in, and the drop. A press
// that wanders lifts the row: a ghost follows the pointer in the top layer (still a child of the panel, so it keeps its
// styles) and the row makes way for a gap of its size. Nothing is written before the drop.
(() => {
  const { lifts, inReach, rests, aim, scrollStep } = window.__vm.dragPlan;
  const EASE = "linear(0,.208,.505,.721,.852,.924,.962,.982,.991,.996,1)";
  const SLIDE = 94; // ms, the gap and the landing
  const SHAPE = 135; // ms, a row turning into a tile
  const CARD = { width: 209, height: 110, ms: 60 }; // the ghost over the page
  const STACK = 250; // ms of rest on a tab's row before it would stack with it
  const SPLIT = 900; // ms before it would split it instead
  const REST = 4; // px a resting pointer may wander until then
  const HALVES = ["left", "right", "top", "bottom"];
  const RESTED = new Set(["stack", ...HALVES]); // the zones a rest arms
  const onRow = (zone) => zone === "into" || RESTED.has(zone); // the drop goes to the row itself, not beside it
  const LANDED = 600; // ms after which the row is shown again even if the drop is still being written or no render came

  // panel, scroller: the sidebar and its scrolling list. lifted, ended: around a drag. page: over(x, y) is truthy over
  // the web page, "off" where it takes no drop; drop(payload) does the drop.
  window.__vm.dragEngine = ({ panel, scroller, lifted, ended, page }) => {
    const targets = new WeakMap();
    let press = null; // a button held on a row that has not moved enough yet
    let drag = null;
    let landing = null; // dropped, waiting for the render that shows the row in its new place
    let moved = false; // the press became a drag: the click that follows it is not one

    const reduced = () => !!document.querySelector("#browser")?.classList.contains("vm-reduce-motion");
    const play = (node, frames, duration) => node.animate(frames, { duration: reduced() ? 0 : duration, easing: EASE, fill: "both" });

    // ---- the gap ----
    const openGap = ([parent, before], grid, still) => {
      const gap = document.createElement("div");
      gap.className = grid ? "vm-gap vm-gap-tile" : "vm-gap";
      const moved = grid ? [...parent.querySelectorAll(".vm-fav")].map((tile) => [tile, tile.getBoundingClientRect()]) : [];
      parent.insertBefore(gap, before);
      if (!grid) {
        gap.style.height = drag.room;
        if (!still) play(gap, [{ height: "0px" }, { height: drag.room }], SLIDE);
      }
      for (const [tile, was] of moved) {
        const now = tile.getBoundingClientRect();
        if (was.left !== now.left || was.top !== now.top) play(tile, [{ translate: `${was.left - now.left}px ${was.top - now.top}px` }, { translate: "0px 0px" }], SLIDE).finished.then((a) => a?.cancel(), () => {});
      }
      drag.gap = gap;
    };
    const closeGap = () => {
      const gap = drag.gap;
      drag.gap = null;
      if (!gap) return;
      gap.classList.remove("vm-gap");
      if (gap.classList.contains("vm-gap-tile") || reduced()) { gap.remove(); return; }
      play(gap, [{ height: `${gap.offsetHeight}px` }, { height: "0px" }], SLIDE).finished.then(() => gap.remove(), () => gap.remove());
    };
    const placeOf = (node, zone) => targets.get(node).place?.(zone) ?? [node.parentNode, zone === "before" ? node : node.nextSibling];
    const isHome = ([parent, before]) => parent === drag.box.parentNode && (before === drag.box || before === drag.box.nextSibling || (before === drag.gap && before?.nextSibling === drag.box));

    // The place the row was lifted from. A row that was taken to another part of the sidebar (from the open tabs to the
    // pins, or the other way) goes back there: the rows have moved, and the one now there would take the drop.
    // The favorites are outside the scrolling list, and rows move up under them when they lose a line.
    const overHome = ({ x, y, node, box, home, scrolled }) => {
      if (targets.get(node)?.grid) return x >= home.left && x <= home.right && y >= home.top && y <= Math.min(home.bottom, box.parentNode.getBoundingClientRect().bottom);
      const up = scroller().scrollTop - scrolled;
      return y >= home.top - up && y <= home.bottom - up;
    };

    // ---- aiming ----
    // The row shown after a node, besides the one dragged.
    const rowAfter = (node) => {
      let next = node.nextSibling;
      while (next && (next === drag.box || !next.classList.contains("vm-target") && !next.querySelector(".vm-target"))) next = next.nextSibling;
      return next;
    };
    // The last row shown in its folder or stack.
    const isLast = (node, { outer, box }) => !!outer && !rowAfter(box ?? node);
    const unmark = () => { for (const n of panel()?.querySelectorAll(".vm-drop-into") ?? []) n.classList.remove("vm-drop-into", ...HALVES.map((side) => `vm-drop-${side}`)); };
    // The panel holds the pointer, so nothing under it is :hover: the stacks and folders the drop goes into keep their box
    // this way. The render that ends the drag takes it off, once they are :hover again (settle in 10-sidebar.js).
    const boxAround = (node) => {
      const groups = new Set();
      for (let group = node?.closest(".vm-tab-stack"); group; group = group.parentNode.closest(".vm-tab-stack")) groups.add(group);
      for (const n of panel()?.querySelectorAll(".vm-hovered") ?? []) if (!groups.has(n)) n.classList.remove("vm-hovered");
      for (const group of groups) group.classList.add("vm-hovered");
    };
    const aimAt = (node, zone) => {
      unmark();
      if (!node) { closeGap(); boxAround(null); drag.target = null; return; }
      if (onRow(zone)) {
        node.classList.add("vm-drop-into");
        if (HALVES.includes(zone)) node.classList.add(`vm-drop-${zone}`);
        drag.target = { node, zone };
        boxAround(node);
        return;
      }
      const place = placeOf(node, zone);
      drag.target = { node, zone, home: isHome(place) };
      boxAround(place[0]);
      if (drag.gap && place[0] === drag.gap.parentNode && (place[1] === drag.gap || place[1] === drag.gap.nextSibling)) return;
      closeGap();
      openGap(place, targets.get(node).grid);
      drag.gapTarget = drag.target;
      if (place[0].closest(".vm-zone") !== drag.box.closest(".vm-zone")) drag.away = true;
      else if (drag.target.home && !drag.backHome) drag.away = false;
    };
    // Back to the gap that is open.
    const keepGap = () => { if (drag.target !== drag.gapTarget) { unmark(); boxAround(drag.gap.parentNode); drag.target = drag.gapTarget; } };
    const stopResting = () => { clearTimeout(drag.rest?.timer); drag.rest = null; };
    // The pointer resting on a tab's row, which would stack with it, then split it. True when that settles the aim. Until
    // it is armed the gap stays beside the row, or opens on the side that leaves the row under the pointer.
    const resting = (rows) => {
      const { x, y } = drag;
      const row = rows.find(({ node, rect, options }) => options.rest && x >= rect.left && x <= rect.right && rests(y, rect, drag.rest?.node === node && !!drag.rest.armed));
      if (!row) { stopResting(); return false; }
      const { node, rect } = row;
      if (drag.rest?.node !== node || (!drag.rest.armed && Math.hypot(x - drag.rest.x, y - drag.rest.y) > REST)) {
        stopResting();
        const can = row.options.rest(drag.payload) ?? {};
        const rest = drag.rest = { node, x, y, can, armed: null };
        const arm = (what, after) => {
          rest.timer = setTimeout(() => {
            rest.armed = what;
            if (what === "stack" && can.split) arm("split", SPLIT - STACK);
            track();
          }, after);
        };
        if (can.stack) arm("stack", STACK);
        else if (can.split) arm("split", SPLIT);
      }
      const { can, armed } = drag.rest, { gap } = drag;
      if (!can.stack && !can.split) return false;
      if (armed === "stack") aimAt(node, "stack");
      else if (armed && can.split === "column") aimAt(node, y < (rect.top + rect.bottom) / 2 ? "top" : "bottom");
      else if (armed) aimAt(node, x < (rect.left + rect.right) / 2 ? "left" : "right");
      else if (gap?.parentNode === node.parentNode && [node, rowAfter(node)].includes(rowAfter(gap))) keepGap();
      else aimAt(node, gap && gap.getBoundingClientRect().top < rect.top ? "before" : "after");
      return true;
    };
    const retarget = () => {
      const { x, y } = drag;
      const box = panel().getBoundingClientRect();
      const atHome = overHome(drag);
      drag.over = page.over(x, y);
      if (drag.over || !inReach(x, y, box)) { stopResting(); aimAt(null); drag.backHome = false; return; }
      if (drag.backHome && !atHome) drag.backHome = drag.away = false;
      const rects = [...panel().querySelectorAll(".vm-target")]
        .filter((node) => !drag.box.contains(node) && !node.closest("[inert]") && (targets.get(node).accept?.(drag.payload) ?? true))
        .map((node) => ({ node, options: targets.get(node), rect: node.getBoundingClientRect() }));
      const gap = drag.gap?.getBoundingClientRect() ?? null;
      const inGap = !!gap && x >= gap.left && x <= gap.right && y >= gap.top && y <= gap.bottom;
      if (atHome && drag.away && !inGap) { drag.backHome = true; stopResting(); aimAt(drag.node, "before"); return; }
      const grid = rects.find(({ options, rect }) => options.tiles && y <= rect.bottom);
      if (grid) {
        stopResting();
        if (inGap) return;
        const tiles = rects.filter(({ options }) => options.grid && !options.tiles);
        const far = ({ rect }) => Math.hypot((rect.left + rect.right) / 2 - x, (rect.top + rect.bottom) / 2 - y);
        const nearest = tiles.reduce((best, tile) => (!best || far(tile) < far(best) ? tile : best), null);
        if (nearest) aimAt(nearest.node, x < (nearest.rect.left + nearest.rect.right) / 2 ? "before" : "after");
        else aimAt(grid.node, "after");
        return;
      }
      const rows = rects.filter(({ options }) => !options.grid);
      if (resting(rows)) return;
      const found = aim(y, rows.map(({ node, rect, options }) => ({ top: rect.top, bottom: rect.bottom, into: options.into, last: isLast(node, options) })), gap);
      if (found === "keep") { keepGap(); return; }
      if (found?.zone === "below") aimAt(rows[found.row].options.outer(), "below");
      else aimAt(found && rows[found.row].node, found?.zone);
    };
    const track = () => { retarget(); moveGhost(); };
    // Near the top or bottom edge the list scrolls under a pointer that holds still.
    const autoscroll = (last) => {
      if (!drag) return;
      const now = performance.now(), list = scroller();
      const box = panel().getBoundingClientRect();
      const step = drag.x >= box.left && drag.x <= box.right ? scrollStep(drag.y, list.getBoundingClientRect()) : 0;
      if (step) {
        const was = list.scrollTop;
        list.scrollTop += step * Math.min(3, (now - last) / (1000 / 60));
        if (list.scrollTop !== was) { stopResting(); track(); } // the rows move, so the pointer does not rest on one
      }
      drag.frame = requestAnimationFrame(() => autoscroll(now));
    };

    // ---- the ghost ----
    // A row; a tile over the favorites; a card over the page; only the icon where the drop is shown under it.
    const shapeGhost = () => {
      const { ghost, over, target, gap } = drag;
      const shape = over === "off" ? "card" : over || RESTED.has(target?.zone) ? "mini" : gap?.classList.contains("vm-gap-tile") ? "tile" : "row";
      if (shape === drag.shape) return;
      const from = { width: `${ghost.offsetWidth}px`, height: `${ghost.offsetHeight}px` };
      const mini = drag.height - 8;
      drag.size = { card: CARD, mini: { width: mini, height: mini }, tile: gap?.getBoundingClientRect(), row: drag }[shape];
      ghost.classList.remove(`vm-ghost-${drag.shape}`);
      if (shape !== "row") ghost.classList.add(`vm-ghost-${shape}`);
      play(ghost, [from, { width: `${drag.size.width}px`, height: `${drag.size.height}px` }], [shape, drag.shape].includes("card") ? CARD.ms : SHAPE);
      drag.shape = shape;
    };
    const moveGhost = () => {
      const { ghost, x, y, grab } = drag;
      shapeGhost();
      ghost.style.translate = `${x - grab.x * drag.size.width}px ${y - grab.y * drag.size.height}px`;
    };
    const flyTo = (rect) => {
      const { ghost } = drag;
      const from = ghost.style.translate;
      ghost.style.translate = `${rect.left}px ${rect.top}px`;
      return play(ghost, [{ translate: from }, { translate: ghost.style.translate }], SLIDE).finished.catch(() => {});
    };

    const lift = () => {
      const { node, payload, id, startX, startY } = press;
      press = null;
      if (!node.isConnected) return; // a render replaced the row under the button
      settle();
      moved = true;
      const box = targets.get(node)?.box ?? node;
      const grid = !!targets.get(node)?.grid;
      const rect = node.getBoundingClientRect();
      const ghost = node.cloneNode(true);
      ghost.classList.add("vm-ghost");
      ghost.classList.remove("vm-target");
      ghost.setAttribute("popover", "manual");
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      if (payload.count > 1) ghost.dataset.count = String(payload.count);
      drag = { node, payload, box, ghost, id, x: startX, y: startY, width: rect.width, height: rect.height, size: rect, room: grid ? "var(--vm-row-h)" : `${rect.height}px`, shape: "row", gap: null, target: null, rest: null,
        home: rect, scrolled: scroller().scrollTop, away: false, backHome: false,
        grab: { x: (startX - rect.left) / rect.width, y: (startY - rect.top) / rect.height } };
      panel().append(ghost);
      ghost.showPopover();
      panel().setPointerCapture(id);
      held = true;
      document.documentElement.classList.add("vm-dragging");
      openGap([box.parentNode, box], grid, true);
      box.classList.add("vm-lifted");
      boxAround(box.parentNode);
      drag.target = drag.gapTarget = { node, zone: "before", home: true };
      lifted(payload);
      autoscroll(performance.now());
    };

    // On the root, not #browser, whose classes Vivaldi rewrites. Pages ignore the pointer while it is there, so it stays
    // until the button is up, even when the drag is called off.
    let held = false;
    const idle = () => { if (!drag && !landing && !held) document.documentElement.classList.remove("vm-dragging"); };
    const letGo = () => { held = false; idle(); };
    const settle = () => {
      if (!landing) return;
      const { timer, box, ghost, gap } = landing;
      landing = null;
      clearTimeout(timer);
      gap?.remove();
      ghost.remove();
      box.classList.remove("vm-lifted");
      unmark();
      idle();
    };
    // `write` is false when the drag is called off: the ghost goes home and nothing is dropped. The panel keeps the
    // pointer until the button is up, or a release over the page would never be seen.
    const finish = async (write) => {
      const done = drag;
      cancelAnimationFrame(done.frame);
      stopResting();
      const { target, payload } = done;
      const onPage = write && done.over && done.over !== "off";
      const drop = write && !onPage && target && !target.home ? targets.get(target.node).onDrop : null;
      if (!drop && !onPage) {
        closeGap();
        openGap([done.box.parentNode, done.box], !!targets.get(done.node)?.grid, true);
        done.over = done.target = null;
        boxAround(write && target ? done.box.parentNode : null);
        shapeGhost();
      }
      const goal = drop && onRow(target.zone) ? target.node : done.gap;
      const flight = goal ? flyTo(goal.getBoundingClientRect()) : done.ghost.classList.add("vm-ghost-out");
      finishing = done;
      const written = (async () => {
        if (onPage) await page.drop(payload);
        else if (drop) await drop(target.zone, payload);
      })().catch((err) => console.warn("[vivarc] drop:", err));
      await Promise.race([Promise.all([written, flight]), new Promise((late) => setTimeout(late, LANDED))]);
      drag = null;
      finishing = null;
      landing = { box: done.box, ghost: done.ghost, gap: done.gap, timer: setTimeout(settle, LANDED) };
      if (!drop && !onPage) settle();
      ended();
    };
    let finishing = null;
    const cancel = () => { press = null; if (drag && !finishing) finish(false); };

    window.addEventListener("pointerdown", () => { moved = false; }, true);
    window.addEventListener("pointermove", (e) => {
      if (!(e.buttons & 1)) { cancel(); letGo(); return; } // released over the page before the lift: the UI never saw it
      if (press) {
        if (!lifts(e.clientX - press.startX, e.clientY - press.startY)) return;
        lift();
      }
      if (!drag || finishing) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      track();
    }, true);
    window.addEventListener("pointerup", () => {
      press = null;
      if (moved) setTimeout(() => { moved = false; });
      if (drag && !finishing) finish(true);
      letGo();
    }, true);
    window.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener("keydown", (e) => { if (drag && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); } }, true);
    for (const type of ["pointercancel", "lostpointercapture"]) window.addEventListener(type, cancel, true);
    window.addEventListener("blur", (e) => { if (e.target === window) cancel(); }); // not a text field's

    return {
      source: (node, payload) => node.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !e.isPrimary || drag) return;
        // The icon of a pin that left its page is a button too, and the row still lifts by it like any other.
        if (e.target.closest(".vm-act, .vm-sound, input") && !e.target.closest(".vm-home")) return;
        press = { node, payload, id: e.pointerId, startX: e.clientX, startY: e.clientY };
      }),
      // options: onDrop(zone, payload); accept(payload); into: a header that is dropped into; grid: a tile, tiles: the
      // grid around them; box: what moves with the row (a folder); place(zone): where the gap opens, [parent, before];
      // outer(): the header of the folder or stack the row is in, which gets the zone "below". rest(payload): what a
      // pointer resting on the row may do, {stack, split}: the drop then gets the zone "stack" or the side of the split,
      // "left" or "right", or "top" or "bottom" when split is "column".
      target: (node, options) => { node.classList.add("vm-target"); targets.set(node, options); },
      active: () => !!drag,
      rendered: settle,
      cancel,
    };
  };
})();
