const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');

const plain = value => JSON.parse(JSON.stringify(value));
const walk = (node) => [node, ...node.children.flatMap(walk)];
const names = (node) => String(node.className).split(/\s+/).filter(Boolean);
const hasClass = (node, name) => names(node).includes(name);
// .class, [attribute], tag, tag:checked or tag:not([type=radio])
const matches = (node, selector) => {
  if (selector.startsWith('.')) return hasClass(node, selector.slice(1));
  if (selector.startsWith('[')) return selector.slice(1, -1) in node.attributes;
  const [, tag, rest] = /^([a-z]+)(.*)$/.exec(selector);
  if (!['', ':checked', ':not([type=radio])'].includes(rest)) throw new Error(`the fake DOM does not know ${selector}`);
  return node.tag === tag && (rest === ':checked' ? node.checked : rest ? node.type !== 'radio' : true);
};

// The settings are the real ones of 01-settings.js; saving them is replaced by a plain object.
function load({ version, startUrl, saved = {}, peekInstalled } = {}) {
  const config = { peekInstalled };
  if (version !== undefined) config.version = version;
  if (startUrl !== undefined) config.startUrl = startUrl;
  let focused = null;
  const scrolled = [];
  const element = (tag) => {
    const e = {
      tag, className: '', textContent: '', value: '', hidden: false, checked: false, children: [], listeners: {}, attributes: {}, dataset: {}, style: { setProperty() {} },
      classList: {
        add: (...add) => { e.className = [...new Set([...names(e), ...add])].join(' '); },
        toggle: (name, on) => { e.className = [...names(e).filter(n => n !== name), ...(on ? [name] : [])].join(' '); },
      },
      append: (...nodes) => { nodes.forEach((n) => { n.parent = e; }); e.children.push(...nodes); },
      // As in a browser, the focus is lost with the element that holds it.
      replaceChildren: (...nodes) => { if (walk(e).slice(1).includes(focused)) focused = null; e.children = []; e.append(...nodes); },
      setAttribute: (name, value) => { e.attributes[name] = String(value); },
      removeAttribute: (name) => { delete e.attributes[name]; },
      addEventListener: (type, fn) => { (e.listeners[type] ||= []).push(fn); },
      querySelectorAll: (selector) => walk(e).slice(1).filter(n => selector.split(',').some(s => matches(n, s.trim()))),
      querySelector: (selector) => e.querySelectorAll(selector)[0] ?? null,
      checkVisibility: () => { for (let n = e; n; n = n.parent) if (n.hidden) return false; return true; },
      focus: () => { focused = e; },
      scrollIntoView: () => { scrolled.push(e); },
      // Bubbles, and says whether the default was prevented.
      fire: (type, event = {}) => {
        const sent = { target: e, prevented: false, preventDefault() { sent.prevented = true; }, stopPropagation() {}, ...event };
        for (let n = e; n; n = n.parent) (n.listeners[type] || []).forEach((fn) => fn(sent));
        return sent.prevented;
      },
      click: () => e.fire('click'),
    };
    return e;
  };
  const body = element('body');
  const created = [], left = [], shortcuts = [], changes = new Set(), listeners = {};
  const window = {
    __vm: {
      config,
      platform: 'mac',
      keyLabel: key => ({ alt: 'Option', shift: 'Shift' })[key],
      communityUrl: 'https://www.reddit.com/r/vivarc/',
      cssLoaded: true,
      onShortcut: (fn) => { shortcuts.push(fn); },
      leave: (node) => { left.push(node); },
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const document = { createElement: element, querySelector: () => null, body };
  const chrome = { tabs: { create: (options) => { created.push(options); } } };
  const context = vm.createContext({ window, document, chrome });
  vm.runInContext(read('01-settings.js'), context);
  const { settings } = window.__vm;
  const values = () => settings.resolve(settings.SCHEMA, config, saved);
  const change = (next) => { saved = next; [...changes].forEach((fn) => fn(values())); };
  Object.assign(settings, {
    get: key => values()[key], all: values, set: (key, value) => change({ ...saved, [key]: value }), reset: () => change({}),
    onChange: (fn) => { changes.add(fn); return () => changes.delete(fn); },
  });
  vm.runInContext(read('45-settings.js'), context);

  const all = (name) => walk(body).filter(n => hasClass(n, name));
  const text = (node, name) => walk(node).find(n => hasClass(n, name))?.textContent;
  const one = (nodes, what) => { assert.equal(nodes.length, 1, `${what} is in the window`); return nodes[0]; };
  const search = () => one(all('vm-set-search'), 'the search field');
  return {
    window, left, body, created, settings, search, all, scrolled,
    saved: () => plain(saved),
    watching: () => changes.size,
    focused: () => focused,
    panel: window.__vm.settingsPanel,
    open: () => listeners['vm-open-settings'](),
    esc: () => shortcuts.forEach(fn => fn('esc')),
    panes: () => all('vm-set-pane').map(n => text(n, 'vm-set-pane-name')),
    go: (pane) => one(all('vm-set-pane').filter(n => text(n, 'vm-set-pane-name') === pane), pane).click(),
    shown: () => all('vm-set-title')[0].textContent,
    headings: () => all('vm-set-section-title').map(n => n.textContent),
    row: (label) => all('vm-set-row').find(n => text(n, 'vm-set-label') === label),
    type: (query) => { search().value = query; search().fire('input'); },
    key: (key, on = search(), more = {}) => on.fire('keydown', { key, ...more }),
    results: () => all('vm-set-result').map(n => [text(n, 'vm-set-result-name'), text(n, 'vm-set-result-place')].join(' | ')),
    picked: () => all('vm-set-result').filter(n => hasClass(n, 'sel')).map(n => text(n, 'vm-set-result-name')),
  };
}

test('the version link points to the release notes of that version', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(load().panel.versionLink('0.1.36'))), {
    label: 'Vivarc 0.1.36',
    url: 'https://github.com/KASOGIT/vivarc/releases/tag/v0.1.36',
  });
});

test('there is no version link when the version is unknown', () => {
  assert.equal(load().panel.versionLink(undefined), null);
});

test('there is no version link when the version is empty', () => {
  assert.equal(load().panel.versionLink(''), null);
});

test('there is no version link when the version is not numeric', () => {
  assert.equal(load().panel.versionLink('dev'), null);
});

const GUIDE_URL = 'file:///Users/x/.vivarc/start/index.html';

test('the guide link points to the start page', () => {
  const { panel } = load();
  assert.equal(typeof panel.guideLink, 'function');
  assert.deepEqual(JSON.parse(JSON.stringify(panel.guideLink(GUIDE_URL))), {
    label: 'Vivarc Guide',
    url: GUIDE_URL,
  });
});

test('there is no guide link when the start page is unknown', () => {
  const { panel } = load();
  assert.equal(typeof panel.guideLink, 'function');
  assert.equal(panel.guideLink(undefined), null);
});

test('there is no guide link when the start page is empty', () => {
  const { panel } = load();
  assert.equal(typeof panel.guideLink, 'function');
  assert.equal(panel.guideLink(''), null);
});

test('the window opens on Appearance, with one pane per section and About last', () => {
  const ui = load({ peekInstalled: true });
  ui.open();
  assert.deepEqual(ui.panes(), ['Appearance', 'Sidebar', 'Tabs', 'Link preview', 'General', 'About']);
  assert.equal(ui.shown(), 'Appearance');
  assert.deepEqual(ui.headings(), ['Colour', 'Shape and motion']);
});

test('there is no Link preview pane without Peek', () => {
  const ui = load();
  ui.open();
  assert.deepEqual(ui.panes(), ['Appearance', 'Sidebar', 'Tabs', 'General', 'About']);
});

test('a pane shows its own settings and is marked as the current one', () => {
  const ui = load();
  ui.open();
  ui.go('Tabs');
  assert.equal(ui.shown(), 'Tabs');
  assert.deepEqual(ui.headings(), ['Archive', 'Closing']);
  assert.equal(ui.row('Density'), undefined);
  assert.deepEqual(ui.all('vm-set-pane').map(n => n.attributes['aria-current'] ?? ''), ['', '', 'page', '', '']);
});

test('a setting that depends on another comes and goes with it', () => {
  const ui = load();
  ui.open();
  assert.equal(ui.row('Glass opacity').hidden, true);
  const glass = ui.row('Liquid glass').querySelector('input');
  glass.checked = true;
  glass.fire('change');
  assert.deepEqual([ui.saved(), ui.row('Glass opacity').hidden], [{ glass: true }, false]);
});

test('a choice shows all its options with the saved one checked, and saves the one picked', () => {
  const ui = load({ saved: { density: 'comfortable' }, peekInstalled: true });
  ui.open();
  const options = (label) => walk(ui.row(label)).filter(n => n.tag === 'input');
  assert.deepEqual(options('Density').map(n => [n.value, n.checked]), [['compact', false], ['default', false], ['comfortable', true]]);
  const compact = options('Density')[0];
  compact.checked = true;
  compact.fire('change');
  assert.deepEqual(ui.saved(), { density: 'compact' });
  ui.go('Link preview');
  assert.deepEqual(walk(ui.row('Shortcut')).filter(n => n.tag === 'span' && n.textContent).map(n => n.textContent), ['Option+click', 'Shift+click', 'Off']);
});

test('a slash goes to the search, except while typing in it', () => {
  const ui = load();
  ui.open();
  assert.notEqual(ui.focused(), ui.search());
  assert.equal(ui.key('/', ui.row('Density')), true);
  assert.equal(ui.focused(), ui.search());
  assert.equal(ui.key('/'), false);
});

test('results take the place of the panes and say where each setting is', () => {
  const ui = load();
  ui.open();
  ui.type('close');
  assert.deepEqual(ui.panes(), []);
  assert.deepEqual(ui.results(), ['Back closes opened tabs | Tabs › Closing', 'Close navigated pinned tabs | Tabs › Closing', 'Archive inactive tabs | Tabs › Archive']);
  ui.type('');
  assert.deepEqual([ui.results(), ui.panes().length], [[], 5]);
});

test('a search that finds nothing says so', () => {
  const ui = load();
  ui.open();
  ui.type('zebra');
  assert.deepEqual([ui.results(), ui.all('vm-set-none').map(n => n.textContent)], [[], ['No settings found']]);
  assert.doesNotThrow(() => ui.key('Enter'));
});

test('the arrows pick a result, and Enter opens its pane on that row', () => {
  const ui = load();
  ui.open();
  ui.type('close');
  assert.deepEqual(ui.picked(), ['Back closes opened tabs']);
  ui.key('ArrowUp'); // already on the first
  ui.key('ArrowDown');
  assert.deepEqual(ui.picked(), ['Close navigated pinned tabs']);
  ui.key('Enter');
  const row = ui.row('Close navigated pinned tabs');
  assert.equal(ui.shown(), 'Tabs');
  assert.deepEqual(ui.all('vm-set-flash'), [row]);
  assert.equal(ui.scrolled.at(-1), row);
  assert.equal(ui.focused(), row.querySelector('input'));
});

// What Chromium sends for a key the input method handles: keyCode 229, and isComposing from the second key on.
test('Enter and the arrows belong to the input method while it composes', () => {
  for (const composition of [{ isComposing: true, keyCode: 229 }, { isComposing: false, keyCode: 229 }]) {
    const ui = load();
    ui.open();
    ui.type('close');
    for (const key of ['ArrowDown', 'Enter']) assert.equal(ui.key(key, ui.search(), composition), false, `${key} is left to the input method`);
    assert.deepEqual(ui.picked(), ['Back closes opened tabs']);
    assert.deepEqual([ui.shown(), ui.all('vm-set-flash')], ['Appearance', []]);
    ui.key('Enter', ui.search(), { isComposing: false, keyCode: 13 });
    assert.deepEqual([ui.shown(), ui.all('vm-set-flash')], ['Tabs', [ui.row('Back closes opened tabs')]]);
  }
});

test('clicking a result opens it too', () => {
  const ui = load();
  ui.open();
  ui.type('density');
  ui.all('vm-set-result')[0].click();
  assert.deepEqual(ui.all('vm-set-flash'), [ui.row('Density')]);
});

test('a result on a choice focuses the option in use', () => {
  const ui = load({ saved: { corners: 'round' } });
  ui.open();
  ui.type('corners');
  ui.key('Enter');
  assert.equal(ui.focused().value, 'round');
});

test('opening the window gives it the focus, and picking a pane keeps it on that pane', () => {
  const ui = load();
  ui.open();
  assert.equal(ui.focused(), ui.all('vm-set-card')[0]);
  ui.go('Tabs');
  assert.equal(ui.focused(), ui.all('vm-set-pane').find(n => n.attributes['aria-current']));
});

test('a result with a button focuses its row, so that holding Enter does not press the button', () => {
  const ui = load({ saved: { density: 'compact' } });
  ui.open();
  ui.type('reset');
  ui.key('Enter');
  assert.equal(ui.focused(), ui.row('Reset to defaults'));
});

test('the controls follow a change made in another window', () => {
  const ui = load();
  ui.open();
  ui.settings.set('glass', true);
  ui.settings.set('glassOpacity', 80);
  ui.settings.set('density', 'compact');
  const slider = ui.row('Glass opacity').querySelector('input');
  assert.equal(ui.row('Liquid glass').querySelector('input').checked, true);
  assert.deepEqual([slider.value, walk(ui.row('Glass opacity')).find(n => hasClass(n, 'vm-set-value')).textContent], ['80', '80%']);
  assert.deepEqual(walk(ui.row('Density')).filter(n => n.tag === 'input').map(n => n.checked), [true, false, false]);
});

test('moving a slider saves its value and shows it', () => {
  const ui = load({ saved: { glass: true } });
  ui.open();
  const slider = ui.row('Glass opacity').querySelector('input');
  slider.value = '30';
  slider.fire('input');
  assert.deepEqual(ui.saved(), { glass: true, glassOpacity: 30 });
  assert.equal(walk(ui.row('Glass opacity')).find(n => hasClass(n, 'vm-set-value')).textContent, '30%');
});

test('going through the panes and closing leaves nothing listening', () => {
  const ui = load();
  ui.open();
  const atFirst = ui.watching();
  ui.go('Tabs');
  ui.go('Appearance');
  assert.equal(ui.watching(), atFirst);
  ui.esc();
  assert.equal(ui.watching(), 0);
});

test('a pane opens at its top', () => {
  const ui = load();
  ui.open();
  ui.all('vm-set-body')[0].scrollTop = 120;
  ui.go('Tabs');
  assert.equal(ui.all('vm-set-body')[0].scrollTop, 0);
});

test('a click outside closes the window, one inside does not', () => {
  const ui = load();
  ui.open();
  ui.all('vm-set-card')[0].fire('mousedown');
  assert.equal(ui.settings.isOpen(), true);
  ui.body.children[0].fire('mousedown');
  assert.equal(ui.settings.isOpen(), false);
});

test('Tab stays in the window: past the last control it goes to the first, and back', () => {
  const ui = load();
  ui.open();
  const first = ui.search();
  const last = walk(ui.row('Motion')).find(n => n.tag === 'input' && n.checked);
  const tab = (from, shiftKey) => { const prevented = from.fire('keydown', { key: 'Tab', shiftKey }); return [prevented, prevented && ui.focused()]; };
  assert.deepEqual(tab(last, false), [true, first]);
  assert.deepEqual(tab(first, true), [true, last]);
  assert.deepEqual(tab(ui.all('vm-set-card')[0], true), [true, last]); // as the window opens
  assert.deepEqual([tab(first, false), tab(last, true)], [[false, false], [false, false]]);
});

test('a hidden setting is not the last control of the window', () => {
  const ui = load();
  ui.open();
  ui.go('Tabs');
  ui.settings.set('archive', false);
  const last = ui.row('Close navigated pinned tabs').querySelector('input');
  assert.equal(last.fire('keydown', { key: 'Tab' }), true);
  assert.equal(ui.focused(), ui.search());
});

test('a result goes when its setting is hidden', () => {
  const ui = load({ saved: { glass: true } });
  ui.open();
  ui.type('opacity');
  assert.deepEqual(ui.results(), ['Glass opacity | Appearance › Colour']);
  ui.settings.set('glass', false);
  assert.deepEqual(ui.results(), []);
});

test('Escape clears the search, then closes the window', () => {
  const ui = load();
  ui.open();
  ui.type('density');
  ui.esc();
  assert.deepEqual([ui.settings.isOpen(), ui.search().value, ui.panes().length], [true, '', 5]);
  const overlay = ui.body.children[0];
  ui.esc();
  assert.deepEqual([ui.settings.isOpen(), ui.left], [false, [overlay]]);
});

const REDDIT_URL = 'https://www.reddit.com/r/vivarc/';
const about = (options) => {
  const ui = load(options);
  ui.open();
  ui.go('About');
  return ui;
};
const labels = (ui) => ui.all('vm-set-label').map(n => n.textContent);

test('About lists the version, the guide, Reddit and the reset', () => {
  assert.deepEqual(labels(about({ version: '0.1.36', startUrl: GUIDE_URL })), ['Vivarc 0.1.36', 'Vivarc Guide', 'Vivarc on Reddit', 'Reset to defaults']);
});

test('About leaves out the version and the guide when they are unknown', () => {
  assert.deepEqual(labels(about({ startUrl: '' })), ['Vivarc on Reddit', 'Reset to defaults']);
});

for (const [label, url] of [['Vivarc 0.1.36', 'https://github.com/KASOGIT/vivarc/releases/tag/v0.1.36'], ['Vivarc Guide', GUIDE_URL], ['Vivarc on Reddit', REDDIT_URL]]) {
  test(`${label} opens in a tab and closes the window, which would hide it`, () => {
    const ui = about({ version: '0.1.36', startUrl: GUIDE_URL });
    const overlay = ui.body.children[0];
    ui.row(label).querySelector('button').click();
    assert.deepEqual(plain(ui.created), [{ url }]);
    assert.deepEqual([ui.settings.isOpen(), ui.left], [false, [overlay]]);
  });
}

test('Reset to defaults forgets what was saved and keeps the window open', () => {
  const ui = about({ saved: { density: 'compact', glass: true } });
  ui.row('Reset to defaults').querySelector('button').click();
  assert.deepEqual([ui.saved(), ui.settings.isOpen()], [{}, true]);
});

test('the search finds what is in About', () => {
  const ui = load();
  ui.open();
  ui.type('reset');
  assert.deepEqual(ui.results(), ['Reset to defaults | About › This profile']);
});

const attr = (node, name) => node.attributes[name];
const spoken = (app) => app.all('vm-set-status')[0]?.textContent;
const pointed = (app) => app.all('vm-set-result').find(n => n.id && n.id === attr(app.search(), 'aria-activedescendant'));

test('a screen reader hears how many settings the search finds', () => {
  const app = load();
  app.open();
  assert.equal(attr(app.all('vm-set-status')[0] ?? { attributes: {} }, 'role'), 'status');
  assert.equal(spoken(app), '');
  app.type('sidebar');
  assert.equal(app.results().length > 1, true);
  assert.equal(spoken(app), `${app.results().length} settings found`);
  app.type('archive');
  assert.equal(app.results().length, 1);
  assert.equal(spoken(app), '1 setting found');
  app.type('zzz');
  assert.equal(spoken(app), 'No settings found');
  app.type('');
  assert.equal(spoken(app), '');
});

test('the search field points a screen reader to the picked result', () => {
  const app = load();
  app.open();
  assert.equal(attr(app.search(), 'role'), 'combobox');
  app.type('sidebar');
  const list = app.all('vm-set-nav')[0];
  assert.equal(attr(list, 'role'), 'listbox');
  assert.equal(attr(app.search(), 'aria-controls'), list.id);
  assert.equal(attr(app.search(), 'aria-expanded'), 'true');
  const options = app.all('vm-set-result');
  assert.deepEqual(options.map(n => attr(n, 'role')), options.map(() => 'option'));
  assert.equal(new Set(options.map(n => n.id)).size, options.length);
  assert.deepEqual(options.map(n => n.tabIndex), options.map(() => -1), 'Tab does not leave the field for a result');
  for (const [key, index] of [[null, 0], ['ArrowDown', 1], ['ArrowUp', 0]]) {
    if (key) app.key(key);
    assert.equal(pointed(app), app.all('vm-set-result')[index]);
    assert.deepEqual(app.all('vm-set-result').map(n => attr(n, 'aria-selected')), options.map((_, i) => String(i === index)));
  }
});

test('with nothing found or nothing typed, the search field points to no result', () => {
  const app = load();
  app.open();
  for (const query of ['', 'zzz', 'sidebar', '']) {
    app.type(query);
    const found = app.results().length > 0;
    assert.equal(attr(app.search(), 'aria-expanded'), String(found), query);
    assert.equal('aria-activedescendant' in app.search().attributes, found, query);
    assert.equal(attr(app.all('vm-set-nav')[0], 'role'), found ? 'listbox' : undefined, query);
    assert.equal('aria-label' in app.all('vm-set-nav')[0].attributes, found, query);
  }
});
