const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/js/11-slide.js'), 'utf8');

const WINDOW = 1280, BAR = 300, GAP = 6; // GAP: Vivaldi's margin around the page while the sidebar is hidden

class Node {
  constructor(names = '') { this.names = new Set(names.split(' ').filter(Boolean)); this.style = {}; this.animations = []; this.parent = null; }
  get classList() { return { contains: name => this.names.has(name) }; }
  closest(selector) {
    const wanted = selector.split('.').filter(Boolean);
    for (let node = this; node; node = node.parent) if (wanted.every(name => node.names.has(name))) return node;
    return null;
  }
  getBoundingClientRect() { return this.rect(); }
  get offsetWidth() { return this.rect().width; }
  animate(frames) {
    const animation = { frames, currentTime: 0, cancel: () => { this.animations = this.animations.filter(a => a !== animation); } };
    this.animations.push(animation);
    return animation;
  }
}
const rect = (left, width) => ({ left, width, right: left + width });

function load({ side = 'left', hidden = false, panel = null, on = true, reduced = false } = {}) {
  const browser = new Node(reduced ? 'vm-reduce-motion' : ''), main = new Node(), web = new Node(), bar = new Node(side);
  const state = { hidden, wrapper: null };
  const wrap = () => { state.wrapper = new Node(`auto-hide-wrapper ${side} has-tabbar`); state.wrapper.rect = () => bar.rect(); bar.parent = state.wrapper; };
  if (hidden) wrap();
  browser.rect = main.rect = () => rect(0, WINDOW);
  web.rect = () => (state.hidden ? rect(GAP, WINDOW - 2 * GAP) : side === 'left' ? rect(BAR, WINDOW - BAR - GAP) : rect(GAP, WINDOW - BAR - GAP));
  bar.rect = () => (side === 'left' ? rect(state.hidden ? -BAR - GAP : 0, BAR) : rect(state.hidden ? WINDOW + GAP : WINDOW - BAR, BAR));
  const panels = panel && Object.assign(new Node(panel), { rect: () => rect(panel === 'left' ? 0 : WINDOW - 40, 40) });

  const observers = [], marks = [], timers = new Map();
  let ids = 0;
  const context = vm.createContext({
    document: { querySelector: s => ({ '#browser': browser, '#main': main, '#webview-container': web, '#tabs-tabbar-container': bar,
      [`#main #panels-container.${panel}`]: panels })[s] ?? null },
    MutationObserver: class { constructor(fn) { this.fn = fn; this.targets = new Set(); observers.push(this); } observe(target) { this.targets.add(target); } disconnect() { this.targets.clear(); } },
    setTimeout: fn => { timers.set(++ids, fn); return ids; },
    clearTimeout: id => timers.delete(id),
    window: { __vm: { onMark: fn => { marks.push(fn); fn(browser); }, settings: { get: () => on } } },
  });
  vm.runInContext(source, context);

  const notify = records => observers.filter(o => o.targets.size).forEach(o => o.fn(records));
  return {
    web, bar, observers, state,
    mark: () => marks.forEach(fn => fn(browser)),
    // sharedWrapper: an auto-hidden panel lives in the same wrapper, which stays, no longer shown, when the bar leaves it.
    toggle({ sharedWrapper = false } = {}) {
      const { wrapper } = state;
      state.hidden = !state.hidden;
      if (state.hidden) { wrap(); notify([{ target: main, removedNodes: [new Node('tabbar-wrapper')] }]); return; }
      bar.parent = null;
      if (sharedWrapper) wrapper.names.delete('show');
      notify([sharedWrapper ? { target: wrapper, removedNodes: [new Node('tabbar-wrapper')] } : { target: browser, removedNodes: [wrapper] }]);
    },
    peek() { state.wrapper.names.add('show'); notify([{ target: state.wrapper, type: 'attributes', removedNodes: [] }]); },
    at: ms => web.animations.forEach(a => { a.currentTime = ms; }),
    finish: () => { [...timers.values()].forEach(fn => fn()); timers.clear(); },
    page: () => web.animations.map(a => Array.from(a.frames, f => f.transform ?? f.clipPath)),
  };
}

test('hiding slides the page from beside the sidebar to over it, and leaves nothing behind', () => {
  const ui = load();
  ui.toggle();
  assert.deepEqual(ui.page(), [['translateX(294px)', 'translateX(0px)']]);
  assert.equal(ui.state.wrapper.animations[0].frames[0].translate, '306px'); // back from off screen
  ui.finish();
  assert.deepEqual([ui.web.animations, ui.bar.animations, ui.state.wrapper.animations], [[], [], []]);
});

test('showing keeps the page at full width until the slide is over', () => {
  const ui = load({ hidden: true });
  ui.toggle();
  assert.deepEqual(ui.page(), [['translateX(-294px)', 'translateX(0px)']]);
  assert.equal(ui.web.style.marginRight, '-294px');
  ui.finish();
  assert.equal(ui.web.style.marginRight, '');
});

test('a right sidebar is uncovered in place', () => {
  const ui = load({ side: 'right' });
  ui.toggle();
  assert.deepEqual(ui.page(), [['inset(0px 294px 0px 0px)', 'inset(0px 0px 0px 0px)']]);
});

test('toggling midway turns around from where the page is', () => {
  const ui = load();
  ui.toggle();
  ui.at(100); // 79% of the way over the sidebar
  ui.toggle();
  const [[from, to]] = ui.page();
  assert.equal(Math.round(parseFloat(from.slice(11)) / 294 * 100), -79);
  assert.equal(to, 'translateX(0px)');
});

test('the setting and reduced motion leave the toggle to Vivaldi', () => {
  for (const options of [{ on: false }, { reduced: true }]) {
    const ui = load(options);
    ui.toggle();
    assert.deepEqual(ui.page(), []);
  }
});

test('showing the sidebar while peeking at it does not slide, even when a panel shares its wrapper', () => {
  for (const sharedWrapper of [false, true]) {
    const ui = load({ hidden: true });
    ui.peek();
    ui.toggle({ sharedWrapper });
    assert.deepEqual(ui.page(), [], `sharedWrapper ${sharedWrapper}`);
  }
});

test('peeking while the sidebar is still hiding ends the slide', () => {
  const ui = load();
  ui.toggle();
  ui.peek();
  assert.deepEqual(ui.page(), []);
});

test('a panel docked beside the sidebar turns the slide off, one on the other side does not', () => {
  for (const [panel, slides] of [['left', 0], ['right', 1]]) {
    const ui = load({ panel });
    ui.toggle();
    assert.equal(ui.page().length, slides, `panel ${panel}`);
  }
});

test('a tab bar at the top does not slide', () => {
  const ui = load({ side: 'top' });
  ui.toggle();
  assert.deepEqual(ui.page(), []);
});

test('Vivaldi rewriting its classes adds no observer and does not disturb a slide', () => {
  const ui = load();
  ui.toggle();
  for (let i = 0; i < 20; i++) ui.mark();
  assert.equal(ui.observers.filter(o => o.targets.size).length, 1);
  ui.finish();
  ui.toggle();
  assert.deepEqual(ui.page(), [['translateX(-294px)', 'translateX(0px)']]);
});
