// The page slides over the sidebar when Cmd+S hides it, and back when it shows.
(() => {
  window.__vm.slide = { DURATION: 0, progress: () => -1, covered: () => -1, page: () => null, plays: () => null };
})();
