// The active tab pill: where the active tab's row went when it is scrolled out of view. Pure helper, tested.
(() => {
  // "up" or "down" when the whole row is outside the list, null when a part of it shows or it takes no place (folded).
  const side = (row, list) => {
    if (!row.height) return null;
    if (row.bottom <= list.top) return "up";
    return row.top >= list.bottom ? "down" : null;
  };
  window.__vm.activePill = { side };
})();
