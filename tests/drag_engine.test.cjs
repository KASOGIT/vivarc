const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');

const TOP = 100, ROW = 36, WIDTH = 300;
const flush = () => new Promise(resolve => setImmediate(resolve));

// A sidebar with one column of 36 px rows from y = 100. The gap is as high as a row; a lifted row and a closing gap take
// no room.
class Node {
  constructor(name = '') {
    this.name = name; this.names = new Set(); this.children = []; this.parentNode = null; this.style = {}; this.dataset = {}; this.listeners = {}; this.attributes = {};
    this.classList = { add: (...n) => n.forEach(x => this.names.add(x)), remove: (...n) => n.forEach(x => this.names.delete(x)), contains: n => this.names.has(n),
      toggle: (n, on = !this.names.has(n)) => { this.names[on ? 'add' : 'delete'](n); return on; } };
  }
  set className(value) { this.names.clear(); value.split(' ').filter(Boolean).forEach(n => this.names.add(n)); }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] ?? []).filter(f => f !== fn); }
  fire(type, event = {}) { [...(this.listeners[type] ?? [])].forEach(fn => fn({ preventDefault() {}, stopPropagation() {}, target: this, ...event })); }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  get nextSibling() { const all = this.parentNode?.children ?? []; return all[all.indexOf(this) + 1] ?? null; }
  get isConnected() { for (let n = this; n; n = n.parentNode) if (n.name === 'panel') return true; return false; }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(n => n !== this); this.parentNode = null; }
  insertBefore(node, before) { node.remove(); const at = before ? this.children.indexOf(before) : this.children.length; this.children.splice(at, 0, node); node.parentNode = this; return node; }
  append(...nodes) { nodes.forEach(n => this.insertBefore(n, null)); }
  contains(node) { for (let n = node; n; n = n.parentNode) if (n === this) return true; return false; }
  closest(selector) { for (let n = this; n; n = n.parentNode) if (selector.split(',').some(s => (s.trim() === '[inert]' ? n.inert : n.names.has(s.trim().slice(1))))) return n; return null; }
  querySelectorAll(selector) { return this.children.flatMap(n => [...(n.names.has(selector.slice(1)) ? [n] : []), ...n.querySelectorAll(selector)]); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  cloneNode() { const copy = new Node(`${this.name} ghost`); copy.names = new Set(this.names); return copy; }
  animate() { return { finished: Promise.resolve(), cancel() {} }; }
  setPointerCapture(id) { this.captured = id; }
  releasePointerCapture() { this.captured = null; }
  hasPointerCapture() { return this.captured != null; }
  showPopover() {}
  getBoundingClientRect() { return this.rect(); }
  get offsetHeight() { return this.rect().height; }
  get offsetWidth() { return this.rect().width; }
}

function load({ accept, into = false, folder = false, favorites = false, stuck = false, rest, offSide = false, stack = false, zones = false } = {}) {
  const list = new Node('list'), panel = new Node('panel'), browser = new Node('browser'), html = new Node('html'), window = new Node('window');
  const gone = n => n.names.has('vm-lifted') || (n.name === 'gap' && !n.names.has('vm-gap'));
  const heightOf = n => (gone(n) ? 0 : ROW);
  const box = (top, height) => ({ left: 0, right: WIDTH, width: WIDTH, top, bottom: top + height, height });
  const group = new Node('group'); // a stack around c and d
  group.className = zones ? 'vm-zone' : 'vm-tab-stack'; // or the open tabs, with a and b as the pins
  list.scrollTop = 0;
  if (zones) list.className = 'vm-zone';
  const tileGrid = { bottom: 100 };
  const shownRows = () => list.children.flatMap(n => (n === group ? n.children : [n]));
  const layout = n => { let y = TOP; for (const c of shownRows()) { if (c === n) break; y += heightOf(c); } return box(y, heightOf(n)); };
  Node.prototype.rect = function () { return this === list || this === panel ? box(TOP, 600) : this.name === 'grid' ? box(60, tileGrid.bottom - 60) : this.name === 'fav' ? { left: 0, right: 40, width: 40, top: 60, bottom: 96, height: ROW } : this.parentNode === list || this.parentNode === group ? layout(this) : box(0, ROW); };
  panel.append(list);
  const timers = new Map();
  let ids = 0, clock = 0, frame;
  const context = vm.createContext({
    console, window, Map, Promise,
    document: { documentElement: html, createElement: () => new Node('gap'), querySelector: s => (s === '#browser' ? browser : null) },
    requestAnimationFrame: fn => { frame = fn; return 0; }, cancelAnimationFrame() {}, performance: { now: () => 0 },
    setTimeout: (fn, delay = 0) => { timers.set(++ids, { fn, at: clock + delay }); return ids; }, clearTimeout: id => timers.delete(id),
  });
  window.__vm = {};
  // In the order the installer joins them.
  for (const name of fs.readdirSync(path.join(__dirname, '../src/js')).filter(n => n.startsWith('09-drag')).sort()) vm.runInContext(read(name), context);

  const log = [], sides = { side: null };
  const engine = window.__vm.dragEngine({
    panel: () => panel, scroller: () => list, lifted: payload => log.push(`lifted ${payload.id}`), ended: () => log.push('ended'),
    page: { over: x => (sides.side = x > 400 ? 'right' : x > 320 && offSide ? 'off' : null), drop: async payload => { log.push(`split ${payload.id} ${sides.side}`); } },
  });
  const rows = ['a', 'b', 'c', 'd'].map(id => {
    const row = new Node(id);
    if ((stack || zones) && id === 'c') list.append(group);
    ((stack || zones) && 'cd'.includes(id) ? group : list).append(row);
    engine.source(row, { id });
    engine.target(row, { into: into && id === 'c', accept, rest: id === 'a' ? undefined : rest, outer: folder && id === 'd' ? () => list.children.find(n => n.name === 'b') : undefined, onDrop: async (zone, payload) => { log.push(`${payload.id} ${zone} ${id}`); if (stuck) await new Promise(() => {}); } });
    return row;
  });
  if (favorites) {
    const grid = new Node('grid');
    panel.append(grid);
    engine.target(grid, { grid: true, tiles: true, place: () => [grid, null], onDrop: async (zone, payload) => { log.push(`${payload.id} to favorites`); } });
    const fav = new Node('fav');
    if (zones) { grid.append(fav); engine.source(fav, { id: 'fav' }); engine.target(fav, { grid: true }); rows.push(fav); }
  }
  const at = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons: 1, isPrimary: true });
  return {
    engine, log, panel, browser, html, window, tileGrid,
    press: (id, y) => rows.find(r => r.name === id).fire('pointerdown', at(50, y)),
    move: (y, x = 50) => window.fire('pointermove', at(x, y)),
    release: async (y, x = 50) => { window.fire('pointerup', at(x, y)); await flush(); await flush(); },
    fire: async (type, event) => { window.fire(type, event); await flush(); await flush(); },
    timeUp: async () => { const due = [...timers.values()]; timers.clear(); due.forEach(({ fn }) => fn()); await flush(); },
    wait: ms => { clock += ms; for (const [id, { fn, at }] of [...timers]) if (at <= clock) { timers.delete(id); fn(); } },
    scroll: () => frame(),
    lit: () => rows.filter(r => r.names.has('vm-drop-into')).map(r => r.name + (r.names.has('vm-drop-left') ? ' left' : r.names.has('vm-drop-right') ? ' right' : r.names.has('vm-drop-top') ? ' top' : r.names.has('vm-drop-bottom') ? ' bottom' : '')).join(','),
    ghost: () => [...panel.children.find(n => n.names.has('vm-ghost')).names].filter(n => n.startsWith('vm-ghost-')).join(),
    // What the list shows: rows in order, "_" for the gap, without the lifted row.
    boxed: () => group.names.has('vm-hovered'),
    shown: () => shownRows().filter(n => !gone(n)).map(n => (n.names.has('vm-gap') ? '_' : n.name)).join(''),
  };
}

test('a press that wanders ten pixels is still a click', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(128);
  assert.deepEqual([ui.engine.active(), ui.shown()], [false, 'abcd']);
  await ui.release(128);
  assert.deepEqual(ui.log, []);
  ui.press('a', 118);
  ui.move(129);
  assert.equal(ui.engine.active(), true);
});

test('a lifted row leaves a gap that follows the pointer', () => {
  const ui = load();
  ui.press('b', 154);
  ui.move(166);
  assert.deepEqual([ui.engine.active(), ui.shown(), ui.panel.captured], [true, 'a_cd', 1]);
  ui.move(195); // past the middle of c
  ui.move(230);
  assert.equal(ui.shown(), 'acd_');
  ui.move(101);
  assert.equal(ui.shown(), '_acd');
});

test('dropping in the gap calls the row beside it once, and the render ends the drag', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(140);
  ui.move(200);
  assert.equal(ui.shown(), 'bc_d');
  await ui.release(200);
  assert.deepEqual(ui.log, ['lifted a', 'a after c', 'ended']);
  ui.engine.rendered();
  assert.equal(ui.shown(), 'abcd'); // the fake list is not re-rendered: the gap is gone and the row is back
});

test('renders are held back until the row has landed', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(200);
  assert.equal(ui.engine.active(), true);
  await ui.release(200);
  assert.equal(ui.engine.active(), false);
});

test('a render that never comes does not leave the gap behind', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(200);
  await ui.release(200);
  assert.equal(ui.shown(), 'bc_d'); // held until the list is rendered
  await ui.timeUp();
  assert.equal(ui.shown(), 'abcd');
});

test('Escape, a lost capture and a window blur put everything back and drop nothing', async () => {
  for (const [type, event] of [['keydown', { key: 'Escape' }], ['pointercancel', {}], ['lostpointercapture', {}], ['blur', {}]]) {
    const ui = load();
    ui.press('a', 118);
    ui.move(200);
    await ui.fire(type, event);
    await ui.timeUp();
    await ui.release(200);
    assert.deepEqual([ui.shown(), ui.engine.active(), ui.log], ['abcd', false, ['lifted a', 'ended']], type);
  }
});

test('a button released where the sidebar cannot see it never starts or drops a drag', async () => {
  for (const lifted of [false, true]) {
    const ui = load();
    ui.press('a', 118);
    ui.move(lifted ? 200 : 122);
    await ui.fire('pointermove', { clientX: 50, clientY: 200, buttons: 0 });
    await ui.release(200);
    assert.deepEqual([ui.engine.active(), ui.shown(), ui.log], [false, 'abcd', lifted ? ['lifted a', 'ended'] : []]);
  }
});

test('Escape keeps the pointer until the button is up, and the next click is a click', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(200);
  await ui.fire('keydown', { key: 'Escape' });
  assert.equal(ui.panel.captured, 1);
  let swallowed = false;
  await ui.fire('pointerdown', { button: 0 });
  await ui.fire('click', { stopPropagation() { swallowed = true; } });
  assert.equal(swallowed, false);
});

test('a row that a render took away before it was lifted starts no drag', () => {
  const ui = load();
  ui.press('a', 118);
  ui.panel.children[0].children[0].remove();
  ui.move(200);
  assert.deepEqual([ui.engine.active(), ui.shown(), ui.log], [false, 'bcd', []]);
});

test('a text field losing the focus to the press does not stop the drag', async () => {
  const ui = load();
  ui.press('a', 118);
  await ui.fire('blur', { target: new Node('input') });
  ui.move(200);
  assert.equal(ui.engine.active(), true);
});

test('a second drag before the render shows the first row again', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(200);
  await ui.release(200);
  ui.press('d', 226);
  ui.move(240);
  assert.deepEqual([ui.shown(), ui.panel.querySelectorAll('.vm-ghost').length], ['abc_', 1]);
});

test('a drop that never answers does not hold the sidebar', async () => {
  const ui = load({ stuck: true });
  ui.press('a', 118);
  ui.move(200);
  await ui.release(200);
  assert.equal(ui.engine.active(), true);
  await ui.timeUp();
  assert.deepEqual([ui.engine.active(), ui.log], [false, ['lifted a', 'a after c', 'ended']]);
});

test('dropping where it was lifted changes nothing', async () => {
  const ui = load();
  ui.press('b', 154);
  ui.move(166);
  await ui.release(166);
  assert.deepEqual(ui.log, ['lifted b', 'ended']);
});

test('far outside the sidebar there is no gap, and a release there drops nothing', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(200);
  ui.move(200, 341);
  assert.equal(ui.shown(), 'bcd');
  await ui.release(200, 341);
  await ui.timeUp();
  assert.deepEqual([ui.shown(), ui.log], ['abcd', ['lifted a', 'ended']]);
});

test('released over the page it goes to the page, not to a row', async () => {
  const ui = load();
  ui.press('a', 118);
  ui.move(200, 600);
  await ui.release(200, 600);
  assert.deepEqual(ui.log, ['lifted a', 'split a right', 'ended']);
});

test('the middle of a header drops into it and the gap stays where it was', async () => {
  const ui = load({ into: true });
  ui.press('a', 118);
  ui.move(140);
  const before = ui.shown();
  ui.move(190); // the middle of c
  assert.equal(ui.shown(), before);
  await ui.release(190);
  assert.deepEqual(ui.log, ['lifted a', 'a into c', 'ended']);
});

test('back from a header into the open gap, the drop goes to the gap again', async () => {
  const ui = load({ into: true });
  ui.press('b', 154);
  ui.move(140);
  ui.move(125); // after a: the gap is at 136 to 172
  ui.move(101); // before a
  assert.equal(ui.shown(), '_acd');
  ui.move(190); // the middle of c
  ui.move(120); // in the gap
  await ui.release(120);
  assert.deepEqual(ui.log, ['lifted b', 'b before a', 'ended']);
});

test('under the last row of a folder, the drop goes below the folder', async () => {
  const ui = load({ folder: true });
  ui.press('a', 118);
  ui.move(140);
  ui.move(230); // the lower half of d, the folder's last row
  assert.equal(ui.shown(), 'bcd_');
  await ui.release(230);
  assert.deepEqual(ui.log, ['lifted a', 'a after d', 'ended']);
  const below = load({ folder: true });
  below.press('a', 118);
  below.move(140);
  below.move(300);
  await below.release(300);
  assert.deepEqual(below.log, ['lifted a', 'a below b', 'ended']); // b stands for the folder's header
});

// Once a is lifted, b is at 136 to 172: its middle half is 145 to 163.
const both = () => ({ stack: true, split: true });
const overB = (options, x = 50) => { const ui = load(options); ui.press('a', 118); ui.move(154, x); return ui; };

test('resting 250 ms on the middle of a tab makes a stack, and the rows hold still meanwhile', async () => {
  const ui = overB({ rest: both });
  assert.deepEqual([ui.shown(), ui.lit()], ['_bcd', '']);
  ui.wait(249);
  assert.equal(ui.lit(), '');
  ui.wait(1);
  assert.deepEqual([ui.shown(), ui.lit(), ui.ghost()], ['_bcd', 'b', 'vm-ghost-mini']);
  await ui.release(154);
  assert.deepEqual(ui.log, ['lifted a', 'a stack b', 'ended']);
});

test('released before that, the tab only moves', async () => {
  const ui = overB({ rest: both });
  ui.wait(249);
  await ui.release(154);
  assert.deepEqual(ui.log, ['lifted a', 'ended']); // the gap never left a's place
});

test('a pointer that wanders more than 4 px is not resting', () => {
  const ui = overB({ rest: both });
  ui.wait(200);
  ui.move(158);
  ui.wait(50);
  assert.equal(ui.lit(), 'b');
  const restless = overB({ rest: both });
  restless.wait(200);
  restless.move(159);
  restless.wait(249);
  assert.equal(restless.lit(), '');
  restless.wait(1);
  assert.equal(restless.lit(), 'b');
});

test('held to 900 ms it splits, on the half the pointer is in', async () => {
  const ui = overB({ rest: both });
  ui.wait(250);
  ui.wait(649);
  assert.equal(ui.lit(), 'b');
  ui.wait(1);
  assert.equal(ui.lit(), 'b left');
  ui.move(154, 250);
  assert.equal(ui.lit(), 'b right');
  await ui.release(154, 250);
  assert.deepEqual(ui.log, ['lifted a', 'a right b', 'ended']);
});

test('once armed it holds over the middle 80% of the row, then the rows move again', async () => {
  const ui = overB({ rest: both });
  ui.wait(250);
  ui.move(141);
  assert.equal(ui.lit(), 'b');
  ui.move(168);
  assert.equal(ui.lit(), 'b');
  ui.move(170);
  assert.deepEqual([ui.lit(), ui.shown(), ui.ghost()], ['', 'b_cd', '']);
  await ui.release(170);
  assert.deepEqual(ui.log, ['lifted a', 'a after b', 'ended']);
});

test('near the edge of a row nothing waits', () => {
  const ui = overB({ rest: both });
  ui.move(165);
  assert.equal(ui.shown(), 'b_cd');
});

test('a tab that can only be split waits for the split', () => {
  const ui = overB({ rest: () => ({ stack: false, split: true }) });
  ui.wait(250);
  assert.deepEqual([ui.lit(), ui.shown()], ['', '_bcd']);
  ui.wait(650);
  assert.equal(ui.lit(), 'b left');
});

test('waiting for the split alone, the row lets go like any other', () => {
  const ui = overB({ rest: () => ({ stack: false, split: true }) });
  ui.wait(250);
  ui.move(168); // past the middle half
  assert.deepEqual([ui.shown(), ui.lit()], ['b_cd', '']);
});

test('in a split one above the other, the halves are top and bottom', async () => {
  const ui = overB({ rest: () => ({ stack: true, split: 'column' }) });
  ui.wait(250);
  ui.wait(650);
  ui.move(150, 250);
  assert.equal(ui.lit(), 'b top');
  ui.move(158);
  assert.equal(ui.lit(), 'b bottom');
  await ui.release(158);
  assert.deepEqual(ui.log, ['lifted a', 'a bottom b', 'ended']);
});

test('coming back from the page to a tab, or jumping to one, the row stays under the pointer', () => {
  const back = load({ rest: both });
  back.press('a', 118);
  back.move(154, 600);
  back.move(150); // c, whose middle half is 145 to 163 with no gap open
  assert.equal(back.shown(), 'bc_d');
  back.wait(250);
  assert.equal(back.lit(), 'c');
  const jump = load({ rest: both });
  jump.press('a', 118);
  jump.move(230); // d, with the gap still at the top
  assert.equal(jump.shown(), 'bc_d');
  jump.wait(250);
  assert.equal(jump.lit(), 'd');
});

test('leaving for the page forgets the rest', () => {
  const ui = overB({ rest: both });
  ui.wait(200);
  ui.move(154, 600);
  ui.wait(50);
  ui.move(118);
  assert.equal(ui.lit(), '');
});

test('a list that scrolls under the pointer never arms', () => {
  const ui = load({ rest: both });
  ui.press('a', 118);
  ui.move(154, 600);
  ui.move(118); // in the top edge, on the middle of b
  ui.wait(200);
  let top = 50;
  Object.defineProperty(ui.panel.children[0], 'scrollTop', { get: () => top, set: () => { top -= 1; }, configurable: true });
  ui.scroll();
  ui.wait(50);
  assert.equal(ui.lit(), '');
});

// A page would take the moves and the release from the panel.
test('pages ignore the pointer from the lift until the drag is over and the button is up', async () => {
  const ui = load();
  const ignored = () => ui.html.names.has('vm-dragging');
  ui.press('a', 118);
  assert.equal(ignored(), false);
  ui.move(140);
  assert.equal(ignored(), true);
  await ui.release(200);
  ui.engine.rendered();
  assert.equal(ignored(), false);
  ui.press('a', 118);
  ui.move(140);
  await ui.fire('keydown', { key: 'Escape' });
  await ui.timeUp();
  assert.equal(ignored(), true); // the button is still down
  await ui.release(140);
  assert.equal(ignored(), false);
});

test('a tab that can only be stacked stays at the stack', () => {
  const ui = overB({ rest: () => ({ stack: true, split: false }) });
  ui.wait(250);
  ui.wait(650);
  assert.equal(ui.lit(), 'b');
});

test('a row nothing can be done with makes way at once', () => {
  assert.equal(overB({ rest: () => null }).shown(), 'b_cd');
  assert.equal(overB({ rest: () => ({ stack: false, split: false }) }).shown(), 'b_cd');
});

test('Escape while armed drops nothing and leaves no mark', async () => {
  const ui = overB({ rest: both });
  ui.wait(900);
  await ui.fire('keydown', { key: 'Escape' });
  await ui.timeUp();
  assert.deepEqual([ui.log, ui.lit(), ui.shown()], [['lifted a', 'ended'], '', 'abcd']);
});

test('over the page but on no side the ghost is a card, and a release there drops nothing', async () => {
  const ui = load({ offSide: true });
  ui.press('a', 118);
  ui.move(154, 330); // within the sidebar's reach, but on the page
  assert.deepEqual([ui.ghost(), ui.shown()], ['vm-ghost-card', 'bcd']);
  ui.move(154, 600);
  assert.equal(ui.ghost(), 'vm-ghost-mini');
  ui.move(154, 330);
  await ui.release(154, 330);
  assert.deepEqual(ui.log, ['lifted a', 'ended']);
});

test('the click that ends a drag is swallowed, the next one is not', async () => {
  const ui = load();
  const click = () => { let stopped = false; ui.window.fire('click', { stopPropagation() { stopped = true; } }); return stopped; };
  ui.press('a', 118);
  assert.equal(click(), false); // a plain click
  ui.press('a', 118);
  ui.move(140);
  ui.window.fire('keydown', { key: 'Escape' });
  ui.window.fire('pointerup', {});
  assert.equal(click(), true); // the button comes up over a row after Escape
  await ui.timeUp();
  ui.press('b', 154);
  assert.equal(click(), false);
});

test('over the favorites the ghost turns into a tile at once, and back over the rows', async () => {
  const ui = load({ favorites: true });
  const ghost = () => ui.panel.children.find(n => n.names.has('vm-ghost')).names.has('vm-ghost-tile');
  ui.press('a', 118);
  ui.move(140);
  assert.equal(ghost(), false);
  ui.move(80);
  assert.deepEqual([ghost(), ui.shown()], [true, 'bcd']);
  ui.move(200);
  assert.equal(ghost(), false);
  ui.move(80);
  await ui.release(80);
  assert.deepEqual(ui.log, ['lifted a', 'a to favorites', 'ended']);
});

test('a row that does not accept the drop gets no gap', async () => {
  const ui = load({ accept: () => false });
  ui.press('a', 118);
  ui.move(200);
  await ui.release(200);
  assert.deepEqual(ui.log, ['lifted a', 'ended']);
});

test('only the main button lifts, and not from a row\'s own buttons', () => {
  const ui = load();
  const row = new Node('e'), button = new Node('x');
  button.names.add('vm-act');
  row.append(button);
  ui.panel.append(row);
  ui.engine.source(row, { id: 'e' });
  for (const event of [{ button: 2 }, { target: button }]) {
    row.fire('pointerdown', { clientX: 50, clientY: 118, pointerId: 1, button: 0, isPrimary: true, ...event });
    ui.move(200);
    assert.equal(ui.engine.active(), false);
  }
  row.fire('pointerdown', { clientX: 50, clientY: 118, pointerId: 1, button: 0, isPrimary: true });
  ui.move(200);
  assert.equal(ui.engine.active(), true);
});

test('the icon of a pin that left its page still lifts the row, though it is a button', () => {
  const ui = load();
  const row = new Node('e'), icon = new Node('i'), button = new Node('x');
  icon.names.add('vm-home');
  button.names.add('vm-act');
  icon.append(button);
  row.append(icon);
  ui.panel.append(row);
  ui.engine.source(row, { id: 'e' });
  row.fire('pointerdown', { clientX: 50, clientY: 118, pointerId: 1, button: 0, isPrimary: true, target: button });
  ui.move(200);
  assert.equal(ui.engine.active(), true);
});

test('the box of a stack stays while one of its tabs is dragged in it, and goes when the tab leaves', () => {
  const ui = load({ stack: true });
  ui.press('c', 190);
  ui.move(202);
  assert.deepEqual([ui.shown(), ui.boxed()], ['ab_d', true]);
  ui.move(240);
  assert.deepEqual([ui.shown(), ui.boxed()], ['abd_', true]);
  ui.move(101);
  assert.deepEqual([ui.shown(), ui.boxed()], ['_abd', false]);
});

test('a stack shows its box when a tab from outside would land in it', () => {
  const ui = load({ stack: true });
  ui.press('a', 118);
  ui.move(130);
  assert.equal(ui.boxed(), false);
  ui.move(180);
  ui.move(240); // past the middle of d
  assert.deepEqual([ui.shown(), ui.boxed()], ['bcd_', true]);
  ui.move(240, 500); // over the page
  assert.equal(ui.boxed(), false);
});

test('the box is still there after the drop, until the list is rendered', async () => {
  const ui = load({ stack: true });
  ui.press('c', 190);
  ui.move(202);
  ui.move(240);
  await ui.release(240);
  assert.equal(ui.boxed(), true);
});

test('a drag called off in a stack leaves its box to the pointer', async () => {
  const ui = load({ stack: true });
  ui.press('c', 190);
  ui.move(101);
  await ui.fire('keydown', { key: 'Escape' });
  assert.deepEqual([ui.shown(), ui.boxed()], ['abcd', false]);
});

test('a drag called off while the box of its stack shows takes the box off', async () => {
  const ui = load({ stack: true });
  ui.press('c', 190);
  ui.move(202);
  assert.equal(ui.boxed(), true);
  await ui.fire('keydown', { key: 'Escape' });
  assert.equal(ui.boxed(), false);
});

test('a tab let go where it was, in its stack, keeps the box', async () => {
  const ui = load({ stack: true });
  ui.press('c', 190);
  ui.move(202);
  await ui.release(202);
  assert.deepEqual([ui.shown(), ui.boxed(), ui.log], ['abcd', true, ['lifted c', 'ended']]);
});

test('a tab of a stack let go off the sidebar does not light the stack again', async () => {
  const ui = load({ stack: true, offSide: true });
  ui.press('c', 190);
  ui.move(202);
  ui.move(202, 350);
  assert.equal(ui.boxed(), false);
  await ui.release(202, 350);
  assert.deepEqual([ui.shown(), ui.boxed()], ['abcd', false]);
});

test('a stack shows its box when the drop goes on one of its rows, until the pointer is back at the gap', () => {
  const ui = load({ stack: true, into: true });
  ui.press('a', 118);
  ui.move(130);
  ui.move(190);
  assert.deepEqual([ui.lit(), ui.boxed()], ['c', true]);
  ui.move(118);
  assert.deepEqual([ui.lit(), ui.shown(), ui.boxed()], ['', '_bcd', false]);
});

test('in a nested group both boxes stay, and the outer one alone once the tab leaves the inner one', () => {
  const ui = load({ stack: true });
  const outer = ui.panel.children[0]; // the list, as a folder around the stack
  outer.classList.add('vm-tab-stack');
  ui.press('c', 190);
  ui.move(202);
  assert.deepEqual([ui.boxed(), outer.names.has('vm-hovered')], [true, true]);
  ui.move(101);
  assert.deepEqual([ui.boxed(), outer.names.has('vm-hovered')], [false, true]);
});

// a and b are pins, c and d open tabs: c was lifted from 172 to 208, d from 208 to 244.
test('a tab taken to the pins and back to where it was stays there', async () => {
  for (const [id, from, to] of [['c', 190, 172], ['c', 190, 190], ['c', 190, 208], ['d', 226, 209], ['d', 226, 226], ['d', 226, 244]]) {
    const ui = load({ zones: true });
    ui.press(id, from);
    ui.move(105);
    assert.equal(ui.shown(), id === 'c' ? '_abd' : '_abc');
    ui.move(to);
    assert.equal(ui.shown(), id === 'c' ? 'ab_d' : 'abc_', `${id} at ${to}`);
    await ui.release(to);
    assert.deepEqual([ui.log, ui.shown()], [[`lifted ${id}`, 'ended'], 'abcd'], `${id} at ${to}`);
  }
});

test('a pin taken to the tabs and back to where it was stays there', async () => {
  const ui = load({ zones: true });
  ui.press('b', 154);
  ui.move(240);
  assert.equal(ui.shown(), 'acd_');
  ui.move(150);
  assert.equal(ui.shown(), 'a_cd');
  await ui.release(150);
  assert.deepEqual(ui.log, ['lifted b', 'ended']);
});

test('back where it was, a tab does not wait to stack with the row that moved there', async () => {
  const ui = load({ zones: true, rest: () => ({ stack: true }) });
  ui.press('d', 226);
  ui.move(105);
  ui.move(226);
  ui.wait(300);
  assert.deepEqual([ui.shown(), ui.lit()], ['abc_', '']);
  await ui.release(226);
  assert.deepEqual(ui.log, ['lifted d', 'ended']);
});

test('above where it was, the tab is still pinned', async () => {
  const ui = load({ zones: true });
  ui.press('d', 226);
  ui.move(105);
  ui.move(207);
  await ui.release(207);
  assert.deepEqual(ui.log, ['lifted d', 'd after b', 'ended']);
});

test('a gap that opened over the place it was lifted from keeps the drop', async () => {
  const ui = load({ zones: true });
  ui.press('c', 190);
  ui.move(160); // the lower half of b: the gap opens at 172, where c was
  ui.move(190);
  await ui.release(190);
  assert.deepEqual(ui.log, ['lifted c', 'c after b', 'ended']);
});

test('the place it was lifted from scrolls with the list', async () => {
  const ui = load({ zones: true });
  ui.press('d', 226);
  ui.move(105);
  ui.panel.children[0].scrollTop = 20; // now from 188 to 224
  ui.move(190);
  await ui.release(190);
  assert.deepEqual(ui.log, ['lifted d', 'ended']);
});

test('on its way back a tab may cross other tabs, or the page', async () => {
  for (const way of [[[175]], [[213]], [[200, 500]]]) {
    const ui = load({ zones: true });
    ui.press('d', 226);
    ui.move(105);
    for (const [y, x] of way) ui.move(y, x);
    ui.move(212);
    await ui.release(212);
    assert.deepEqual(ui.log, ['lifted d', 'ended'], `by ${way}`);
  }
});

test('back where it was, a tab then moves among the others as before', async () => {
  const ui = load({ zones: true });
  ui.press('d', 226);
  ui.move(105);
  ui.move(226);
  ui.move(180); // the upper half of c
  assert.equal(ui.shown(), 'ab_c');
  ui.move(212); // c is where d was: the gap stays above its middle
  await ui.release(212);
  assert.deepEqual(ui.log, ['lifted d', 'd before c', 'ended']);
});

test('beside its row, at its height, a tab is back where it was too', async () => {
  const ui = load({ zones: true });
  ui.press('d', 226);
  ui.move(105);
  ui.move(212, 310);
  await ui.release(212, 310);
  assert.deepEqual(ui.log, ['lifted d', 'ended']);
});

test('from its place over the page and back, a tab is still where it was', async () => {
  const ui = load({ zones: true });
  ui.press('c', 190);
  ui.move(105);
  ui.move(205);
  ui.move(205, 500);
  ui.move(205);
  await ui.release(205);
  assert.deepEqual(ui.log, ['lifted c', 'ended']);
});

test('a favorite taken to the pins goes back to its place, which does not scroll with the list', async () => {
  for (const [y, expected] of [[80, ['lifted fav', 'ended']], [140, ['lifted fav', 'fav before b', 'ended']]]) {
    const ui = load({ zones: true, favorites: true });
    ui.panel.children[0].scrollTop = 72;
    ui.press('fav', 80);
    ui.move(240, 20);
    ui.panel.children[0].scrollTop = 0;
    ui.move(y, 20);
    await ui.release(y, 20);
    assert.deepEqual(ui.log, expected, `at ${y}`);
  }
});

test('where the favorites lost a line, the rows that moved up take the drop', async () => {
  const ui = load({ zones: true, favorites: true });
  ui.press('fav', 80);
  ui.move(240, 20);
  ui.tileGrid.bottom = 64;
  ui.move(80, 20);
  await ui.release(80, 20);
  assert.deepEqual(ui.log, ['lifted fav', 'fav before a', 'ended']);
});
