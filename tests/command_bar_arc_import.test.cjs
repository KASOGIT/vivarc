const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const PAGE = { id: 5, url: 'https://page.test/', title: 'Page', active: true };

async function bar({ seed = true, result = { spaces: 2 } } = {}) {
  const env = setup();
  env.reply.templateUrls = [];
  env.context.chrome.tabs.query = async () => [PAGE];
  if (seed) env.context.window.__vmArcImport = { version: 1, spaces: [] };
  const runs = [];
  env.context.window.__vm.arcImport = { run: async () => { runs.push(1); return result; } };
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
  return { type, press, arrowTo, actionLabels, runs, toasts };
}

test('typing "import" lists Import from Arc when an import was bundled', async () => {
  const b = await bar();
  await b.type('import');
  assert.ok(b.actionLabels().includes('Import from Arc'), `rows: ${b.actionLabels()}`);
});

test('without a bundled import the action is hidden', async () => {
  const b = await bar({ seed: false });
  await b.type('import');
  assert.ok(!b.actionLabels().includes('Import from Arc'), `rows: ${b.actionLabels()}`);
});

test('running it imports and says how many spaces came in', async () => {
  const b = await bar();
  await b.type('import');
  await b.arrowTo('Import from Arc');
  await b.press('Enter');
  assert.equal(b.runs.length, 1);
  assert.deepEqual(b.toasts, ['Imported 2 Arc spaces. A workspace with the same name shows each one.']);
});

test('one space reads in the singular', async () => {
  const b = await bar({ result: { spaces: 1 } });
  await b.type('import');
  await b.arrowTo('Import from Arc');
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Imported 1 Arc space. A workspace with the same name shows it.']);
});

test('nothing new to import says so', async () => {
  const b = await bar({ result: { spaces: 0 } });
  await b.type('import');
  await b.arrowTo('Import from Arc');
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Arc spaces already imported']);
});

test('a failed space says so and asks to try again', async () => {
  const b = await bar({ result: { spaces: 1, failed: 1 } });
  await b.type('import');
  await b.arrowTo('Import from Arc');
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Could not import 1 Arc space (1 imported). Try again.']);
});

test('typing "copy" still lists Copy Current URL, Copy Clean Link and Duplicate Tab', async () => {
  const b = await bar();
  await b.type('copy');
  assert.deepEqual(b.actionLabels(), ['Copy Current URL', 'Copy Clean Link', 'Duplicate Tab']);
});

test('Arc link rules added on their own are counted', async () => {
  const b = await bar({ result: { spaces: 0, failed: 0, routes: 2 } });
  await b.type('import');
  await b.arrowTo('Import from Arc');
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Added 2 Arc link rules.']);
});

test('spaces and one link rule are both counted', async () => {
  const b = await bar({ result: { spaces: 1, failed: 0, routes: 1 } });
  await b.type('import');
  await b.arrowTo('Import from Arc');
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Imported 1 Arc space. A workspace with the same name shows it. Added 1 Arc link rule.']);
});
