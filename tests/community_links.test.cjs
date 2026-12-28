const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const REDDIT_URL = 'https://www.reddit.com/r/vivarc/';
const GUIDE_URL = 'file:///Users/x/.vivarc/start/index.html';
const src = (name) => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');
const plain = (value) => JSON.parse(JSON.stringify(value));

// A stand-in for browser APIs the module touches but these tests do not care about: any property is a callable
// that returns another stand-in, iterates as empty and converts to 0. `overrides` are the real behaviors.
function loose(overrides = {}) {
  const cache = new Map();
  const target = function () {};
  const proxy = new Proxy(target, {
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
  return proxy;
}

function element(tag, registry) {
  const own = {
    tag, className: '', textContent: '', id: '', children: [], listeners: {}, offsetWidth: 0, offsetHeight: 0,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    append(...nodes) { own.children.push(...nodes); },
    addEventListener(type, fn) { (own.listeners[type] ||= []).push(fn); },
    click() { (own.listeners.click || []).forEach((fn) => fn({ target: own, preventDefault() {}, stopPropagation() {} })); },
    remove() {},
    contains: () => false,
  };
  registry?.push(own);
  return loose(own);
}

const walk = (node) => [node, ...(node.children || []).flatMap(walk)];

// Loads 10-sidebar.js against a minimal fake Vivaldi window and returns the sidebar's right-click menu.
async function sidebarMenu({ startUrl }) {
  const created = [];
  const everyElement = [];
  const body = element('body', everyElement);
  const container = element('div', everyElement);
  const strip = element('div', everyElement);
  strip.parentElement = container;
  container.querySelector = (selector) => (selector === '.tab-strip' ? strip : null);
  container.children = [strip];
  const document = {
    createElement: (tag) => element(tag, everyElement),
    querySelector: (selector) => (selector.startsWith('#tabs-container') ? container : null),
    addEventListener() {},
    readyState: 'complete',
    body,
  };
  const win = loose({
    __vm: loose({
      config: { startUrl },
      communityUrl: REDDIT_URL,
      ready: Promise.resolve(true),
      store: { get: async (_key, fallback) => fallback, set: async () => {} },
      pins: loose({ sameSite: () => false }),
    }),
    innerWidth: 1000,
    addEventListener() {},
    dispatchEvent() {},
  });
  const chrome = loose({ tabs: loose({ create: (options) => { created.push(options); } }) });
  const context = {
    window: win, document, chrome, vivaldi: loose(), console: { log() {}, warn() {}, error() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, MutationObserver: class { observe() {} }, BroadcastChannel: class { postMessage() {} },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    URL, Set, Map, Promise, JSON, Math, Array, Object, String, Number,
  };
  vm.runInNewContext(src('10-sidebar.js'), context);
  for (let i = 0; i < 20 && !everyElement.some((e) => e.id === 'vm-panel'); i += 1) await new Promise((r) => setImmediate(r));
  const panel = everyElement.find((e) => e.id === 'vm-panel');
  assert.ok(panel, 'the sidebar panel was created');
  panel.listeners.contextmenu[0]({ preventDefault() {}, stopPropagation() {}, clientX: 0, clientY: 0 });
  const items = everyElement.filter((e) => e.className === 'vm-menu-item');
  return { items, labels: items.map((e) => e.textContent), created };
}

test('the bootstrap exposes the Reddit community url to every mod module', () => {
  const win = { __vm: { config: { startUrl: '' }, keys: loose() }, addEventListener() {} };
  vm.runInNewContext(src('05-bootstrap.js'), { window: win, chrome: loose(), vivaldi: loose(), document: loose(), console: { log() {}, warn() {}, error() {} } });
  assert.equal(win.__vm.communityUrl, REDDIT_URL);
});

test('the bootstrap exposes the community url when profile auto-configuration is off', () => {
  const win = { __vm: { config: { startUrl: '', autoConfigureProfiles: false }, keys: loose() }, addEventListener() {} };
  vm.runInNewContext(src('05-bootstrap.js'), { window: win, chrome: loose(), vivaldi: loose(), document: loose(), console: { log() {}, warn() {}, error() {} } });
  assert.equal(win.__vm.communityUrl, REDDIT_URL);
});

test('the sidebar menu lists Vivarc on Reddit right after Vivarc Guide', async () => {
  const { labels } = await sidebarMenu({ startUrl: GUIDE_URL });
  const guide = labels.indexOf('Vivarc Guide');
  assert.notEqual(guide, -1, `Vivarc Guide is in the menu: ${labels.join(' | ')}`);
  assert.equal(labels[guide + 1], 'Vivarc on Reddit', `the item after Vivarc Guide, in: ${labels.join(' | ')}`);
});

test('the sidebar menu lists Vivarc on Reddit right after Vivarc Settings when there is no guide', async () => {
  const { labels } = await sidebarMenu({ startUrl: '' });
  assert.equal(labels.includes('Vivarc Guide'), false);
  const settings = labels.indexOf('Vivarc Settings…');
  assert.notEqual(settings, -1, `Vivarc Settings… is in the menu: ${labels.join(' | ')}`);
  assert.equal(labels[settings + 1], 'Vivarc on Reddit', `the item after Vivarc Settings…, in: ${labels.join(' | ')}`);
});

test('choosing Vivarc on Reddit in the sidebar menu opens the community in a tab', async () => {
  const { items, created } = await sidebarMenu({ startUrl: GUIDE_URL });
  const reddit = items.find((e) => e.textContent === 'Vivarc on Reddit');
  assert.ok(reddit, 'a Vivarc on Reddit menu item');
  reddit.click();
  assert.deepEqual(plain(created), [{ url: REDDIT_URL }]);
});
