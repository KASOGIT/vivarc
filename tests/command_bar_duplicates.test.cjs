const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const LABEL = 'Close Duplicate Tabs';

async function bar(result) {
  const env = setup();
  env.reply.templateUrls = [];
  const calls = [];
  env.context.window.__vm.closeDuplicateTabs = async () => { calls.push('close'); return result; };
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

for (const word of ['duplicate', 'close', 'same']) {
  test(`typing "${word}" lists Close Duplicate Tabs`, async () => {
    const b = await bar(0);
    await b.type(word);
    assert.ok(b.actionLabels().includes(LABEL), `rows: ${b.actionLabels()}`);
  });
}

for (const [count, message] of [[3, 'Closed 3 duplicate tabs'], [1, 'Closed 1 duplicate tab'], [0, 'No duplicate tabs']]) {
  test(`running it with ${count} to close says "${message}"`, async () => {
    const b = await bar(count);
    await b.type('duplicate');
    await b.arrowTo(LABEL);
    await b.press('Enter');
    assert.deepEqual(b.calls, ['close']);
    assert.deepEqual(b.toasts, [message]);
  });
}
