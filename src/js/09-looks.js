// The color and icon of a group, a stack or a pinned folder (10-sidebar.js). Pure helpers, tested.
(() => {
  const COLORS = [];
  const ICONS = {};
  const put = (looks) => looks;
  const fromField = () => null;
  window.__vm.looks = { COLORS, ICONS, put, fromField };
})();
