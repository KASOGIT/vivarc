// Dragging in the sidebar with pointer events: the row under the pointer, the gap it lands in, and the drop. A press
// that wanders lifts the row: a ghost follows the pointer in the top layer (still a child of the panel, so it keeps its
// styles) and the row makes way for a gap of its size. Nothing is written before the drop.
(() => {
  const { lifts, inReach, aim, scrollStep } = window.__vm.dragPlan;
  const EASE = "linear(0,.208,.505,.721,.852,.924,.962,.982,.991,.996,1)";
  const SLIDE = 94; // ms, the gap and the landing
  const SHAPE = 135; // ms, a row turning into a tile
  const LANDED = 600; // ms after which the row is shown again even if the drop is still being written or no render came

  // panel, scroller: the sidebar and its scrolling list. lifted, ended: around a drag. page: over(x, y) is truthy where
  // the web page takes the drop, drop(payload) does it.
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

    // ---- aiming ----
    // The last row shown in its folder or stack.
    const isLast = (node, { outer, box }) => {
      if (!outer) return false;
      let next = (box ?? node).nextSibling;
      while (next && (next === drag.box || !next.classList.contains("vm-target") && !next.querySelector(".vm-target"))) next = next.nextSibling;
      return !next;
    };
    const aimAt = (node, zone) => {
      for (const n of panel().querySelectorAll(".vm-drop-into")) n.classList.remove("vm-drop-into");
      if (!node) { closeGap(); drag.target = null; return; }
      if (zone === "into") { node.classList.add("vm-drop-into"); drag.target = { node, zone }; return; }
      const place = placeOf(node, zone);
      drag.target = { node, zone, home: isHome(place) };
      if (drag.gap && place[0] === drag.gap.parentNode && (place[1] === drag.gap || place[1] === drag.gap.nextSibling)) return;
      closeGap();
      openGap(place, targets.get(node).grid);
      drag.gapTarget = drag.target;
    };
    const retarget = () => {
      const { x, y } = drag;
      const box = panel().getBoundingClientRect();
      drag.onPage = !!page.over(x, y);
      if (drag.onPage || !inReach(x, y, box)) { aimAt(null); return; }
      const rects = [...panel().querySelectorAll(".vm-target")]
        .filter((node) => !drag.box.contains(node) && !node.closest("[inert]") && (targets.get(node).accept?.(drag.payload) ?? true))
        .map((node) => ({ node, options: targets.get(node), rect: node.getBoundingClientRect() }));
      const gap = drag.gap?.getBoundingClientRect() ?? null;
      const grid = rects.find(({ options, rect }) => options.tiles && y <= rect.bottom);
      if (grid) {
        if (gap && x >= gap.left && x <= gap.right && y >= gap.top && y <= gap.bottom) return;
        const tiles = rects.filter(({ options }) => options.grid && !options.tiles);
        const far = ({ rect }) => Math.hypot((rect.left + rect.right) / 2 - x, (rect.top + rect.bottom) / 2 - y);
        const nearest = tiles.reduce((best, tile) => (!best || far(tile) < far(best) ? tile : best), null);
        if (nearest) aimAt(nearest.node, x < (nearest.rect.left + nearest.rect.right) / 2 ? "before" : "after");
        else aimAt(grid.node, "after");
        return;
      }
      const rows = rects.filter(({ options }) => !options.grid);
      const found = aim(y, rows.map(({ node, rect, options }) => ({ top: rect.top, bottom: rect.bottom, into: options.into, last: isLast(node, options) })), gap);
      if (found === "keep") {
        if (drag.target?.zone === "into") { drag.target.node.classList.remove("vm-drop-into"); drag.target = drag.gapTarget; }
        return;
      }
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
        if (list.scrollTop !== was) track();
      }
      drag.frame = requestAnimationFrame(() => autoscroll(now));
    };

    // ---- the ghost ----
    const moveGhost = () => {
      const { ghost, x, y, grab } = drag;
      const tile = drag.gap?.classList.contains("vm-gap-tile") ? drag.gap.getBoundingClientRect() : null;
      if (!!tile !== drag.tile) {
        const from = { width: `${ghost.offsetWidth}px`, height: `${ghost.offsetHeight}px` };
        drag.tile = !!tile;
        ghost.classList.toggle("vm-ghost-tile", drag.tile);
        drag.size = tile ? { width: tile.width, height: tile.height } : { width: drag.width, height: drag.height };
        play(ghost, [from, { width: `${drag.size.width}px`, height: `${drag.size.height}px` }], SHAPE);
      }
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
      drag = { node, payload, box, ghost, id, x: startX, y: startY, width: rect.width, height: rect.height, size: rect, room: grid ? "var(--vm-row-h)" : `${rect.height}px`, tile: false, gap: null, target: null,
        grab: { x: (startX - rect.left) / rect.width, y: (startY - rect.top) / rect.height } };
      panel().append(ghost);
      ghost.showPopover();
      panel().setPointerCapture(id);
      document.querySelector("#browser")?.classList.add("vm-dragging");
      openGap([box.parentNode, box], grid, true);
      box.classList.add("vm-lifted");
      drag.target = drag.gapTarget = { node, zone: "before", home: true };
      lifted(payload);
      autoscroll(performance.now());
    };

    const settle = () => {
      if (!landing) return;
      const { timer, box, ghost, gap } = landing;
      landing = null;
      clearTimeout(timer);
      gap?.remove();
      ghost.remove();
      box.classList.remove("vm-lifted");
      for (const n of panel()?.querySelectorAll(".vm-drop-into") ?? []) n.classList.remove("vm-drop-into");
      document.querySelector("#browser")?.classList.remove("vm-dragging");
    };
    // `write` is false when the drag is called off: the ghost goes home and nothing is dropped. The panel keeps the
    // pointer until the button is up, or a release over the page would never be seen.
    const finish = async (write) => {
      const done = drag;
      cancelAnimationFrame(done.frame);
      const { target, payload } = done;
      const onPage = write && done.onPage;
      const drop = write && !onPage && target && !target.home ? targets.get(target.node).onDrop : null;
      if (!drop && !onPage) { closeGap(); openGap([done.box.parentNode, done.box], !!targets.get(done.node)?.grid, true); }
      const goal = target?.zone === "into" && drop ? target.node : done.gap;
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
      if (!(e.buttons & 1)) { cancel(); return; } // released over the page before the lift: the UI never saw it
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
    }, true);
    window.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);
    window.addEventListener("keydown", (e) => { if (drag && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); } }, true);
    for (const type of ["pointercancel", "lostpointercapture"]) window.addEventListener(type, cancel, true);
    window.addEventListener("blur", (e) => { if (e.target === window) cancel(); }); // not a text field's

    return {
      source: (node, payload) => node.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || !e.isPrimary || drag || e.target.closest(".vm-act, .vm-sound, input")) return;
        press = { node, payload, id: e.pointerId, startX: e.clientX, startY: e.clientY };
      }),
      // options: onDrop(zone, payload); accept(payload); into: a header that is dropped into; grid: a tile, tiles: the
      // grid around them; box: what moves with the row (a folder); place(zone): where the gap opens, [parent, before];
      // outer(): the header of the folder or stack the row is in, which gets the zone "below".
      target: (node, options) => { node.classList.add("vm-target"); targets.set(node, options); },
      active: () => !!drag,
      rendered: settle,
      cancel,
    };
  };
})();
