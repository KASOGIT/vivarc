const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const PAGE = { id: 5, url: 'https://page.test/', title: 'Page', active: true };
const FOLDERS = [{ id: 'f1', title: 'Work' }, { id: 'f2', title: 'Reading' }];

// Opens the bar over a page, with the sidebar API stubbed. Omit `folders` to leave pinFolders absent.
async function bar({ folders } = {}) {
  const env = setup();
  env.reply.templateUrls = [];
  env.context.chrome.tabs.query = async () => [PAGE];
  env.context.chrome.bookmarks.search = async () => [];
  env.context.chrome.history.search = async () => [];
  const pinned = [];
  if (folders) env.context.window.__vm.pinFolders = () => folders;
  env.context.window.__vm.pinTabTo = async (tab, folderId) => { pinned.push({ tabId: tab.id, folderId }); return true; };
  const input = await loadBar(env.context);
  await flush();
  const toasts = [];
  env.context.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } };
  env.context.window.dispatchEvent = e => { if (e.type === 'vm-toast') toasts.push(e.detail); };
  const list = env.context.nodes.find(n => n.className === 'vm-cmd-list');
  const press = async (key) => {
    await input.events.keydown({ key, preventDefault() {} });
    await flush();
  };
  const type = async (text) => {
    await press(text[text.length - 1]);
    input.value = text;
    await input.events.input();
    await flush();
  };
  const part = (row, cls) => row.children.find(c => c.className === cls);
  const actionLabels = () => list.children
    .filter(row => part(row, 'vm-cmd-hint') && part(row, 'vm-cmd-hint').textContent === 'Run Action')
    .map(row => part(row, 'vm-cmd-title').textContent);
  const labels = () => list.children.map(row => part(row, 'vm-cmd-title') && part(row, 'vm-cmd-title').textContent);
  const highlighted = () => {
    const row = list.children.find(c => /\bsel\b/.test(c.className));
    return row && part(row, 'vm-cmd-title').textContent;
  };
  const arrowTo = async (label) => {
    for (let i = 0; i < 10 && highlighted() !== label; i++) await press('ArrowDown');
    assert.equal(highlighted(), label, 'could not arrow to the row');
  };
  return { press, type, arrowTo, actionLabels, labels, pinned, toasts };
}

test('typing "pin to" offers one Pin to row per pinned folder, in sidebar order', async () => {
  const b = await bar({ folders: FOLDERS });
  await b.type('pin to');
  assert.deepEqual(b.actionLabels(), ['Pin to Work', 'Pin to Reading']);
});

test('typing "pin to rea" narrows to the matching folder', async () => {
  const b = await bar({ folders: FOLDERS });
  await b.type('pin to rea');
  assert.deepEqual(b.actionLabels(), ['Pin to Reading']);
});

test('Enter on "Pin to Reading" pins the page behind the bar into that folder and toasts', async () => {
  const b = await bar({ folders: FOLDERS });
  await b.type('pin to rea');
  await b.arrowTo('Pin to Reading');
  await b.press('Enter');
  assert.deepEqual(b.pinned, [{ tabId: 5, folderId: 'f2' }]);
  assert.deepEqual(b.toasts, ['Pinned to Reading']);
});

test('no pinned folders: no Pin to row', async () => {
  const b = await bar({ folders: [] });
  await b.type('pin to');
  assert.deepEqual(b.labels().filter(l => l && l.startsWith('Pin to ')), []);
});

test('pinFolders absent: no Pin to row', async () => {
  const b = await bar();
  await b.type('pin to');
  assert.deepEqual(b.labels().filter(l => l && l.startsWith('Pin to ')), []);
});

test('typing "pin" keeps the 3 action cap, folder rows right after Add This Tab to Favorites', async () => {
  const b = await bar({ folders: FOLDERS });
  await b.type('pin');
  assert.deepEqual(b.actionLabels(), ['Pin This Tab', 'Add This Tab to Favorites', 'Pin to Work']);
});

test('typing "fold" shows only the folder actions, not the Pin to rows', async () => {
  const b = await bar({ folders: [{ id: 'f1', title: 'Work' }, { id: 'f2', title: 'Reading' }, { id: 'f3', title: 'Docs' }] });
  await b.type('fold');
  assert.deepEqual(b.actionLabels(), ['Collapse All Folders', 'Expand All Folders']);
});

test('typing "new" does not let folder titles starting with New take the action cap', async () => {
  const b = await bar({ folders: [{ id: 'n1', title: 'News' }, { id: 'n2', title: 'New Projects' }] });
  await b.type('new');
  assert.deepEqual(b.labels().filter(l => l && l.startsWith('Pin to ')), []);
  assert.ok(b.labels().includes('New Window'), 'New Window must stay visible');
});

test('typing a folder title ("rea") does not match a Pin to row', async () => {
  const b = await bar({ folders: [{ id: 'f2', title: 'Reading' }] });
  await b.type('rea');
  assert.ok(!b.labels().includes('Pin to Reading'));
});

test('typing "copy" keeps Copy Current URL first and shows no Pin to row for a folder named Copy desk', async () => {
  const b = await bar({ folders: [{ id: 'c1', title: 'Copy desk' }] });
  await b.type('copy');
  assert.equal(b.actionLabels()[0], 'Copy Current URL');
  assert.deepEqual(b.labels().filter(l => l && l.startsWith('Pin to ')), []);
});

test('an empty folder title shows as Untitled and pins into that folder', async () => {
  const b = await bar({ folders: [{ id: 'u1', title: '' }] });
  await b.type('pin to');
  assert.ok(b.actionLabels().includes('Pin to Untitled'));
  await b.arrowTo('Pin to Untitled');
  await b.press('Enter');
  assert.deepEqual(b.pinned, [{ tabId: 5, folderId: 'u1' }]);
  assert.deepEqual(b.toasts, ['Pinned to Untitled']);
});

test('typing "pi" shows Pin to Work among the actions (label prefix)', async () => {
  const b = await bar({ folders: [{ id: 'f1', title: 'Work' }] });
  await b.type('pi');
  assert.ok(b.actionLabels().includes('Pin to Work'));
});
