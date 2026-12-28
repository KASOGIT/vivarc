// Cmd+S slides the page over the sidebar, and back when it shows; the sidebar itself holds still.
// Vivaldi does it in one step: it moves the bar into an .auto-hide-wrapper, off screen, and gives the page its final
// width. Vivarc catches that step before it paints and plays the slide on top of the final layout:
// - The bar is clipped at the page's edge rather than covered by it, as the start page is translucent.
// - While showing, the page keeps its full width until the end: it resizes once, and leaves no empty strip.
// - On the right, the page is uncovered instead of moved, or its left side would start outside the window.
// Peeking at a hidden sidebar from the window's edge is left to Vivaldi, and so is a sidebar with a panel docked beside it.
(() => {
  // Critically damped spring, response 0.215 s. "covered" is how far the page is over the bar: 0 not at all, 1 fully.
  const OMEGA = (2 * Math.PI) / 215;
  const DURATION = 320;
  const progress = (ms) => (ms <= 0 ? 0 : ms >= DURATION ? 1 : 1 - (1 + OMEGA * ms) * Math.exp(-OMEGA * ms));
  const covered = ({ origin, target }, ms) => origin + (target - origin) * progress(ms);

  // shift: how far the page's edge travels. Keyframes are linear in "covered", so two of them and the easing do.
  const page = (c, { side, hidden, shift }) => (side === "right"
    ? { clipPath: `inset(0px ${(1 - c) * shift}px 0px 0px)` }
    : { transform: `translateX(${(hidden ? 1 - c : -c) * shift || 0}px)` });
  const plays = ({ on, reduced, was, hidden, shift }) => on && !reduced && typeof was === "boolean" && typeof hidden === "boolean" && was !== hidden && shift > 0;

  window.__vm.slide = { DURATION, progress, covered, page, plays };
  if (!window.__vm.onMark || !window.__vm.settings?.get || typeof MutationObserver === "undefined") return;

  const easing = `linear(${Array.from({ length: DURATION / 10 + 1 }, (_, i) => progress(i * 10).toFixed(4)).join(",")})`;
  const $ = (selector) => document.querySelector(selector);

  let was = null; // hidden or not, null while there is no bar
  let peeking = false; // the hidden sidebar is in view, from the window's edge
  let gap = 0; // between the window's edge and the page while the sidebar is hidden
  let run = null;

  const stop = () => {
    if (!run) return;
    clearTimeout(run.timer);
    run.animations.forEach((a) => a.cancel());
    run.web.style.marginRight = "";
    run = null;
  };

  const change = () => {
    const bar = $("#tabs-tabbar-container"), web = $("#webview-container"), browser = $("#browser");
    const wrapper = bar?.closest(".auto-hide-wrapper");
    const hidden = bar ? !!wrapper : null;
    const peeked = peeking;
    peeking = !!wrapper?.classList.contains("show");
    if (wrapper) observer.observe(wrapper, { attributes: true, attributeFilter: ["class"] });
    if (hidden === was) {
      if (peeking) stop();
      return;
    }
    const before = was;
    was = hidden;
    const origin = run ? covered(run, run.animations[0].currentTime || 0) : hidden ? 0 : 1; // midway: from what is on screen
    stop();
    if (!bar || !web) return;
    const side = ["left", "right"].find((s) => bar.classList.contains(s));
    if (!side) return;
    const frame = browser.getBoundingClientRect(), box = web.getBoundingClientRect(), width = bar.offsetWidth;
    if (hidden) gap = side === "right" ? frame.right - box.right : box.left - frame.left;
    const shift = width - gap;
    if (peeked || peeking || $(`#main #panels-container.${side}`)) return;
    if (!plays({ on: window.__vm.settings.get("sidebarSlide"), reduced: browser.classList.contains("vm-reduce-motion"), was: before, hidden, shift })) return;

    const target = hidden ? 1 : 0;
    const timing = { duration: DURATION, easing, fill: "both" };
    if (!hidden) web.style.marginRight = `${-shift}px`;
    // A hidden bar gets Vivaldi's own look (card background, shadow, corners, padding): held off until the slide is over.
    const held = wrapper ? { backgroundColor: "transparent", boxShadow: "none", borderRadius: "0px", translate: `${(side === "right" ? frame.right - width : frame.left) - bar.getBoundingClientRect().left}px` } : {};
    const clip = (c) => ({ ...held, clipPath: side === "right" ? `inset(0px 0px 0px ${c * width}px)` : `inset(0px ${c * width}px 0px 0px)` });
    run = {
      origin, target, web,
      animations: [
        web.animate([page(origin, { side, hidden, shift }), page(target, { side, hidden, shift })], timing),
        (wrapper || bar).animate([clip(origin), clip(target)], timing),
        ...(wrapper ? [bar.animate([{ padding: "0px", borderRadius: "0px" }, { padding: "0px", borderRadius: "0px" }], timing)] : []),
      ],
      timer: setTimeout(stop, DURATION),
    };
  };

  // One observer for good: onMark fires each time Vivaldi rewrites #browser's classes (focus, peeks), and observing twice is harmless.
  const observer = new MutationObserver(change);
  window.__vm.onMark((browser) => {
    const main = $("#main");
    if (!main) return;
    observer.observe(main, { childList: true, subtree: true });
    observer.observe(browser, { childList: true }); // where the hidden bar goes
    change();
  });
})();
