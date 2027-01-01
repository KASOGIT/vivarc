const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const PAGE = { id: 5, url: 'https://page.test/', title: 'Page', active: true };
const ENTRIES = [
  { url: 'https://news.test/today', title: 'Today news', space: 2, at: 3 },
  { url: 'https://docs.test/guide', title: 'Docs guide', space: 0, at: 2 },
];

async function bar(entries = ENTRIES, archived = true) {
  const env = setup();
  env.reply.templateUrls = [];
  env.context.chrome.tabs.query = async () => [PAGE];
  const calls = { restore: [], archiveTab: [] };
  env.context.window.__vm.archive = {
    list: async () => entries.map(e => ({ ...e })),
    restore: async (e) => calls.restore.push(e),
    archiveTab: async (tab) => { calls.archiveTab.push(tab.id); return archived; },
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
  const titles = () => list.children.map(row => part(row, 'vm-cmd-title') && part(row, 'vm-cmd-title').textContent);
  const actionLabels = () => list.children
    .filter(row => part(row, 'vm-cmd-hint') && part(row, 'vm-cmd-hint').textContent === 'Run Action')
    .map(row => part(row, 'vm-cmd-title').textContent);
  const highlighted = () => {
    const row = list.children.find(c => /\bsel\b/.test(c.className));
    return row && part(row, 'vm-cmd-title').textContent;
  };
  const arrowTo = async (label) => {
    for (let i = 0; i < 10 && highlighted() !== label; i++) await press('ArrowDown');
    assert.equal(highlighted(), label, 'could not arrow to the row');
  };
  const chips = () => env.context.nodes.filter(n => n.className === 'vm-cmd-chip').map(n => n.textContent);
  const chipShown = () => {
    const holder = env.context.nodes.find(n => (n.children || []).some(c => c.className === 'vm-cmd-chip'));
    return holder ? holder.children.map(c => c.textContent) : [];
  };
  const empty = () => list.children.filter(c => c.className === 'vm-cmd-empty').map(c => c.textContent);
  const openArchived = async () => {
    await type('archived');
    await arrowTo('View Archived Tabs');
    await press('Enter');
  };
  return { env, input, type, press, arrowTo, titles, actionLabels, chips, chipShown, empty, openArchived, calls, toasts };
}

test('typing "archive" lists Archive Tab and View Archived Tabs', async () => {
  const b = await bar();
  await b.type('archive');
  assert.ok(b.actionLabels().includes('Archive Tab'), `rows: ${b.actionLabels()}`);
  assert.ok(b.actionLabels().includes('View Archived Tabs'), `rows: ${b.actionLabels()}`);
});

test('View Archived Tabs keeps the bar open with an Archived Tabs chip and the entries newest first', async () => {
  const b = await bar();
  await b.openArchived();
  assert.deepEqual(b.chipShown(), ['Archived Tabs']);
  assert.deepEqual(b.titles(), ['Today news', 'Docs guide']);
  assert.equal(b.input.value, '');
});

test('typing in the archived list filters by title or address', async () => {
  const b = await bar();
  await b.openArchived();
  await b.type('docs');
  assert.deepEqual(b.titles(), ['Docs guide']);
  await b.type('news.test');
  assert.deepEqual(b.titles(), ['Today news']);
});

test('Enter on an archived entry restores that entry', async () => {
  const b = await bar();
  await b.openArchived();
  await b.arrowTo('Docs guide');
  await b.press('Enter');
  assert.deepEqual(b.calls.restore, [ENTRIES[1]]);
});

test('Backspace on an empty input leaves the archived list', async () => {
  const b = await bar();
  await b.openArchived();
  await b.press('Backspace');
  assert.deepEqual(b.chipShown(), []);
  assert.ok(!b.titles().includes('Docs guide'));
});

test('an empty archive says so', async () => {
  const b = await bar([]);
  await b.openArchived();
  assert.deepEqual(b.empty(), ['No archived tabs.']);
});

test('Archive Tab archives the page behind the bar and toasts', async () => {
  const b = await bar();
  await b.type('archive');
  await b.arrowTo('Archive Tab');
  await b.press('Enter');
  assert.deepEqual(b.calls.archiveTab, [5]);
  assert.deepEqual(b.toasts, ['Archived Tab']);
});

test('Archive Tab says nothing when you stay on the page', async () => {
  const b = await bar(ENTRIES, false);
  await b.type('archive');
  await b.arrowTo('Archive Tab');
  await b.press('Enter');
  assert.deepEqual(b.toasts, []);
});

test('typing "copy" still lists Copy Current URL, Copy Clean Link and Duplicate Tab', async () => {
  const b = await bar();
  await b.type('copy');
  assert.deepEqual(b.actionLabels(), ['Copy Current URL', 'Copy Clean Link', 'Duplicate Tab']);
});
