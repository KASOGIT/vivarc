const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setup, loadBar } = require('./command_bar_harness.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));

const PROFILES = [{ name: 'Clients', path: '/p/1' }, { name: 'Perso', path: '/p/2' }, { name: 'Work', path: '/p/3' }];

// Opens the bar with the sidebar's profile API stubbed. Omit `profiles` to leave it absent.
async function bar({ profiles } = {}) {
  const env = setup();
  env.reply.templateUrls = [];
  const opened = [];
  if (profiles) env.context.window.__vm.otherProfiles = () => profiles;
  env.context.window.__vm.openProfile = p => opened.push(p);
  const input = await loadBar(env.context);
  await flush();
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
  const highlighted = () => {
    const row = list.children.find(c => /\bsel\b/.test(c.className));
    return row && part(row, 'vm-cmd-title').textContent;
  };
  const arrowTo = async (label) => {
    for (let i = 0; i < 10 && highlighted() !== label; i++) await press('ArrowDown');
    assert.equal(highlighted(), label, 'could not arrow to the row');
  };
  return { press, type, arrowTo, actionLabels, opened };
}

const ALL = ['Open Profile: Clients', 'Open Profile: Perso', 'Open Profile: Work'];

test('typing "open profile" or "profile" offers one row per other profile, in the order of the avatars', async () => {
  const b = await bar({ profiles: PROFILES });
  for (const text of ['open profile', 'profile', 'Profile']) {
    await b.type(text);
    assert.deepEqual(b.actionLabels(), ALL, text);
  }
});

test('adding the name narrows it, with or without the colon', async () => {
  const b = await bar({ profiles: PROFILES });
  for (const text of ['open profile per', 'open profile: per', 'profile per', 'profile: perso']) {
    await b.type(text);
    assert.deepEqual(b.actionLabels(), ['Open Profile: Perso'], text);
  }
});

test('a name no profile has offers nothing', async () => {
  const b = await bar({ profiles: PROFILES });
  await b.type('profile zzz');
  assert.deepEqual(b.actionLabels(), []);
});

test('running the action opens that profile', async () => {
  const b = await bar({ profiles: PROFILES });
  await b.type('profile wo');
  await b.arrowTo('Open Profile: Work');
  await b.press('Enter');
  assert.deepEqual(b.opened, ['/p/3']);
});

test('the built-in "open" actions keep their place', async () => {
  const b = await bar({ profiles: PROFILES });
  await b.type('open');
  assert.deepEqual(b.actionLabels(), ['Open Settings', 'Reopen Closed Tab', 'New Window']);
});

test('a profile name alone is a search, not an action', async () => {
  const b = await bar({ profiles: PROFILES });
  await b.type('perso');
  assert.deepEqual(b.actionLabels(), []);
});

test('with a single profile there is nothing to open', async () => {
  for (const profiles of [[], undefined]) {
    const b = await bar({ profiles });
    await b.type('open profile');
    assert.deepEqual(b.actionLabels(), []);
  }
});
