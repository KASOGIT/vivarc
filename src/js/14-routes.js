// Link routing, like Arc's Air Traffic Control: a link opened from another app goes to the space a rule names.
(() => {
  const match = () => null;
  const target = () => null;
  const add = (rules) => rules;
  const remove = (rules) => rules;
  const merge = (rules) => ({ rules, added: 0 });
  const external = () => false;
  const siteOf = () => null;
  window.__vm.routes = { match, target, add, remove, merge, external, siteOf };
  Object.assign(window.__vm.routes, { list: async () => [], addHere: async () => null, removeRule: async () => {} });
})();
