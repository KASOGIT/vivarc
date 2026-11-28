const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = name => fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8');

const NOTES = 'https://github.com/KASOGIT/vivarc/releases/tag/v0.1.37';
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)); };

function profile(initial = {}) {
  const data = new Map(Object.entries(initial));
  return { data, get: async (key, fallback) => (data.has(key) ? data.get(key) : fallback), set: async (key, value) => { data.set(key, value); } };
}

// One lock registry per profile: every window of the profile shares it, like navigator.locks does in the browser.
function locks() {
  const tails = new Map();
  return {
    request(name, ...rest) {
      const fn = rest[rest.length - 1];
      const run = (tails.get(name) || Promise.resolve()).then(() => fn());
      tails.set(name, run.catch(() => {}));
      return run;
    },
  };
}

async function openWindow({ store, lock, win = { id: 1, type: 'normal', focused: true }, activeTab = { id: 5, vivExtData: '{}' }, ready = true, createFails = false, updateFails = false, noActiveTab = false }) {
  const calls = { create: [], update: [] };
  const browser = { classList: { toggle() { return false; } }, style: { setProperty() {} } };
  const context = vm.createContext({
    console: { log() {}, warn() {} },
    navigator: { language: 'en', locks: lock },
    BroadcastChannel: class { postMessage() {} },
    CustomEvent: class {},
    fetch: () => new Promise(() => {}),
    setTimeout: () => 0,
    setInterval: () => 0,
    document: { querySelector: selector => (selector === '#browser' ? browser : null) },
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    chrome: {
      windows: { getCurrent: async () => ({ ...win }) },
      tabs: {
        query: async () => noActiveTab ? [] : [{ ...activeTab, active: true, windowId: win.id }],
        create: async opts => {
          calls.create.push({ ...opts });
          if (createFails) throw new Error('cannot create tab');
          return { id: 99, windowId: opts.windowId, vivExtData: '{}' };
        },
        update: async (id, opts) => { calls.update.push({ id, ...opts }); if (updateFails) throw new Error('cannot update tab'); },
      },
    },
    window: { __vm: { store, config: { version: '0.1.37' }, ready: Promise.resolve(ready), onMark() {} }, dispatchEvent() {} },
  });
  context.window.matchMedia = context.matchMedia;
  for (const name of ['01-settings.js', '07-workspaces.js', '46-update.js']) vm.runInContext(source(name), context);
  assert.equal(typeof context.window.__vm.update.state, 'function', '46-update.js must finish loading');
  await settle();
  return calls;
}

const seen = store => store.data.get('seenVersion');
const created = calls => calls.create.map(c => c.url);

test('an update opens the release notes once, active, in the window that found it', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const calls = await openWindow({ store, lock: locks(), win: { id: 1, type: 'normal', focused: true } });
  assert.deepEqual(created(calls), [NOTES]);
  assert.equal(calls.create[0].active, true);
  assert.equal(calls.create[0].windowId, 1);
  assert.equal(seen(store), '0.1.37');
});

test('the notes tab joins the space of the active tab', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const calls = await openWindow({ store, lock: locks(), activeTab: { id: 5, vivExtData: '{"workspaceId": 7}' } });
  assert.equal(calls.create.length, 1);
  assert.equal(calls.update.length, 1);
  assert.equal(calls.update[0].id, 99);
  assert.equal(JSON.parse(calls.update[0].vivExtData).workspaceId, 7);
});

test('no space on the active tab: the notes tab is not stamped', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const calls = await openWindow({ store, lock: locks(), activeTab: { id: 5, vivExtData: '{}' } });
  assert.equal(calls.create.length, 1);
  assert.equal(calls.update.length, 0);
});

test('two windows of one profile open the notes once between them', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const lock = locks();
  const [first, second] = await Promise.all([
    openWindow({ store, lock, win: { id: 1, type: 'normal', focused: true } }),
    openWindow({ store, lock, win: { id: 2, type: 'normal', focused: true } }),
  ]);
  assert.equal(first.create.length + second.create.length, 1);
  assert.equal(seen(store), '0.1.37');
});

for (const win of [
  { id: 3, type: 'popup', focused: true },
  { id: 3, type: 'normal', focused: true, vivExtData: '{"windowType":"settings"}' },
]) {
  test(`no notes in ${JSON.stringify(win)}, and the version stays unseen`, async () => {
    const store = profile({ seenVersion: '0.1.36' });
    const calls = await openWindow({ store, lock: locks(), win });
    assert.equal(calls.create.length, 0);
    assert.equal(seen(store), '0.1.36');
  });
}

test('a popup does not use up the notes: a normal window opened later still shows them', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const lock = locks();
  await openWindow({ store, lock, win: { id: 3, type: 'popup', focused: true } });
  const calls = await openWindow({ store, lock, win: { id: 1, type: 'normal', focused: true } });
  assert.deepEqual(created(calls), [NOTES]);
  assert.equal(seen(store), '0.1.37');
});

test('setting off: no tab, version marked seen', async () => {
  const store = profile({ seenVersion: '0.1.36', settings: { releaseNotes: false } });
  const calls = await openWindow({ store, lock: locks() });
  assert.equal(calls.create.length, 0);
  assert.equal(seen(store), '0.1.37');
});

test('tab creation fails: the version stays unseen so the next start retries', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const calls = await openWindow({ store, lock: locks(), createFails: true });
  assert.equal(calls.create.length, 1);
  assert.equal(seen(store), '0.1.36');
});

test('fresh profile: no notes, version recorded', async () => {
  const store = profile();
  const calls = await openWindow({ store, lock: locks() });
  assert.equal(calls.create.length, 0);
  assert.equal(seen(store), '0.1.37');
});

test('profile from before the feature (bootstrap done): notes open', async () => {
  const store = profile({ bootstrap: 3 });
  const calls = await openWindow({ store, lock: locks() });
  assert.deepEqual(created(calls), [NOTES]);
  assert.equal(seen(store), '0.1.37');
});

test('profile from before the feature (update check stored, no bootstrap): notes open', async () => {
  const store = profile({ update: { checkedAt: 1 } });
  const calls = await openWindow({ store, lock: locks() });
  assert.deepEqual(created(calls), [NOTES]);
  assert.equal(seen(store), '0.1.37');
});

test('same version already seen: no notes', async () => {
  const store = profile({ seenVersion: '0.1.37' });
  const calls = await openWindow({ store, lock: locks() });
  assert.equal(calls.create.length, 0);
  assert.equal(seen(store), '0.1.37');
});

test('Vivarc not ready: no notes, version stays unseen', async () => {
  const store = profile({ seenVersion: '0.1.36' });
  const calls = await openWindow({ store, lock: locks(), ready: false });
  assert.equal(calls.create.length, 0);
  assert.equal(seen(store), '0.1.36');
});

for (const [name, extra] of [
  ['stamping the notes tab fails', { updateFails: true, activeTab: { id: 5, vivExtData: '{"workspaceId": 7}' } }],
  ['no active tab to read the space from', { noActiveTab: true }],
]) {
  test(`${name} after the tab opened: two windows still open the notes once and the version is seen`, async () => {
    const store = profile({ seenVersion: '0.1.36' });
    const lock = locks();
    const [first, second] = await Promise.all([
      openWindow({ store, lock, win: { id: 1, type: 'normal', focused: true }, ...extra }),
      openWindow({ store, lock, win: { id: 2, type: 'normal', focused: true }, ...extra }),
    ]);
    assert.equal(first.create.length + second.create.length, 1);
    assert.equal(seen(store), '0.1.37');
  });
}
