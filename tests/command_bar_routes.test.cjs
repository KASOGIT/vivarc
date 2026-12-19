const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const PAGE = { id: 5, url: 'https://www.page.test/a', title: 'Page', active: true };
const RULES = [
  { contains: 'github.com/acme', spaceName: 'Work' },
  { contains: 'figma.com', spaceName: 'Design' },
];

async function bar({ page = PAGE, rules = RULES } = {}) {
  const env = setup();
  env.reply.templateUrls = [];
  env.context.chrome.tabs.query = async () => [page];
  const calls = { addHere: [], removeRule: [] };
  env.context.window.__vm.routes = {
    siteOf: (url) => (/^https?:/.test(url) ? new URL(url).hostname.replace(/^www\./, '') : null),
    list: async () => rules.map(r => ({ ...r })),
    addHere: async (tab) => { calls.addHere.push(tab.id); return { contains: 'page.test', name: 'Work' }; },
    removeRule: async (rule) => { calls.removeRule.push(rule.contains); },
  };
  const input = await loadBar(env.context);
  await flush();
  const toasts = [];
  env.context.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } };
  env.context.window.dispatchEvent = e => { if (e.type === 'vm-toast') toasts.push(e.detail); };
  const list = env.context.nodes.find(n => n.className === 'vm-cmd-list');
  const press = async (key) => { await input.events.keydown({ key, preventDefault() {} }); await flush(); };
  const type = async (text) => {
    await press(text[text.length - 1]);
    input.value = text;
    await input.events.input();
    await flush();
  };
  const part = (row, cls) => row.children.find(c => c.className === cls);
  const rows = () => list.children.filter(row => part(row, 'vm-cmd-title')).map(row => part(row, 'vm-cmd-title').textContent);
  const actionLabels = () => list.children
    .filter(row => part(row, 'vm-cmd-hint') && part(row, 'vm-cmd-hint').textContent === 'Run Action')
    .map(row => part(row, 'vm-cmd-title').textContent);
  const enterLabel = (row) => env.context.window.__vm.commandBar.footerHints(row, 'mac')[0].label;
  const highlighted = () => {
    const row = list.children.find(c => /\bsel\b/.test(c.className));
    return row && part(row, 'vm-cmd-title').textContent;
  };
  const arrowTo = async (label) => {
    for (let i = 0; i < 10 && highlighted() !== label; i++) await press('ArrowDown');
    assert.equal(highlighted(), label, 'could not arrow to the row');
  };
  const chips = () => env.context.nodes.filter(n => n.className === 'vm-cmd-chip').map(n => n.textContent);
  const empty = () => list.children.filter(c => c.className === 'vm-cmd-empty').map(c => c.textContent);
  const openRules = async () => {
    await type('rules');
    await arrowTo('Link Rules');
    await press('Enter');
  };
  return { enterLabel, type, press, arrowTo, rows, actionLabels, highlighted, chips, empty, openRules, calls, toasts };
}

test('Always Open This Site Here adds a rule for the tab and says where its links go', async () => {
  const b = await bar();
  await b.type('always');
  await b.arrowTo('Always Open This Site Here');
  await b.press('Enter');
  assert.deepEqual(b.calls.addHere, [5]);
  assert.deepEqual(b.toasts, ['Links to page.test now open in Work']);
});

test('a page that is not a web site is not offered a rule', async () => {
  const b = await bar({ page: { id: 6, url: 'chrome://settings', title: 'Settings', active: true } });
  await b.type('always');
  assert.ok(!b.actionLabels().includes('Always Open This Site Here'), `rows: ${b.actionLabels()}`);
});

test('Link Rules lists each rule with the space it opens in, and Enter removes one', async () => {
  const b = await bar();
  await b.openRules();
  assert.ok(b.chips().includes('Link Rules'), `chips: ${b.chips()}`);
  assert.deepEqual(b.rows(), ['github.com/acme → Work', 'figma.com → Design']);
  assert.equal(b.enterLabel({ type: 'route' }), 'Remove');
  await b.arrowTo('figma.com → Design');
  await b.press('Enter');
  assert.deepEqual(b.calls.removeRule, ['figma.com']);
  assert.deepEqual(b.toasts, ['Removed the link rule for figma.com']);
});

test('typing in Link Rules filters by site or space', async () => {
  const b = await bar();
  await b.openRules();
  await b.type('design');
  assert.deepEqual(b.rows(), ['figma.com → Design']);
});

test('with no rules Link Rules says how to add one', async () => {
  const b = await bar({ rules: [] });
  await b.openRules();
  assert.deepEqual(b.empty(), ['No link rules. Run Always Open This Site Here on a page to add one.']);
});
