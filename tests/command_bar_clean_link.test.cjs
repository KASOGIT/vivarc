const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const LABEL = 'Copy Clean Link';
const PAGE = { id: 5, url: 'https://page.test/a?utm_source=x&id=1', title: 'Page', active: true };

async function bar() {
  const env = setup();
  env.reply.templateUrls = [];
  env.context.chrome.tabs.query = async () => [PAGE];
  const copied = [];
  env.context.window.__vm.copyText = text => copied.push(text);
  env.context.window.__vm.cleanUrl = url => (url === PAGE.url ? 'https://page.test/a?id=1' : 'unexpected');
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
  return { type, press, arrowTo, actionLabels, copied, toasts };
}

test('typing "clean" lists Copy Clean Link', async () => {
  const b = await bar();
  await b.type('clean');
  assert.ok(b.actionLabels().includes(LABEL), `rows: ${b.actionLabels()}`);
});

test('typing "tracker" lists Copy Clean Link', async () => {
  const b = await bar();
  await b.type('tracker');
  assert.ok(b.actionLabels().includes(LABEL), `rows: ${b.actionLabels()}`);
});

test('typing "copy" lists Copy Current URL, Copy Clean Link and still Duplicate Tab', async () => {
  const b = await bar();
  await b.type('copy');
  assert.deepEqual(b.actionLabels(), ['Copy Current URL', LABEL, 'Duplicate Tab']);
});

test('running it copies the cleaned URL of the page behind the bar and toasts', async () => {
  const b = await bar();
  await b.type('clean');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.copied, ['https://page.test/a?id=1']);
  assert.deepEqual(b.toasts, ['Copied Clean Link']);
});
