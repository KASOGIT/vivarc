const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const LABEL = 'Vivarc on Reddit';
const COMMUNITY_URL = 'https://www.reddit.com/r/vivarc/';

async function bar({ startUrl = '' } = {}) {
  const env = setup();
  env.reply.templateUrls = [];
  const input = await loadBar(env.context);
  env.context.window.__vm.communityUrl = COMMUNITY_URL;
  env.context.window.__vm.config.startUrl = startUrl;
  await flush();
  const list = env.context.nodes.find(n => n.className === 'vm-cmd-list');
  const press = async (key) => { await input.events.keydown({ key, preventDefault() {} }); await flush(); };
  const type = async (text) => {
    await press(text[text.length - 1]);
    input.value = text;
    await input.events.input();
    await flush();
  };
  const titles = () => list.children.map(r => r.children.find(c => c.className === 'vm-cmd-title')?.textContent);
  const highlighted = () => {
    const row = list.children.find(c => /\bsel\b/.test(c.className));
    return row && row.children.find(c => c.className === 'vm-cmd-title').textContent;
  };
  const arrowTo = async (label) => {
    for (let i = 0; i < 10 && highlighted() !== label; i++) await press('ArrowDown');
    assert.equal(highlighted(), label, 'could not arrow to the row');
  };
  return { ...env, press, type, titles, arrowTo };
}

test('typing reddit lists the Vivarc on Reddit action', async () => {
  const b = await bar();
  await b.type('reddit');
  assert.ok(b.titles().includes(LABEL), `rows: ${b.titles()}`);
});

test('typing community lists the Vivarc on Reddit action', async () => {
  const b = await bar();
  await b.type('community');
  assert.ok(b.titles().includes(LABEL), `rows: ${b.titles()}`);
});

test('typing subreddit lists the Vivarc on Reddit action', async () => {
  const b = await bar();
  await b.type('subreddit');
  assert.ok(b.titles().includes(LABEL), `rows: ${b.titles()}`);
});

test('an unrelated query does not list the action', async () => {
  const b = await bar();
  await b.type('history');
  assert.ok(!b.titles().includes(LABEL), `rows: ${b.titles()}`);
});

test('running the action opens the r/vivarc URL in a new tab', async () => {
  const b = await bar();
  await b.type('reddit');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.calls.navigation, [{ url: COMMUNITY_URL }]);
});

test('the action shows and runs when startUrl is empty', async () => {
  const b = await bar({ startUrl: '' });
  await b.type('community');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.calls.navigation, [{ url: COMMUNITY_URL }]);
});

test('with a startUrl set the action still opens the community URL, not the guide', async () => {
  const b = await bar({ startUrl: 'file:///guide/index.html' });
  await b.type('reddit');
  await b.arrowTo(LABEL);
  await b.press('Enter');
  assert.deepEqual(b.calls.navigation, [{ url: COMMUNITY_URL }]);
});
