const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = (name) => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));
const flush = () => new Promise((resolve) => setImmediate(resolve));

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

const PINNED = { id: '3', parentId: '2', index: 0, title: 'Docs', url: 'https://docs.example/' };

// The sidebar over a small browser. open: its tabs, {id, accessed, active, asleep, pin, url}; pin: the tab is the one of
// the pinned link. Closing the active tab gives the focus to its neighbour, as Chromium does, and a tab that gets the
// focus wakes up. group: the id of the stack the tab is in.
async function sidebar(open, { spaces = [], asks, platform, refuses = false, refusesName } = {}) {
  const named = !!refusesName, targets = new Map();
  const nodes = [], timers = [], events = [], toasts = [], stacked = [], woken = [];
  const element = () => {
    const own = {
      className: '', textContent: '', title: '', hidden: false, children: [], listeners: {}, dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      append(...added) { own.children.push(...added); },
      replaceChildren(...added) { own.children = added; for (const child of added) child.parentNode = node; },
      insertBefore(node, before) { own.children.splice(before ? own.children.indexOf(before) : own.children.length, 0, node); return node; },
      get firstChild() { return own.children[0] ?? null; },
      addEventListener(type, fn) { (own.listeners[type] ||= []).push(fn); },
      querySelector: () => null, querySelectorAll: () => [], matches: () => false, contains: () => false,
    };
    const node = loose(own);
    nodes.push(node);
    return node;
  };
  let tabs = [];
  let leave = null;
  const answers = new Set();
  const updated = new Set(), created = new Set();
  let made = 0;
  const ext = (id, change) => { const t = tabs.find((x) => x.id === id); t.vivExtData = JSON.stringify({ ...JSON.parse(t.vivExtData), ...change }); };
  const insert = (id, url, where) => {
    tabs.splice(where, 0, { id, windowId: 1, url, title: String(id), vivExtData: '{}' });
    tabs.forEach((t, index) => { t.index = index; });
  };
  const focus = (id) => {
    for (const t of tabs) t.active = t.id === id;
    const tab = tabs.find((t) => t.id === id);
    if (tab?.discarded) { tab.discarded = false; woken.push(id); }
  };
  const chrome = loose({
    tabs: loose({
      onCreated: { addListener: (fn) => created.add(fn) },
      move: async (ids, { index }) => {
        const moved = [].concat(ids).map((id) => tabs.find((t) => t.id === id));
        const others = tabs.filter((t) => !moved.includes(t)), at = index < 0 ? others.length : index;
        tabs = [...others.slice(0, at), ...moved, ...others.slice(at)];
        tabs.forEach((t, at) => { t.index = at; });
      },
      onUpdated: { addListener: (fn) => updated.add(fn), removeListener: (fn) => updated.delete(fn) },
      query: async () => plain(tabs), get: async (id) => plain(tabs.find((t) => t.id === id)),
      update: async (id, change) => { if (change.vivExtData) ext(id, JSON.parse(change.vivExtData)); if (change.url) tabs.find((t) => t.id === id).url = change.url; if (change.active) focus(id); },
      create: async ({ url = 'chrome://newtab/', active = true, index } = {}) => {
        await Promise.resolve(); // no event comes before create has returned
        const id = 'new', { workspaceId, group, fixedGroupTitle } = JSON.parse(tabs.find((t) => t.active).vivExtData);
        insert(id, url, index ?? (group ? tabs.findIndex((t) => t.active) + 1 : tabs.length));
        if (active) focus(id);
        for (const fn of [...created]) fn({ ...plain(tabs.find((t) => t.id === id)), url: '', pendingUrl: url });
        await Promise.resolve();
        ext(id, { workspaceId, group, fixedGroupTitle });
        for (const fn of [...updated]) fn(id, {}, plain(tabs.find((t) => t.id === id)));
        return { id };
      },
      remove: async (ids) => {
        // The page asks "Leave site?": Chromium shows it again, and the remove settles only if you leave.
        if ([].concat(ids).includes(asks)) {
          tabs = tabs.filter((t) => t.id === asks || ![].concat(ids).includes(t.id));
          focus(asks);
          await new Promise((left) => { leave = left; });
        }
        const gone = [].concat(ids), at = tabs.findIndex((t) => t.active), wasActive = gone.includes(tabs[at]?.id);
        const next = tabs.slice(at + 1).find((t) => !gone.includes(t.id)) ?? tabs.slice(0, at).findLast((t) => !gone.includes(t.id));
        tabs = tabs.filter((t) => !gone.includes(t.id));
        if (wasActive && next) focus(next.id);
      },
    }),
    windows: loose({ getCurrent: async () => ({ id: 1 }) }),
    bookmarks: loose({ getTree: async () => [{ id: '0', title: '', children: [{ id: '1', title: 'Vivarc', children: [{ id: '2', title: 'Pinned', children: [PINNED] }] }] }] }),
  });
  // Vivaldi's own close, the one Cmd+W, its menu, a gesture or a remapped key run: it activates the most recent other tab,
  // asleep or not, then removes the pages. It leaves its own pinned tabs alone. Its page list is Immutable's.
  const vivaldiClosed = [];
  const actions = {
    setActiveWorkspace() {},
    closePage: async (pages) => {
      const ids = (pages.first ? [...pages] : [pages]).filter((p) => !p.pinned).map((p) => p.id);
      vivaldiClosed.push(ids);
      if (tabs.some((t) => t.active && ids.includes(t.id))) {
        const next = tabs.filter((t) => !ids.includes(t.id)).sort((a, b) => b.lastAccessed - a.lastAccessed)[0];
        if (next) focus(next.id);
      }
      tabs = tabs.filter((t) => !ids.includes(t.id));
    },
  };
  const load = Object.assign(() => ({ ZP: actions }), { m: { 7: function () { return 'x={setActiveWorkspace:Pe}'; } } });
  chrome.extension = { getBackgroundPage: () => ({ webpackChunkgapp_browser_react: { push: ([, , run]) => run(load) } }) };
  const pageList = (pages) => ({ size: pages.length, first: () => pages[0], [Symbol.iterator]: () => pages[Symbol.iterator]() });
  const page = (id) => { const { active, pinned, windowId } = tabs.find((t) => t.id === id); return { id, active, pinned, windowId }; };
  const vivaldi = loose({ prefs: loose({ get: async () => ({ value: plain(spaces) }) }),
    tabsPrivate: loose({ setGroupProperties: async ({ groupExtId, groupTitle }) => {
      if (groupTitle === refusesName) { refusesName = undefined; throw new Error('refused'); }
      for (const t of tabs) if (JSON.parse(t.vivExtData).group === groupExtId) ext(t.id, { fixedGroupTitle: groupTitle });
    }, move: async ({ tabIds, target, tweaks }) => {
      if (refuses) return { success: false, message: 'refused' };
      if (tweaks.includes('ungroup')) { tabIds.forEach((id) => ext(id, { group: undefined, fixedGroupTitle: undefined })); return { success: true }; }
      if (!tweaks.includes('create-new-group')) {
        const { group, fixedGroupTitle } = JSON.parse(tabs.find((t) => t.id === target).vivExtData);
        tabIds.forEach((id) => ext(id, { group, fixedGroupTitle }));
        return { success: true };
      }
      stacked.push(plain(tabIds));
      const group = `made${made += 1}`;
      await flush();
      tabIds.forEach((id) => ext(id, { group, fixedGroupTitle: undefined }));
      return { success: true, group };
    }, onBeforeUnloadDialogClosed: { addListener: (fn) => answers.add(fn), removeListener: (fn) => answers.delete(fn) } }) });
  const strip = element(), container = element();
  strip.parentElement = container;
  container.children = [strip];
  container.querySelector = () => strip;
  const leaving = [];
  const on = {};
  const window = loose({ addEventListener: (type, fn) => { on[type] = fn; if (type === 'pagehide') leaving.push(fn); }, dispatchEvent: (event) => { events.push(event.type); if (event.type === 'vm-toast') toasts.push(event.detail); }, innerHeight: 800, vivaldiWindowId: 1 });
  window.__vm = loose({
    config: { spaceFolderTitle: 'Vivarc' }, ready: Promise.resolve(true),
    store: { get: async (_key, fallback) => fallback, set: async () => {} },
    settings: loose({ get: (key) => key === 'closeAwayPin' }), peek: loose({ withoutPeekTabs: (list) => list, creatingTab: () => false, isPeekTab: () => false }), routes: loose({ external: () => false }), tilingOf: () => null,
    dragEngine: () => loose({ active: () => false, target: (node, target) => targets.set(node, target) }), switchingSpace: false,
    ...(platform ? { platform } : {}),
  });
  const context = vm.createContext({
    window, chrome, vivaldi, URL, crypto, console: { log() {}, warn: (...args) => { if (!refuses && !named) throw new Error(args.join(' ')); } },
    document: loose({ createElement: element, querySelector: (s) => (s.startsWith('#tabs-container') ? container : null), readyState: 'complete', body: element() }),
    setTimeout: (fn) => timers.push(fn), clearTimeout: (id) => { delete timers[id - 1]; }, setInterval() {}, requestAnimationFrame() {},
    MutationObserver: class { observe() {} }, ResizeObserver: class { observe() {} }, BroadcastChannel: class { postMessage() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
  });
  for (const name of ['07-workspaces.js', '08-pins.js', '09-drag.js', '09-keyed.js', '09-stacks.js', '09-tidy.js', '09-duplicates.js']) vm.runInContext(src(name), context);
  const { PIN, HOME } = window.__vm.pins;
  tabs = open.map(({ id, accessed = 0, active = false, asleep = false, pin = false, space, group, pinned = false, windowId = 1, url = `https://${id}.example/` }, index) => ({
    id, index, windowId, pinned, url, title: String(id), status: 'complete', active, discarded: asleep, lastAccessed: accessed,
    vivExtData: JSON.stringify({ ...(space ? { workspaceId: space } : {}), ...(group ? { group } : {}), ...(pin ? { [PIN]: PINNED.id, [HOME]: PINNED.url } : {}) }),
  }));
  for (const name of ['10-sidebar.js', '20-command-bar.js']) vm.runInContext(src(name), context);
  const has = (node, name) => node.className.split(' ').includes(name);
  const shown = () => nodes.filter((n) => has(n, 'vm-tab') || has(n, 'vm-link'));
  for (let i = 0; i < 50 && !shown().length; i += 1) { timers.splice(0).forEach((fn) => fn?.()); await flush(); }
  assert.ok(shown().length, 'the sidebar was rendered');
  const row = (id) => shown().findLast((n) => (id === 'pin' ? n.dataset.nodeId === PINNED.id : n.dataset.tabId === String(id)));
  const click = async (button, { detail = 1 } = {}) => {
    for (const fn of button.listeners.click) fn({ target: button, detail, stopPropagation() {}, preventDefault() {} });
    for (let i = 0; i < 10; i += 1) await flush();
  };
  const settle = async () => { for (let i = 0; i < 10; i += 1) { timers.splice(0).forEach((fn) => fn?.()); await flush(); } };
  const tidy = () => nodes.find((n) => has(n, 'vm-tidy') && !n.hidden);
  const clear = () => nodes.find((n) => has(n, 'vm-clear') && !has(n, 'vm-tidy'));
  const buttons = (node) => node.children.filter((n) => has(n, 'vm-act'));
  return {
    row, click, buttons, woken, vivaldiClosed, settle, tidy, clear, toasts, stacked,
    answer: async (id, leaves) => {
      for (const fn of [...answers]) fn(1, id, leaves);
      if (leaves) leave();
      for (let i = 0; i < 10; i += 1) await flush();
    },
    browse: async (id, url) => {
      const tab = tabs.find((t) => t.id === id);
      tab.url = url;
      for (const fn of [...updated]) fn(id, { url }, plain(tab));
      await settle();
    },
    clearTabs: async () => { on['vm-clear-tabs'](); for (let i = 0; i < 10; i += 1) await flush(); },
    tidyTabs: () => window.__vm.tidyTabs(),
    closeTabs: (ids) => window.__vm.closeTabs(ids),
    closeDuplicates: () => window.__vm.closeDuplicateTabs(),
    // Vivaldi opens a page beside the active tab, and says a moment later that it is in the same stack.
    // A tab that is reopened or duplicated has its address from the start, a new page does not.
    openPage: async (id, url, { reopened } = {}) => {
      const at = tabs.findIndex((t) => t.active), { group, fixedGroupTitle } = JSON.parse(tabs[at].vivExtData);
      insert(id, url, at + 1);
      for (const fn of [...created]) fn({ ...plain(tabs[at + 1]), ...(!reopened && { url: '', pendingUrl: url }) });
      await Promise.resolve();
      if (group) ext(id, { group, fixedGroupTitle });
      for (const fn of [...updated]) fn(id, {}, plain(tabs.find((t) => t.id === id)));
      for (let i = 0; i < 20; i += 1) await flush();
      await settle();
    },
    dropPin: async (zone, id) => { await targets.get(row(id)).onDrop(zone, { type: 'bm', node: PINNED }); await settle(); },
    split: async (id) => { await window.__vm.commandBar.splitView(tabs.find((t) => t.id === id)); await settle(); },
    menu: async (node, label) => {
      for (const fn of node.listeners.contextmenu) fn({ target: node, stopPropagation() {}, preventDefault() {} });
      await click(nodes.findLast((n) => n.textContent === label));
      await settle();
    },
    head: (name) => nodes.findLast((n) => n.listeners.contextmenu && n.children.some((c) => c.textContent === name)),
    groupOf: (id) => JSON.parse(tabs.find((t) => t.id === id).vivExtData).group,
    stacks: () => {
      const all = {};
      for (const t of tabs) { const e = JSON.parse(t.vivExtData); if (e.group) (all[e.fixedGroupTitle ?? ''] ||= []).push(t.id); }
      return all;
    },
    topToBottom: () => tabs.toSorted((a, b) => b.index - a.index).map((t) => t.id),
    listening: () => answers.size,
    leave: () => leaving.forEach((fn) => fn()),
    cmdW: async (...ids) => { await actions.closePage(pageList(ids.map(page))); for (let i = 0; i < 10; i += 1) await flush(); },
    closeOne: async (id) => { await actions.closePage(page(id)); for (let i = 0; i < 10; i += 1) await flush(); },
    close: (id) => click(buttons(row(id)).at(-1)),
    clickRow: async (id, keys) => {
      const node = row(id);
      for (const fn of node.listeners.click) fn({ target: node, stopPropagation() {}, preventDefault() {}, ...keys });
      for (let i = 0; i < 10; i += 1) await flush();
    },
    active: () => tabs.find((t) => t.active)?.id,
    left: () => tabs.map((t) => t.id),
    url: (id) => tabs.find((t) => t.id === id)?.url,
    barOpened: () => events.filter((type) => type === 'vm-open-command-bar').length,
  };
}

const SPACES = [{ id: 5, name: 'Work', emoji: '' }];
for (const [what, options, space] of [['without spaces', {}, undefined], ['in a space', { spaces: SPACES }, 5]]) {
  const here = (tabs) => tabs.map((t) => ({ ...t, space }));

  test(`${what}: closing the active tab goes to the most recent tab still awake`, async () => {
    const ui = await sidebar(here([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, asleep: true }, { id: 3, accessed: 40, active: true }, { id: 4, accessed: 10 }]), options);
    await ui.close(3);
    assert.equal(ui.active(), 1);
    assert.deepEqual(ui.left(), [1, 2, 4]);
    assert.deepEqual(ui.woken, []);
    assert.equal(ui.barOpened(), 0);
  });

  test(`${what}: closing the last awake tab opens a new tab with the command bar and wakes nothing`, async () => {
    const ui = await sidebar(here([{ id: 1, accessed: 20, asleep: true }, { id: 2, accessed: 30, active: true }, { id: 3, accessed: 10, asleep: true }]), options);
    await ui.close(2);
    assert.equal(ui.active(), 'new');
    assert.deepEqual(ui.left(), [1, 3, 'new']);
    assert.deepEqual(ui.woken, []);
    assert.equal(ui.barOpened(), 1);
  });

  test(`${what}: closing the only tab opens a new tab with the command bar`, async () => {
    const ui = await sidebar(here([{ id: 1, active: true }]), options);
    await ui.close(1);
    assert.deepEqual([ui.active(), ui.left(), ui.barOpened()], ['new', ['new'], 1]);
  });

  test(`${what}: closing a tab you are not on leaves the focus where it is`, async () => {
    const ui = await sidebar(here([{ id: 1, active: true, accessed: 40 }, { id: 2, accessed: 30 }, { id: 3, accessed: 20 }]), options);
    await ui.close(2);
    assert.deepEqual([ui.active(), ui.left(), ui.barOpened()], [1, [1, 3], 0]);
  });
}

for (const [what, options, space] of [['without spaces', {}, undefined], ['in a space', { spaces: SPACES }, 5]]) {
  const here = (tabs) => tabs.map((t) => ({ ...t, space }));

  test(`${what}: Cmd+W goes to the most recent tab still awake`, async () => {
    for (const close of ['cmdW', 'closeOne']) {
      const ui = await sidebar(here([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, asleep: true }, { id: 3, accessed: 40, active: true }]), options);
      await ui[close](3);
      assert.deepEqual([ui.active(), ui.left(), ui.woken, ui.barOpened()], [1, [1, 2], [], 0], close);
    }
  });

  test(`${what}: Cmd+W on the last awake tab opens a new tab with the command bar and wakes nothing`, async () => {
    const ui = await sidebar(here([{ id: 1, accessed: 20, asleep: true }, { id: 2, accessed: 30, active: true }]), options);
    await ui.cmdW(2);
    assert.deepEqual([ui.active(), ui.left(), ui.woken, ui.barOpened()], ['new', [1, 'new'], [], 1]);
  });

  test(`${what}: Cmd+W on the only tab opens a new tab with the command bar`, async () => {
    const ui = await sidebar(here([{ id: 1, active: true }]), options);
    await ui.cmdW(1);
    assert.deepEqual([ui.active(), ui.left(), ui.barOpened()], ['new', ['new'], 1]);
  });
}

test('Cmd+W on a tab pinned in Vivaldi is left to Vivaldi, which keeps it', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, active: true, pinned: true }]);
  await ui.cmdW(2);
  assert.deepEqual([ui.active(), ui.left(), ui.vivaldiClosed], [2, [1, 2], [[]]]);
});

test('Vivaldi closes by itself several tabs, a tab you are not on, and a tab of another window', async () => {
  const open = [{ id: 1, accessed: 20 }, { id: 2, accessed: 30 }, { id: 3, accessed: 40, active: true }];
  for (const [ids, other] of [[[2, 3], 1], [[2], 1], [[3], 9]]) {
    const ui = await sidebar(open.map((t) => ({ ...t, windowId: other })));
    await ui.cmdW(...ids);
    assert.deepEqual([ui.vivaldiClosed, ui.left()], [[ids], [1, 2, 3].filter((id) => !ids.includes(id))], `${ids} in window ${other}`);
  }
});

test('staying on the last awake page takes back the new tab, and the command bar stays closed', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20, asleep: true }, { id: 2, accessed: 30, active: true }], { asks: 2 });
  await ui.close(2);
  await ui.answer(2, false);
  assert.deepEqual([ui.active(), ui.left(), ui.woken, ui.barOpened()], [2, [1, 2], [], 0]);
});

test('leaving the last awake page keeps the new tab, with the command bar', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20, asleep: true }, { id: 2, accessed: 30, active: true }], { asks: 2 });
  await ui.close(2);
  await ui.answer(2, true);
  assert.deepEqual([ui.active(), ui.left(), ui.woken, ui.barOpened()], ['new', [1, 'new'], [], 1]);
});

test('staying keeps the new tab once it shows a page', async () => {
  const ui = await sidebar([{ id: 2, active: true }], { asks: 2 });
  await ui.close(2);
  await ui.browse('new', 'https://typed.example/');
  await ui.answer(2, false);
  assert.deepEqual(ui.left(), [2, 'new']);
});

test('staying keeps the blank tab that was already there', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20, url: 'chrome://newtab/' }, { id: 2, accessed: 30, active: true }], { asks: 2 });
  await ui.close(2);
  await ui.answer(2, false);
  assert.deepEqual([ui.left(), ui.barOpened()], [[1, 2], 0]);
});

test('staying on another page says nothing about the one that closes', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20, asleep: true }, { id: 2, accessed: 30, active: true }], { asks: 2 });
  await ui.close(2);
  await ui.answer(1, false);
  assert.deepEqual(ui.left(), [1, 2, 'new']);
  await ui.answer(2, true);
  assert.deepEqual([ui.active(), ui.left(), ui.barOpened()], ['new', [1, 'new'], 1]);
});

test('a close ends when you stay, says so, and stops listening', async () => {
  for (const leaves of [false, true]) {
    const ui = await sidebar([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, active: true }], { asks: 2 });
    let closed = 'waiting';
    ui.closeTabs(2).then((done) => { closed = done; });
    for (let i = 0; i < 10; i += 1) await new Promise((done) => setImmediate(done));
    await ui.answer(2, leaves);
    assert.deepEqual([closed, ui.listening()], [leaves, 0]);
  }
});

test('clearing the tabs and staying on one leaves no new tab', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, active: true }], { asks: 2 });
  await ui.clearTabs();
  await ui.answer(2, false);
  assert.deepEqual([ui.active(), ui.left()], [2, [2]]);
});

test('clearing every tab lands on one new tab with the command bar', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, active: true }]);
  await ui.clearTabs();
  assert.deepEqual([ui.active(), ui.left(), ui.barOpened()], ['new', ['new'], 1]);
});

test('closing duplicates gives no count when you stay on one', async () => {
  const same = 'https://same.example/';
  const ui = await sidebar([{ id: 1, accessed: 20, url: same }, { id: 2, accessed: 10, url: same }, { id: 3, accessed: 40, active: true }], { asks: 2 });
  let count = 'waiting';
  ui.closeDuplicates().then((n) => { count = n; });
  for (let i = 0; i < 10; i += 1) await new Promise((done) => setImmediate(done));
  await ui.answer(2, false);
  assert.equal(count, undefined);
});

test('a window that closes gives the close back to Vivaldi', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20 }, { id: 2, accessed: 30, active: true }]);
  ui.leave();
  await ui.cmdW(2);
  assert.deepEqual([ui.vivaldiClosed, ui.left()], [[[2]], [1]]);
});

test('an awake pin is as good a place to go as a tab', async () => {
  const ui = await sidebar([{ id: 2, accessed: 30, pin: true, url: PINNED.url }, { id: 1, accessed: 10 }, { id: 3, accessed: 40, active: true }]);
  await ui.close(3);
  assert.equal(ui.active(), 2);
});

test('the button of a pin closes its tab on its own page and deep in another one', async () => {
  for (const url of [PINNED.url, 'https://elsewhere.example/a/b/c?d=1']) {
    const ui = await sidebar([{ id: 1, accessed: 10 }, { id: 2, accessed: 40, active: true, pin: true, url }]);
    assert.equal(ui.buttons(ui.row('pin')).length, 1, `one button at the end of the row on ${url}`);
    assert.equal(ui.buttons(ui.row('pin'))[0].title, 'Close tab');
    await ui.close('pin');
    assert.deepEqual([ui.active(), ui.left()], [1, [1]], url);
  }
});

test('with no space known, a tab that still names one counts like the others', async () => {
  const ui = await sidebar([{ id: 1, accessed: 20, space: 5 }, { id: 2, accessed: 30, space: 5, asleep: true }, { id: 3, accessed: 40, active: true }]);
  await ui.close(3);
  assert.deepEqual([ui.active(), ui.left(), ui.woken, ui.barOpened()], [1, [1, 2], [], 0]);
});

test('a cross closes a tab or removes a closed pin, a dash closes the tab of a pin', async () => {
  const icon = (ui, id) => ui.buttons(ui.row(id))[0].innerHTML;
  const open = await sidebar([{ id: 1, active: true }, { id: 2, pin: true, url: PINNED.url }]);
  const closed = await sidebar([{ id: 1, active: true }]);
  assert.match(icon(open, 1), /^<svg/);
  assert.match(icon(open, 'pin'), /^<svg/);
  assert.notEqual(icon(open, 'pin'), icon(open, 1));
  assert.equal(icon(closed, 'pin'), icon(closed, 1));
});

test('the icon of a pin that left its page takes it back, and only then', async () => {
  const backOf = (row) => row.children[0].children.find((n) => n.title === 'Back to pinned page');
  const away = await sidebar([{ id: 1, active: true }, { id: 2, pin: true, url: 'https://elsewhere.example/a' }]);
  await away.click(backOf(away.row('pin')));
  assert.equal(away.url(2), PINNED.url);
  assert.deepEqual(away.left(), [1, 2]);
  const home = await sidebar([{ id: 1, active: true }, { id: 2, pin: true, url: PINNED.url }]);
  assert.equal(backOf(home.row('pin')), undefined);
});

for (const [platform, key, other] of [['mac', 'metaKey', 'ctrlKey'], ['win', 'ctrlKey', 'metaKey'], ['linux', 'ctrlKey', 'metaKey']]) {
  test(`${platform}: a click with ${key} held picks the tab, with ${other} it opens it`, async () => {
    const open = [{ id: 1, active: true }, { id: 2 }];
    const picking = await sidebar(open, { platform });
    await picking.clickRow(2, { [key]: true });
    assert.equal(picking.active(), 1);
    const opening = await sidebar(open, { platform });
    await opening.clickRow(2, { [other]: true });
    assert.equal(opening.active(), 2);
  });
}

// "Tidy" beside "Clear": always there, like it. A click with nothing to sort says so.
const at = (id, host, more) => ({ id, url: `https://${host}/${id}`, ...more });
for (const [what, open, options] of [
  ['one tab', [at(1, 'a.example')]],
  ['a tab per site', [at(1, 'a.example'), at(2, 'b.example')]],
  ['the other tab of the site on a pin', [at(1, 'docs.example'), { id: 2, pin: true, url: PINNED.url }]],
  ['the other tab of the site in a stack', [at(1, 'a.example'), at(2, 'a.example', { group: 'g' }), at(3, 'b.example', { group: 'g' })]],
  ['the other tab of the site in another space', [at(1, 'a.example', { active: true, space: 5 }), at(2, 'a.example', { space: 6 })],
    { spaces: [{ id: 5, name: 'Work', emoji: '' }, { id: 6, name: 'Home', emoji: '' }] }],
  ['two pages that are not on the web', [{ id: 1, url: 'vivaldi://settings/' }, { id: 2, url: 'vivaldi://settings/tabs' }]],
]) {
  test(`Tidy has nothing to do with ${what}, and says so`, async () => {
    const ui = await sidebar(open, options);
    await ui.click(ui.tidy());
    await ui.settle();
    assert.deepEqual(ui.stacked, []);
    assert.deepEqual(ui.toasts, ['Nothing to tidy']);
    assert.ok(ui.tidy(), 'the button is still there');
  });
}

test('Tidy and Clear are icons with their name beside them', async () => {
  const ui = await sidebar([at(1, 'a.example')]);
  for (const [button, name] of [[ui.tidy(), 'Tidy'], [ui.clear(), 'Clear']]) {
    const [label, icon] = button.children;
    assert.equal(label.textContent, name);
    assert.match(icon.innerHTML, /^<svg /);
  }
});

test('the Clear button closes the open tabs and keeps the one of a pin', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'b.example'), { id: 8, pin: true, url: PINNED.url }]);
  await ui.click(ui.clear());
  await ui.settle();
  assert.deepEqual(ui.left(), [8]);
});

test('the Tidy button stacks the tabs with their names, the biggest on top, says so and stays there', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'b.example'), at(3, 'a.example'), at(4, 'c.example'), at(5, 'b.example'), at(6, 'a.example')]);
  const button = ui.tidy();
  await ui.click(button);
  await ui.settle();
  assert.deepEqual(ui.stacks(), { A: [1, 3, 6], B: [2, 5] });
  assert.deepEqual(ui.topToBottom(), [6, 3, 1, 5, 2, 4]);
  assert.deepEqual(ui.toasts, ['Tidied 5 tabs into 2 stacks']);
  assert.equal(ui.tidy(), button);
  assert.equal(ui.active(), 1);
});

test('a double click on Tidy tidies once', async () => {
  const ui = await sidebar([at(1, 'a.example'), at(2, 'a.example'), at(3, 'b.example'), at(4, 'b.example')]);
  const button = ui.tidy();
  assert.ok(button, 'the button is shown');
  await ui.click(button);
  await ui.settle();
  await ui.click(button, { detail: 2 }); // the second click of a double click
  await ui.settle();
  assert.deepEqual(ui.stacked, [[3, 4], [1, 2]]);
  assert.deepEqual(ui.toasts, ['Tidied 4 tabs into 2 stacks']);
});

test('a second click before the sidebar has read the tabs again stacks nothing twice', async () => {
  const ui = await sidebar([at(1, 'a.example'), at(2, 'a.example'), at(3, 'b.example'), at(4, 'b.example')]);
  const button = ui.tidy();
  await ui.click(button);
  await ui.click(button);
  await ui.settle();
  assert.deepEqual(ui.stacked, [[3, 4], [1, 2]]);
});

test('the Tidy button is there during its run, and after Vivaldi refuses the stack', async () => {
  for (const refuses of [false, true]) {
    const ui = await sidebar([at(1, 'a.example'), at(2, 'a.example')], { refuses });
    const clicked = ui.click(ui.tidy());
    assert.ok(ui.tidy());
    await clicked;
    await ui.settle();
    assert.ok(ui.tidy());
    assert.deepEqual(ui.toasts, [refuses ? 'Could not tidy the tabs.' : 'Tidied 2 tabs into 1 stack']);
  }
});

test('Tidy Tabs in the command bar waits for the button\'s run', async () => {
  const ui = await sidebar([at(1, 'a.example'), at(2, 'a.example'), at(3, 'b.example'), at(4, 'b.example')]);
  await Promise.all([ui.click(ui.tidy()), ui.tidyTabs()]);
  await ui.settle();
  assert.deepEqual(ui.stacked, [[3, 4], [1, 2]]);
  assert.deepEqual(ui.toasts, ['Tidied 4 tabs into 2 stacks']);
});

test('a new tab is filed by the next Tidy in the stack that is there, which keeps its look and fold', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'b.example'), at(4, 'b.example'), at(5, 'c.example'), at(6, 'd.example')]);
  await ui.click(ui.tidy());
  await ui.settle();
  assert.deepEqual(ui.stacks(), { A: [1, 2], B: [3, 4], Other: [5, 6] });
  assert.deepEqual(ui.topToBottom(), [2, 1, 4, 3, 6, 5]);
  await ui.openPage(7, 'https://b.example/7');
  ui.stacked.length = 0;
  const kept = ui.groupOf(3);
  await ui.click(ui.tidy());
  await ui.settle();
  assert.deepEqual(ui.stacks(), { Other: [5, 6], A: [1, 2], B: [3, 4, 7] });
  assert.deepEqual(ui.stacked, []);
  assert.equal(ui.groupOf(7), kept);
  assert.deepEqual(ui.topToBottom(), [7, 4, 3, 2, 1, 6, 5]);
});

test('in a tidied space a new page opens on top, out of the stacks', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'b.example'), { id: 8, pin: true, url: PINNED.url }]);
  await ui.click(ui.tidy());
  await ui.settle();
  await ui.openPage(9, 'https://new.test/');
  assert.deepEqual(ui.stacks(), { A: [1, 2] });
  assert.equal(ui.topToBottom()[0], 9);
  await ui.clickRow('pin');
  await ui.openPage(10, 'https://newer.test/');
  assert.equal(ui.topToBottom()[0], 10);
});

test('a tab you reopen or duplicate stays where Vivaldi puts it', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'b.example')]);
  await ui.click(ui.tidy());
  await ui.settle();
  await ui.openPage(9, 'https://a.example/9', { reopened: true });
  assert.deepEqual(ui.stacks(), { A: [1, 9, 2] });
});

test('a new page stays in a stack you made, or beside its tab when nothing is tidied', async () => {
  const stacked = await sidebar([at(1, 'a.example', { active: true, group: 'g' }), at(2, 'b.example', { group: 'g' }), at(3, 'c.example')]);
  await stacked.openPage(9, 'https://new.test/');
  assert.deepEqual(stacked.stacks(), { '': [1, 9, 2] });
  const both = await sidebar([at(1, 'a.example', { active: true, group: 'g' }), at(2, 'b.example', { group: 'g' }), at(3, 'c.example'), at(4, 'c.example')]);
  await both.click(both.tidy());
  await both.settle();
  await both.openPage(9, 'https://new.test/');
  assert.deepEqual(both.stacks(), { '': [1, 9, 2], C: [3, 4] });
  assert.deepEqual(both.left(), [1, 9, 2, 3, 4]);
  const bare = await sidebar([at(1, 'a.example', { active: true }), at(2, 'b.example')]);
  await bare.openPage(9, 'https://new.test/');
  assert.deepEqual(bare.left(), [1, 9, 2]);
});

test('a page opened while Tidy runs ends on top too', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'b.example'), at(4, 'b.example')]);
  await ui.click(ui.tidy());
  await ui.settle();
  await ui.openPage(5, 'https://b.example/5');
  const run = ui.tidyTabs();
  await ui.openPage(9, 'https://new.test/');
  await run;
  await ui.settle();
  assert.equal(ui.topToBottom()[0], 9);
  assert.equal(ui.groupOf(9), undefined);
});

test('a stack that cannot be named is undone, and the others are made', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'a.example'), at(4, 'b.example'), at(5, 'b.example')], { refusesName: 'B' });
  await ui.click(ui.tidy());
  await ui.settle();
  assert.deepEqual(ui.stacks(), { A: [1, 2, 3] });
  assert.deepEqual(ui.toasts, ['Tidied 3 tabs into 1 stack']);
  await ui.click(ui.tidy());
  await ui.settle();
  assert.deepEqual(ui.stacks(), { B: [4, 5], A: [1, 2, 3] });
});

test('in a tidied space a tab made beside another stays there: split view, New Tab in Stack, Separate From Pinned Tab', async () => {
  const space = async () => {
    const ui = await sidebar([{ id: 8, pin: true, url: 'https://docs.example/away' }, at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'b.example')]);
    await ui.click(ui.tidy());
    await ui.settle();
    return ui;
  };
  const split = await space();
  await split.split(1);
  assert.equal(split.left().indexOf('new'), split.left().indexOf(1) + 1);
  const stack = await space();
  await stack.menu(stack.head('A'), 'New Tab in Stack');
  assert.equal(stack.groupOf('new'), stack.groupOf(1));
  const pin = await space();
  await pin.clickRow('pin');
  await pin.menu(pin.row('pin'), 'Separate From Pinned Tab');
  assert.equal(pin.left().indexOf('new'), pin.left().indexOf(8) + 1);
});

test('in a tidied space a pin dropped among the open tabs stays where it was dropped', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example'), at(3, 'b.example'), at(4, 'c.example')]);
  await ui.click(ui.tidy());
  await ui.settle();
  assert.deepEqual(ui.stacks(), { Other: [3, 4], A: [1, 2] });
  await ui.openPage(5, 'https://d.test/');
  await ui.dropPin('after', 5);
  assert.deepEqual(ui.topToBottom(), [5, 'new', 2, 1, 4, 3]);
  assert.equal(ui.groupOf('new'), undefined);
});

test('a stack with a split view in it takes the new tabs, rather than a second one of that name', async () => {
  const ui = await sidebar([at(1, 'a.example', { active: true }), at(2, 'a.example')]);
  await ui.click(ui.tidy());
  await ui.split(1);
  await ui.openPage(8, 'https://a.example/8');
  await ui.openPage(9, 'https://a.example/9');
  await ui.click(ui.tidy());
  await ui.settle();
  assert.deepEqual(ui.stacks(), { A: [1, 'new', 2, 8, 9] });
  assert.equal(new Set([1, 2, 8, 9].map(ui.groupOf)).size, 1);
});
