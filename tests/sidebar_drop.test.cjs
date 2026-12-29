const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = (name) => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
const flush = () => new Promise((resolve) => setImmediate(resolve));

// A stand-in for what the sidebar touches but these tests do not care about, as in community_links.test.cjs.
function loose(overrides = {}) {
  const cache = new Map();
  return new Proxy(function () {}, {
    get(_, key) {
      if (key in overrides) return overrides[key];
      if (key === 'then') return undefined;
      if (key === Symbol.iterator) return function* () {};
      if (key === Symbol.toPrimitive) return () => 0;
      if (!cache.has(key)) cache.set(key, loose());
      return cache.get(key);
    },
    set(_, key, value) { overrides[key] = value; return true; },
    has: (_, key) => key in overrides,
    apply: () => loose(),
  });
}

function element() {
  const own = {
    className: '', children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    append(...nodes) { own.children.push(...nodes); },
    replaceChildren(...nodes) { own.children = nodes; },
    insertBefore(node, before) { own.children.splice(before ? own.children.indexOf(before) : own.children.length, 0, node); return node; },
    get firstChild() { return own.children[0] ?? null; },
    querySelector: () => null, querySelectorAll: () => [], matches: () => false, contains: () => false,
  };
  return loose(own);
}

// Renders the sidebar with these open tabs ({id, group}, the lowest index first) and returns what its rows accept and do
// with a drop, by class name, and the order the sidebar then lists the tabs in.
async function sidebar(open) {
  let tabs = open.map(({ id, group }, index) => ({ id, index, windowId: 1, url: `https://${id}.example/`, title: `${id}`, vivExtData: JSON.stringify({ group }) }));
  const targets = new Map(), timers = [], strip = element(), container = element();
  strip.parentElement = container;
  container.children = [strip];
  container.querySelector = () => strip;
  const chrome = loose({
    tabs: loose({
      query: async () => plain(tabs), get: async (id) => plain(tabs.find((t) => t.id === id)),
      move: async (id, { index }) => {
        const tab = tabs.find((t) => t.id === id);
        tabs = tabs.filter((t) => t !== tab).toSpliced(index, 0, tab).map((t, i) => ({ ...t, index: i }));
      },
    }),
    windows: loose({ getCurrent: async () => ({ id: 1 }) }),
    bookmarks: loose({ getTree: async () => [{ id: '0', title: '', children: [{ id: '1', title: 'Vivarc', children: [{ id: '2', title: 'Pinned', children: [] }] }] }] }),
  });
  const vivaldi = loose({
    prefs: loose({ get: async () => ({ value: [] }) }),
    tabsPrivate: loose({ move: async ({ tabIds }) => { tabs = tabs.map((t) => (tabIds.includes(t.id) ? { ...t, vivExtData: '{}' } : t)); } }), // takes them out of their stack
  });
  const window = loose({ addEventListener() {}, dispatchEvent() {}, innerHeight: 800 });
  window.__vm = loose({
    config: { spaceFolderTitle: 'Vivarc' }, ready: Promise.resolve(true),
    store: { get: async (_key, fallback) => fallback, set: async () => {} },
    settings: loose({ get: () => false }), peek: loose({ withoutPeekTabs: (list) => list }), tilingOf: () => null,
    pins: loose({ plan: () => ({ bound: new Map(), writes: [] }) }),
    dragEngine: () => loose({ active: () => false, target: (node, options) => targets.set(node, options) }),
  });
  const context = vm.createContext({
    window, chrome, vivaldi, URL, console: { log() {}, warn: (...args) => { throw new Error(args.join(' ')); } },
    document: loose({ createElement: element, querySelector: (s) => (s.startsWith('#tabs-container') ? container : null), readyState: 'complete', body: element() }),
    setTimeout: (fn) => timers.push(fn), clearTimeout: (id) => { delete timers[id - 1]; }, setInterval() {}, requestAnimationFrame() {},
    MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} }, BroadcastChannel: class { postMessage() {} }, CustomEvent: class {},
  });
  for (const name of ['07-workspaces.js', '09-drag.js', '09-keyed.js', '09-stacks.js']) vm.runInContext(src(name), context);
  vm.runInContext(src('10-sidebar.js'), context);
  const row = (name) => [...targets].find(([node]) => node.className.split(' ').includes(name))?.[1];
  for (let i = 0; i < 50 && !row('vm-tab'); i += 1) { timers.splice(0).forEach((fn) => fn?.()); await flush(); }
  assert.ok(row('vm-tab'), 'the open tabs were rendered');
  const dragged = (...ids) => ({ type: 'tab', count: ids.length, tabs: ids.map((id) => tabs.find((t) => t.id === id)) });
  return { row, dragged, order: () => tabs.toSorted((a, b) => b.index - a.index).map((t) => t.id) };
}

// Below the pins nothing else takes the drop of the only open tab: it would go to the last pin wherever it is let go.
test('the line above the open tabs and New Tab take a dragged tab, at the top of the list', async () => {
  const { row, dragged } = await sidebar([{ id: 1 }]);
  for (const name of ['vm-divider', 'vm-newtab']) {
    assert.equal(row(name).accept(dragged(1)), true, name);
    const [list, before] = row(name).place('after');
    assert.equal(before, list.firstChild, name);
    assert.ok(before.className.includes('vm-tab'), `${name}: the only tab is there already`);
  }
});

test('a tab dropped on the line or on New Tab becomes the first one', async () => {
  for (const name of ['vm-divider', 'vm-newtab']) {
    const { row, dragged, order } = await sidebar([{ id: 1 }, { id: 2 }, { id: 3 }]);
    await row(name).onDrop('after', dragged(1));
    assert.deepEqual(order(), [1, 3, 2], name);
  }
});

test('any tab of the first stack dropped there leaves it and becomes the first one', async () => {
  for (const [id, expected] of [[2, [2, 4, 3, 1]], [3, [3, 4, 2, 1]], [4, [4, 3, 2, 1]]]) {
    const { row, dragged, order } = await sidebar([{ id: 1 }, { id: 2, group: 'g' }, { id: 3, group: 'g' }, { id: 4, group: 'g' }]);
    await row('vm-newtab').onDrop('after', dragged(id));
    assert.deepEqual(order(), expected, `tab ${id}`);
  }
});
