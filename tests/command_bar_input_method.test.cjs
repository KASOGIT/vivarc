const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

// What Chromium sends for a key the input method handles: keyCode 229, and isComposing from the second key on.
async function bar({ tabs = [] } = {}) {
  const env = setup();
  env.reply.templateUrls = [];
  env.context.chrome.tabs.query = async () => tabs;
  const input = await loadBar(env.context);
  await flush();
  const list = env.context.nodes.find(n => n.className === 'vm-cmd-list');
  const press = async (key, composition = {}) => {
    const e = { key, prevented: false, preventDefault() { this.prevented = true; }, ...composition };
    await input.events.keydown(e);
    await flush();
    return e;
  };
  const shows = async (text) => { input.value = text; await input.events.input(); await flush(); };
  const highlighted = () => list.children.findIndex(c => /\bsel\b/.test(c.className));
  return { ...env, input, press, shows, highlighted };
}
const COMPOSING = { isComposing: true, keyCode: 229 };
const FIRST_KEY = { isComposing: false, keyCode: 229 };

test('Enter confirms the composed characters, and only the next Enter searches', async () => {
  const b = await bar();
  await b.shows('肯德基');
  const space = await b.press(' ', COMPOSING);
  assert.equal(space.prevented, false);
  await b.shows('肯德基 炸雞');
  const confirm = await b.press('Enter', COMPOSING);
  assert.equal(confirm.prevented, false, 'the input method must get the Enter');
  assert.deepEqual(b.calls.navigation, []);
  await b.press('Enter', { isComposing: false, keyCode: 13 });
  assert.deepEqual(b.calls.navigation.map(n => n.url), [`https://chosen.test/?q=${encodeURIComponent('肯德基 炸雞')}`]);
});

test('Escape, Tab and the arrows belong to the input method while it composes', async () => {
  const b = await bar({ tabs: [1, 2].map(id => ({ id, title: `肯德基 ${id}`, url: `https://kfc.test/${id}` })) });
  await b.shows('肯德基');
  const before = b.highlighted();
  for (const key of ['ArrowDown', 'ArrowUp', 'ArrowDown', 'Tab', 'Escape']) {
    assert.equal((await b.press(key, COMPOSING)).prevented, false, key);
  }
  assert.equal(b.highlighted(), before);
  await b.press('Enter', { isComposing: false, keyCode: 13 });
  assert.equal(b.calls.navigation.length, 1, 'the bar is still open');
});

test('the inline completion does not replace text that is being composed', async () => {
  const b = await bar({ tabs: [{ id: 7, title: 'Dribbble', url: 'https://dribbble.com/' }] });
  await b.press('x');
  await b.press('d', FIRST_KEY);
  await b.shows('d');
  assert.equal(b.input.value, 'd');
});
