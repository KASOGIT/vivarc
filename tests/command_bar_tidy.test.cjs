const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const LABEL = 'Tidy Tabs';

async function bar(result) {
  const env = setup();
  env.reply.templateUrls = [];
  const calls = [];
  env.context.window.__vm.tidyTabs = async () => { calls.push('tidy'); return result; };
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
  return { type, press, arrowTo, actionLabels, calls, toasts };
}

for (const word of ['tidy', 'organize', 'group']) {
  test(`typing "${word}" lists Tidy Tabs`, async () => {
    const b = await bar({ tabs: 0, stacks: 0 });
    await b.type(word);
    assert.ok(b.actionLabels().includes(LABEL), `rows: ${b.actionLabels()}`);
  });
}

test('running it tidies and toasts how many tabs went into how many stacks', async () => {
  const b = await bar({ tabs: 5, stacks: 2 });
  await b.type('tidy');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.calls, ['tidy']);
  assert.deepEqual(b.toasts, ['Tidied 5 tabs into 2 stacks']);
});

test('one stack reads in the singular', async () => {
  const b = await bar({ tabs: 2, stacks: 1 });
  await b.type('tidy');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Tidied 2 tabs into 1 stack']);
});

test('with nothing to group it says so', async () => {
  const b = await bar({ tabs: 0, stacks: 0 });
  await b.type('tidy');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.toasts, ['Nothing to tidy']);
});
