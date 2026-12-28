const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');

const plain = value => JSON.parse(JSON.stringify(value));
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const NOW = 1_000 * DAY;

// The stacks "s" and "other" hold these tabs, in this order, and are collapsed.
const TABS = [
  { id: 1, title: 'Alpha report', url: 'https://a.example/', lastAccessed: NOW - 3 * HOUR },
  { id: 2, title: 'Beta', url: 'https://docs.example/report', lastAccessed: NOW - 5 * MINUTE },
  { id: 3, title: 'Gamma', url: 'https://c.example/', lastAccessed: NOW - 2 * DAY },
];

function load({ tabs = TABS, collapsed = true } = {}) {
  const timers = new Map();
  const onDocument = {};
  let ids = 0, clock = 0, focused = null, height = 200;
  const element = (tag) => {
    const node = {
      tag, tagName: tag.toUpperCase(), className: '', textContent: '', value: '', children: [], listeners: {}, attributes: {}, style: {}, parent: null, hovered: false,
      append: (...nodes) => nodes.forEach((n) => { n.parent = node; node.children.push(n); }),
      replaceChildren: (...nodes) => { node.children = []; node.append(...nodes); },
      setAttribute: (name, value) => { node.attributes[name] = String(value); },
      addEventListener: (type, fn) => { (node.listeners[type] ||= []).push(fn); },
      classList: { toggle: (name, on) => { node.className = [...node.className.split(' ').filter((c) => c && c !== name), ...(on ? [name] : [])].join(' '); } },
      matches: (selector) => { assert.equal(selector, ':hover'); return node.hovered; },
      focus: () => { focused = node; },
      scrollIntoView() {},
      remove: () => { if (node.parent) node.parent.children = node.parent.children.filter((n) => n !== node); node.parent = null; },
      getBoundingClientRect: () => (Object.values(heads).includes(node) ? { left: 8, right: 292, top: 200, bottom: 236, width: 284, height: 36 } : { left: 0, right: 300, top: 0, bottom: 800, width: 300, height: 800 }),
      offsetWidth: 264, get offsetHeight() { return height; },
      fire: (type, event = {}) => {
        const sent = { target: node, prevented: false, preventDefault() { sent.prevented = true; }, stopPropagation() {}, ...event };
        for (let n = node; n; n = n.parent) (n.listeners[type] || []).forEach((fn) => fn(sent));
        return sent.prevented;
      },
    };
    return node;
  };
  const heads = {};
  heads.s = element('div');
  heads.other = element('div');
  const browser = element('div'), page = element('webview'), panel = element('div');
  focused = page;
  const window = { __vm: { leave: (node) => node?.remove() }, innerWidth: 1200, innerHeight: 800 };
  const document = { createElement: element, querySelector: () => browser, body: browser, addEventListener: (type, fn) => { (onDocument[type] ||= []).push(fn); }, get activeElement() { return focused; } };
  const context = vm.createContext({
    window, document, URL, Date: { now: () => NOW },
    setTimeout: (fn, delay = 0) => { timers.set(++ids, { fn, at: clock + delay }); return ids; }, clearTimeout: (id) => timers.delete(id),
  });
  vm.runInContext(read('09-recent.js'), context);
  vm.runInContext(read('09-stack-preview.js'), context);
  const state = { tabs, collapsed, busy: false };
  const picked = [];
  const preview = window.__vm.stackPreview.create({
    panel: () => panel, headOf: (id) => heads[id], tabsOf: () => (state.collapsed ? state.tabs : null),
    icon: () => element('i'), pick: (id) => picked.push(id), busy: () => state.busy,
  });
  for (const id of Object.keys(heads)) preview.watch(heads[id], id);
  const wait = (ms) => {
    clock += ms;
    for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= clock) { timers.delete(id); t.fn(); }
  };
  const walk = (node) => [node, ...node.children.flatMap(walk)];
  const find = (name) => walk(browser).filter((n) => n.className.split(' ').includes(name));
  const shown = () => find('vm-stack-preview')[0] ?? null;
  const rows = () => find('vm-preview-row');
  const titleOf = (row) => walk(row).find((n) => n.className === 'vm-title').textContent;
  const enter = (node) => { node.hovered = true; node.fire('mouseenter'); };
  const exit = (node) => { node.hovered = false; node.fire('mouseleave'); };
  const field = () => walk(shown()).find((n) => n.tag === 'input');
  return {
    api: window.__vm.stackPreview, preview, state, picked, head: heads.s, other: heads.other, page, wait, shown, rows, enter, exit, field,
    titles: () => rows().map(titleOf),
    agos: () => find('vm-preview-ago').map((n) => n.textContent),
    current: () => rows().filter((r) => r.className.split(' ').includes('sel')).map(titleOf),
    type: (text) => { field().value = text; field().fire('input'); },
    press: (key) => field().fire('keydown', { key }),
    focused: () => focused,
    focus: (node) => { focused = node; },
    // The pointer moves somewhere in this document.
    move: () => (onDocument.mousemove || []).forEach((fn) => fn({})),
    // A render replaces the header: the old node goes without a mouseleave.
    rebuild: () => { heads.s = element('div'); preview.watch(heads.s, 's'); return heads.s; },
    grow: (px) => { height = px; },
    top: () => shown().style.top,
    hover: () => { enter(heads.s); wait(800); },
    open: () => { enter(heads.s); wait(800); assert.notEqual(shown(), null, 'the preview is open'); },
  };
}

test('opens after 800 ms on the header of a collapsed stack', () => {
  const ui = load();
  ui.enter(ui.head);
  ui.wait(799);
  assert.equal(ui.shown(), null);
  ui.wait(1);
  assert.notEqual(ui.shown(), null);
});

test('stays shut on an open stack, and when the pointer leaves the header first', () => {
  const unfolded = load({ collapsed: false });
  unfolded.hover();
  assert.equal(unfolded.shown(), null);

  const left = load();
  left.enter(left.head);
  left.wait(700);
  left.exit(left.head);
  left.wait(5000);
  assert.equal(left.shown(), null);
  // The wait starts again from zero.
  left.enter(left.head);
  left.wait(700);
  assert.equal(left.shown(), null);
  left.wait(100);
  assert.notEqual(left.shown(), null);
});

test('never opens during a drag, nor after a press on the header', () => {
  const dragged = load();
  dragged.state.busy = true;
  dragged.hover();
  dragged.wait(5000);
  assert.equal(dragged.shown(), null);
  dragged.state.busy = false;
  dragged.exit(dragged.head);
  dragged.hover();
  assert.notEqual(dragged.shown(), null);

  const pressed = load();
  pressed.enter(pressed.head);
  pressed.wait(300);
  pressed.head.fire('pointerdown');
  pressed.wait(5000);
  assert.equal(pressed.shown(), null);
});

test('a press on the header closes it', () => {
  const ui = load();
  ui.open();
  ui.head.fire('pointerdown');
  assert.equal(ui.shown(), null);
});

test('lists the tabs from the last used to the oldest, the active tab first', () => {
  const ui = load();
  ui.open();
  assert.deepEqual(ui.titles(), ['Beta', 'Alpha report', 'Gamma']);

  const active = load({ tabs: [...TABS.slice(0, 2), { ...TABS[2], active: true }] });
  active.open();
  assert.deepEqual(active.titles(), ['Gamma', 'Beta', 'Alpha report']);
});

test('lists every tab of a large stack', () => {
  const ui = load({ tabs: Array.from({ length: 12 }, (_, i) => ({ id: i + 1, title: `Tab ${i + 1}`, url: 'https://x.example/', lastAccessed: NOW - i * MINUTE })) });
  ui.open();
  assert.equal(ui.titles().length, 12);
});

test('a tab with no title shows its address', () => {
  const ui = load({ tabs: [{ id: 1, title: '', url: 'https://a.example/' }, TABS[1]] });
  ui.open();
  assert.deepEqual(ui.titles(), ['Beta', 'https://a.example/']);
});

test('the field searches titles and addresses', () => {
  const ui = load();
  ui.open();
  assert.equal(ui.field().placeholder, 'Search Tabs');
  assert.equal(ui.focused(), ui.field());
  ui.type('REPORT');
  assert.deepEqual(ui.titles(), ['Beta', 'Alpha report']);
  ui.type('report alpha');
  assert.deepEqual(ui.titles(), ['Alpha report']);
  ui.type('nothing like it');
  assert.deepEqual(ui.titles(), []);
  assert.equal(ui.press('Enter'), true);
  assert.deepEqual(ui.picked, []);
  assert.notEqual(ui.shown(), null);
  ui.type('  ');
  assert.deepEqual(ui.titles(), ['Beta', 'Alpha report', 'Gamma']);
});

test('arrows move through the tabs and Enter goes to one', () => {
  const ui = load();
  ui.open();
  assert.deepEqual(ui.current(), ['Beta']);
  assert.equal(ui.press('ArrowDown'), true);
  assert.deepEqual(ui.current(), ['Alpha report']);
  ui.press('ArrowUp');
  ui.press('ArrowUp');
  assert.deepEqual(ui.current(), ['Gamma']);
  ui.press('ArrowDown');
  assert.deepEqual(ui.current(), ['Beta']);
  ui.press('ArrowDown');
  ui.press('Enter');
  assert.deepEqual(ui.picked, [1]);
  assert.equal(ui.shown(), null);
});

test('a search puts the first result forward', () => {
  const ui = load();
  ui.open();
  ui.press('ArrowDown');
  ui.press('ArrowDown');
  ui.type('report');
  assert.deepEqual(ui.current(), ['Beta']);
});

test('Enter that ends a composed character picks nothing', () => {
  const ui = load();
  ui.open();
  ui.field().fire('keydown', { key: 'Enter', isComposing: true });
  assert.deepEqual(ui.picked, []);
  assert.notEqual(ui.shown(), null);
});

test('a click goes to a tab', () => {
  const ui = load();
  ui.open();
  ui.rows()[2].fire('click');
  assert.deepEqual(ui.picked, [3]);
  assert.equal(ui.shown(), null);
});

test('Escape closes it and gives the focus back', () => {
  const ui = load();
  ui.open();
  assert.equal(ui.press('Escape'), true);
  assert.equal(ui.shown(), null);
  assert.deepEqual(ui.picked, []);
  assert.equal(ui.focused(), ui.page);
});

// A header is rebuilt when its stack changes, and the new one says again that the pointer entered.
test('once closed it waits for the pointer to come back, even when the header is rebuilt', () => {
  for (const close of [(ui) => ui.press('Enter'), (ui) => ui.press('Escape'), (ui) => ui.head.fire('pointerdown'), (ui) => ui.preview.close()]) {
    const ui = load();
    ui.open();
    close(ui);
    const head = ui.rebuild();
    ui.enter(head);
    ui.wait(5000);
    assert.equal(ui.shown(), null);
    ui.exit(head);
    ui.open();
  }
  // Closed from the preview itself: the pointer is no longer on the header.
  const clicked = load();
  clicked.open();
  clicked.exit(clicked.head);
  clicked.enter(clicked.shown());
  clicked.rows()[0].fire('click');
  clicked.open();
});

test('the pointer can cross from the header to the preview, and leaving both closes it', () => {
  const ui = load();
  ui.open();
  ui.exit(ui.head);
  ui.wait(100);
  ui.enter(ui.shown());
  ui.wait(5000);
  assert.notEqual(ui.shown(), null);
  ui.exit(ui.shown());
  ui.wait(249);
  assert.notEqual(ui.shown(), null);
  ui.wait(1);
  assert.equal(ui.shown(), null);
  assert.equal(ui.focused(), ui.page);
});

test('going straight to another collapsed stack opens its preview', () => {
  const ui = load();
  ui.open();
  ui.exit(ui.head);
  ui.enter(ui.other);
  ui.wait(250);
  assert.equal(ui.shown(), null);
  ui.wait(549);
  assert.equal(ui.shown(), null);
  ui.wait(1);
  assert.notEqual(ui.shown(), null);
});

test('never opens for a header that was rebuilt away from the pointer', () => {
  const ui = load();
  ui.enter(ui.head);
  ui.rebuild();
  ui.wait(5000);
  assert.equal(ui.shown(), null);
});

test('closes when the header is rebuilt away from the pointer, and stays when it is rebuilt under it', () => {
  const moved = load();
  moved.open();
  moved.rebuild();
  moved.preview.update();
  moved.wait(250);
  assert.equal(moved.shown(), null);

  const under = load();
  under.open();
  const head = under.rebuild();
  under.preview.update();
  under.enter(head);
  under.wait(5000);
  assert.notEqual(under.shown(), null);

  const inside = load();
  inside.open();
  inside.exit(inside.head);
  inside.enter(inside.shown());
  inside.rebuild();
  inside.preview.update();
  inside.wait(5000);
  assert.notEqual(inside.shown(), null);
});

// The menu's shield covers the window: the header says that the pointer left, then that it is back.
test('a menu closed over the header does not open it, until the pointer moves away', () => {
  const ui = load();
  ui.enter(ui.head);
  ui.head.fire('pointerdown');
  ui.state.busy = true;
  ui.exit(ui.head);
  ui.move();
  ui.state.busy = false;
  ui.enter(ui.head);
  ui.move();
  ui.wait(5000);
  assert.equal(ui.shown(), null);

  // Closed from elsewhere: the header has nothing more to say.
  ui.state.busy = true;
  ui.exit(ui.head);
  ui.state.busy = false;
  ui.move();
  ui.open();
});

test('never takes the keyboard from someone typing', () => {
  for (const field of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }]) {
    const ui = load();
    ui.focus(field);
    ui.hover();
    assert.equal(ui.shown(), null, field.tagName);
    assert.equal(ui.focused(), field);
  }
});

test('stays inside the window when the stack grows', () => {
  const ui = load();
  ui.grow(590);
  ui.open();
  assert.equal(ui.top(), '200px');
  ui.grow(634);
  ui.preview.update();
  assert.equal(ui.top(), '158px');
  // A search that shortens the list does not make it jump down.
  ui.grow(96);
  ui.preview.update();
  assert.equal(ui.top(), '158px');
});

test('the tab you are on was used just now, however long ago you went to it', () => {
  const ui = load({ tabs: [{ ...TABS[0], active: true }, TABS[1]] });
  ui.open();
  assert.deepEqual(ui.agos(), ['Just now', '5 min ago']);
  ui.state.tabs = [TABS[0], { ...TABS[1], active: true }];
  ui.preview.update();
  assert.deepEqual(ui.agos(), ['Just now', '3 h ago']);
});

test('follows the stack while open', () => {
  const ui = load();
  ui.open();
  ui.type('report');
  ui.press('ArrowDown');
  ui.state.tabs = [...TABS, { id: 4, title: 'New report', url: 'https://d.example/', lastAccessed: NOW }];
  ui.preview.update();
  assert.deepEqual(ui.titles(), ['New report', 'Beta', 'Alpha report']);
  assert.deepEqual(ui.current(), ['Alpha report']);
  ui.state.tabs = [TABS[1], TABS[2]];
  ui.preview.update();
  assert.deepEqual(ui.titles(), ['Beta']);
  assert.deepEqual(ui.current(), ['Beta']);
  ui.state.collapsed = false;
  ui.preview.update();
  assert.equal(ui.shown(), null);
});

test('sits beside the sidebar and inside the window', () => {
  const { api } = load();
  const size = { width: 264, height: 360 }, page = { width: 1200, height: 800 };
  const left = { left: 0, right: 300 }, right = { left: 900, right: 1200 };
  assert.deepEqual(plain(api.place({ top: 200 }, left, size, page)), { left: 308, top: 200 });
  assert.deepEqual(plain(api.place({ top: 200 }, right, size, page)), { left: 628, top: 200 });
  assert.deepEqual(plain(api.place({ top: 700 }, left, size, page)), { left: 308, top: 432 });
  assert.deepEqual(plain(api.place({ top: 700 }, left, size, { width: 1200, height: 300 })), { left: 308, top: 8 });
});

test('says when a tab was last used', () => {
  const { api } = load();
  const said = (ms) => api.ago(NOW - ms, NOW);
  assert.equal(said(0), 'Just now');
  assert.equal(said(MINUTE - 1), 'Just now');
  assert.equal(said(MINUTE), '1 min ago');
  assert.equal(said(HOUR - 1), '59 min ago');
  assert.equal(said(HOUR), '1 h ago');
  assert.equal(said(DAY - 1), '23 h ago');
  assert.equal(said(DAY), '1 d ago');
  assert.equal(said(-MINUTE), 'Just now');
  assert.equal(api.ago(undefined, NOW), '');
});
