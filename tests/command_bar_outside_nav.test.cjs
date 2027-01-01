const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

// A browser agent (Claude in Chrome) can open a blank tab and then load a page into it: the bar that opened on that
// tab must step aside instead of keeping the agent's tab in the background or closing it on Escape.
async function barOnNewBlankTab() {
  const env = setup();
  env.reply.templateUrls = [];
  await loadBar(env.context, false, false);
  const leaves = [];
  env.context.window.__vm.leave = node => leaves.push(node);
  env.context.Date = { now: () => Date.now() + 6000 };
  await env.calls.onCreated({ id: 20, windowId: 1, active: true, pendingUrl: 'chrome://newtab/' });
  await flush();
  const bar = env.context.nodes.find(n => n.id === 'vm-cmd');
  assert.ok(bar, 'the bar opens on the new blank tab');
  return { ...env, leaves, bar };
}

test('the bar closes when its blank tab loads a page it did not send, and the tab comes back to the front', async () => {
  const { calls, leaves, bar } = await barOnNewBlankTab();
  await calls.onUpdated?.(20, { url: 'https://example.com/' }, { id: 20, windowId: 1, active: false, url: 'https://example.com/' });
  await flush();
  assert.deepEqual(leaves, [bar]);
  assert.ok(calls.navigation.some(n => n.id === 20 && n.active === true && n.url === undefined), 'the tab is made active again');
  assert.equal(calls.removed, undefined, 'the tab is kept');
});

test('a page loading in another tab leaves the bar open', async () => {
  const { calls, leaves } = await barOnNewBlankTab();
  await calls.onUpdated?.(21, { url: 'https://example.com/' }, { id: 21, windowId: 1, active: false, url: 'https://example.com/' });
  await flush();
  assert.deepEqual(leaves, []);
});

test('the bar closes with the blank tab it opened on, and no other tab', async () => {
  const { calls, leaves, bar } = await barOnNewBlankTab();
  await calls.onRemoved?.(21, {});
  assert.deepEqual(leaves, []);
  await calls.onRemoved?.(20, {});
  await flush();
  assert.deepEqual(leaves, [bar]);
});

// After closing the last awake tab, the new blank tab opens the bar by itself, then the close asks for the bar too.
const askedAgain = async (others) => {
  const env = await barOnNewBlankTab();
  const blank = { id: 20, windowId: 1, active: true, url: 'chrome://newtab/' };
  Object.assign(env.context.chrome.tabs, { get: async () => blank, query: async () => [blank, ...others] });
  await env.context.openBar();
  const input = env.context.nodes.find(n => n.tag === 'input');
  const press = async (key) => { await input.events.keydown({ key, preventDefault() {} }); await flush(); await flush(); };
  return { ...env, input, press };
};

test('asked for again, the bar still loads the address in the blank tab it opened on', async () => {
  const { calls, input, press } = await askedAgain([]);
  input.value = 'https://typed.example/';
  await input.events.input();
  await flush();
  await press('Enter');
  assert.deepEqual(calls.navigation.map(n => [n.id, n.url]), [[20, 'https://typed.example/']]);
});

test('Escape keeps the blank tab on screen when every other tab is asleep: closing it would wake one', async () => {
  const asleep = { id: 5, windowId: 1, url: 'https://asleep.example/', discarded: true };
  const { calls, press } = await askedAgain([asleep]);
  await press('Escape');
  assert.equal(calls.removed, undefined);
});

test('Escape closes the blank tab when another tab is awake', async () => {
  const { calls, press } = await askedAgain([{ id: 5, windowId: 1, url: 'https://awake.example/' }]);
  await press('Escape');
  assert.deepEqual(calls.removed, [20]);
});

test('the blank tab staying blank leaves the bar open', async () => {
  const { calls, leaves } = await barOnNewBlankTab();
  await calls.onUpdated?.(20, { status: 'complete' }, { id: 20, windowId: 1, active: false, url: 'chrome://newtab/' });
  await flush();
  assert.deepEqual(leaves, []);
});

test('the page behind the bar is still found after that tab fell asleep and changed id', async () => {
  const env = setup();
  env.reply.templateUrls = [];
  await loadBar(env.context, false, false);
  env.context.Date = { now: () => Date.now() + 6000 };
  env.context.setTimeout = fn => { fn(); };
  env.calls.onActivated({ tabId: 5 });
  env.calls.onReplaced(9, 5);
  await env.calls.onCreated({ id: 20, windowId: 1, active: true, pendingUrl: 'chrome://newtab/' });
  await flush();
  assert.deepEqual(env.calls.navigation.filter(n => n.active === true).map(n => n.id), [9]);
});
