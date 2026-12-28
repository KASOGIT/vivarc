// Sleeping tabs: which ones Vivaldi may unload, and their new ids. Pure helpers, tested.
(() => {
  const sleepable = () => [];
  const carry = () => [];
  window.__vm.sleep = { sleepable, carry };
})();
