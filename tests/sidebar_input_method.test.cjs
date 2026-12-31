const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = (name) => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
const flush = () => new Promise((resolve) => setImmediate(resolve));

// What Chromium sends for a key the input method handles: keyCode 229, and isComposing from the second key on.
const COMPOSING = { isComposing: true, keyCode: 229 };
const FIRST_KEY = { isComposing: false, keyCode: 229 };

// A stand-in for what the sidebar touches but these tests do not care about, as in sidebar_drop.test.cjs.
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

// The sidebar with one pinned link, one space and two profiles. saved: the names it wrote, as [what, name].
async function sidebar() {
  const nodes = [], timers = new Map(), saved = [];
  let timerIds = 0;
  const element = () => {
    const own = {
      className: '', textContent: '', value: '', children: [], listeners: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      append(...added) { own.children.push(...added); },
      replaceChildren(...added) { own.children = added; },
      addEventListener(type, fn) { (own.listeners[type] ||= []).push(fn); },
      querySelector: () => null, querySelectorAll: () => [], matches: () => false, contains: () => false,
    };
    const node = loose(own);
    nodes.push(node);
    return node;
  };
  const fire = (node, type, event = {}) => {
    const sent = { target: node, stopped: false, preventDefault() {}, stopPropagation() { sent.stopped = true; }, clientX: 0, clientY: 0, ...event };
    (node.listeners[type] || []).forEach((fn) => fn(sent));
    return sent;
  };
  const strip = element(), container = element();
  strip.parentElement = container;
  container.children = [strip];
  container.querySelector = () => strip;
  const spaces = [{ id: 5, name: 'Work', emoji: '' }];
  const link = { id: '3', parentId: '2', index: 0, title: 'KFC', url: 'https://kfc.example/' };
  const chrome = loose({
    tabs: loose({ query: async () => [{ id: 1, index: 0, windowId: 1, active: true, url: 'https://1.example/', title: '1', vivExtData: '{"workspaceId":5}' }] }),
    windows: loose({ getCurrent: async () => ({ id: 1 }) }),
    bookmarks: loose({
      getTree: async () => [{ id: '0', title: '', children: [{ id: '1', title: 'Work', children: [{ id: '2', title: 'Pinned', children: [link] }] }] }],
      update: async (id, { title }) => { if (id === link.id) saved.push(['pin', title]); },
    }),
  });
  const vivaldi = loose({
    prefs: loose({ get: async () => ({ value: plain(spaces) }) }),
    runtimePrivate: loose({
      getUserProfiles: (done) => done([{ path: 'a', name: 'Ann', active: true }, { path: 'b', name: 'Bob' }]),
      getUserProfileImages: (done) => done([]),
      createProfile: (name) => { saved.push(['profile', name]); },
    }),
  });
  const window = loose({ addEventListener() {}, dispatchEvent() {}, innerHeight: 800, innerWidth: 1200 });
  window.__vm = loose({
    config: { spaceFolderTitle: 'Vivarc' }, ready: Promise.resolve(true),
    store: { get: async (_key, fallback) => fallback, set: async () => {} },
    settings: loose({ get: () => false }), peek: loose({ withoutPeekTabs: (list) => list }), tilingOf: () => null,
    pins: loose({ plan: () => ({ bound: new Map(), writes: [] }) }),
    dragEngine: () => loose({ active: () => false }),
  });
  const context = vm.createContext({
    window, chrome, vivaldi, URL, console: { log() {}, warn: (...args) => { throw new Error(args.join(' ')); } },
    document: loose({ createElement: element, querySelector: (s) => (s.startsWith('#tabs-container') ? container : null), readyState: 'complete', body: element() }),
    setTimeout: (fn) => { timers.set(++timerIds, fn); return timerIds; }, clearTimeout: (id) => timers.delete(id), setInterval() {}, requestAnimationFrame() {},
    MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} }, BroadcastChannel: class { postMessage() {} }, CustomEvent: class {},
  });
  for (const name of ['06-spaces.js', '07-workspaces.js', '09-drag.js', '09-keyed.js', '09-stacks.js']) vm.runInContext(src(name), context);
  window.__vm.spaces.syncBottomBar = async () => {};
  window.__vm.workspaces.findManager = () => ({ setName: (id, name) => { saved.push(['space', name]); spaces.find((s) => s.id === id).name = name; } });
  vm.runInContext(src('10-sidebar.js'), context);

  const last = (name) => nodes.findLast((n) => n.className.split(' ').includes(name));
  const waitFor = async (name) => {
    for (let i = 0; i < 50 && !last(name); i += 1) {
      const due = [...timers.values()];
      timers.clear();
      due.forEach((fn) => fn());
      await flush();
    }
    assert.ok(last(name), `${name} is in the sidebar`);
    return last(name);
  };
  const choose = async (name, label) => {
    fire(await waitFor(name), 'contextmenu');
    fire(nodes.findLast((n) => n.className === 'vm-menu-item' && n.textContent === label), 'click');
  };
  const open = {
    pin: async () => { await choose('vm-link', 'Rename…'); return waitFor('vm-rename'); },
    space: async () => { await choose('vm-space-pill', 'Rename Space'); return waitFor('vm-space-field'); },
    profile: async () => { fire(await waitFor('vm-space-plus'), 'click'); return waitFor('vm-space-input'); },
  };
  return {
    saved, open,
    press: async (field, key, composition = { isComposing: false, keyCode: 13 }) => {
      const sent = fire(field, 'keydown', { key, ...composition });
      for (let i = 0; i < 5; i += 1) await flush();
      return sent;
    },
  };
}

for (const [what, title] of [['pin', 'the name of a pin'], ['space', 'the name of a space'], ['profile', 'the name of a new profile']]) {
  test(`${title}: Enter confirms the composed characters, and only the next Enter saves`, async () => {
    for (const composition of [COMPOSING, FIRST_KEY]) {
      const ui = await sidebar();
      const field = await ui.open[what]();
      field.value = '肯德基';
      const confirm = await ui.press(field, 'Enter', composition);
      assert.deepEqual(ui.saved, []);
      assert.equal(confirm.stopped, true, 'the key stays in the field');
      field.value = '肯德基 炸雞';
      await ui.press(field, 'Enter');
      assert.deepEqual(ui.saved, [[what, '肯德基 炸雞']]);
    }
  });

  test(`${title}: Escape while composing leaves the field open, and the next Escape cancels`, async () => {
    const ui = await sidebar();
    const field = await ui.open[what]();
    field.value = '肯德基';
    await ui.press(field, 'Escape', COMPOSING);
    await ui.press(field, 'Enter');
    assert.deepEqual(ui.saved, [[what, '肯德基']], 'the field was still open');

    const other = await sidebar();
    const cancelled = await other.open[what]();
    cancelled.value = '肯德基';
    await other.press(cancelled, 'Escape', { isComposing: false, keyCode: 27 });
    await other.press(cancelled, 'Enter');
    assert.deepEqual(other.saved, []);
  });
}
