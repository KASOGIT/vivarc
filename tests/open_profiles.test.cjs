// Which profiles have a window open: Vivaldi does not say, so the windows ask each other through a browser-wide
// preference (06-spaces.js). Each "window" here is its own copy of the module on one shared preference store.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '../src/js/06-spaces.js'), 'utf8');
const CHANNEL = 'vivaldi.ClientHintsCustomBrandVersion';
const BRAND = 'vivaldi.ClientHintsBrand';
const settle = () => new Promise(resolve => setImmediate(resolve));

// Like Vivaldi's: every listener gets (path, { value }), later than the call, and only when the value changed.
function browser(values = {}) {
  const store = { [CHANNEL]: '', [BRAND]: 0, ...values };
  const listeners = [];
  const writes = [];
  const prefs = {
    get: async (p) => ({ value: store[p] }),
    set: ({ path: p, value }) => {
      writes.push([p, value]);
      if (store[p] === value) return;
      store[p] = value;
      for (const fn of listeners) queueMicrotask(() => fn(p, { value }));
    },
    onChanged: { addListener: (fn) => listeners.push(fn) },
  };
  // `ownPath` is null for a private window. Timers only fire when the test says so.
  const open = (ownPath) => {
    const timers = new Map();
    let next = 0;
    const context = vm.createContext({
      window: { __vm: {} }, console,
      setTimeout: (fn) => { timers.set(++next, fn); return next; },
      clearTimeout: (id) => timers.delete(id),
    });
    vm.runInContext(SOURCE, context);
    const peers = context.window.__vm.spaces.presence(prefs, () => ownPath);
    return {
      ask: async (expected) => [...await peers.ask(expected)].sort(),
      timeUp: async () => { await settle(); for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } },
    };
  };
  return { store, writes, prefs, open };
}

test('every other open profile answers, without waiting for the time limit', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  b.open('/p/2');
  b.open('/p/3');
  assert.deepEqual(await asker.ask(['/p/2', '/p/3']), ['/p/2', '/p/3']);
});

test('a closed profile is left out once the time is up', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  b.open('/p/3');
  const answer = asker.ask(['/p/2', '/p/3']);
  await asker.timeUp();
  assert.deepEqual(await answer, ['/p/3']);
});

test('with no other profile open the answer is empty', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  const answer = asker.ask(['/p/2']);
  await asker.timeUp();
  assert.deepEqual(await answer, []);
});

test('a private window does not make its profile count as open', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  b.open(null);
  const answer = asker.ask(['/p/2']);
  await asker.timeUp();
  assert.deepEqual(await answer, []);
});

test('a Windows path, which holds a colon, comes back whole', async () => {
  const b = browser();
  const asker = b.open('C:\\V\\Default');
  b.open('C:\\V\\Profile 1');
  assert.deepEqual(await asker.ask(['C:\\V\\Profile 1']), ['C:\\V\\Profile 1']);
});

test('the preference is empty again after each question', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  b.open('/p/2');
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await asker.ask(['/p/2']), ['/p/2']);
    await settle();
    assert.equal(b.store[CHANNEL], '');
  }
});

test('an answer that comes after the time is up is cleared too', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  const answer = asker.ask(['/p/2']);
  await settle();
  const question = b.store[CHANNEL];
  await asker.timeUp();
  await answer;
  // A slow window of /p/2 answers the old question now.
  const late = browser({ [CHANNEL]: '' });
  late.open('/p/2');
  late.prefs.set({ path: CHANNEL, value: question });
  await settle();
  assert.notEqual(late.store[CHANNEL], question, 'the slow window did not answer');
  b.prefs.set({ path: CHANNEL, value: late.store[CHANNEL] });
  await settle();
  assert.equal(b.store[CHANNEL], '');
});

test('a custom browser brand is never overwritten', async () => {
  for (const values of [{ [BRAND]: 2 }, { [BRAND]: 2, [CHANNEL]: '120' }, { [CHANNEL]: '120' }]) {
    const b = browser(values);
    const asker = b.open('/p/1');
    b.open('/p/2');
    assert.deepEqual(await asker.ask(['/p/2']), []);
    await settle();
    assert.deepEqual(b.writes, []);
  }
});

test('typing a brand version in Vivaldi\'s settings gets no answer', async () => {
  const b = browser();
  b.open('/p/1');
  b.prefs.set({ path: CHANNEL, value: '120' });
  b.prefs.set({ path: BRAND, value: 2 });
  await settle();
  assert.equal(b.writes.length, 2);
  assert.equal(b.store[CHANNEL], '120');
});

test('a question left behind by a crash does not block the next one', async () => {
  const b = browser();
  const crashed = b.open('/p/9');
  crashed.ask(['/p/2']);
  await settle();
  const left = b.store[CHANNEL];
  assert.notEqual(left, '');
  const after = browser({ [CHANNEL]: left });
  const asker = after.open('/p/1');
  after.open('/p/2');
  assert.deepEqual(await asker.ask(['/p/2']), ['/p/2']);
  await settle();
  assert.equal(after.store[CHANNEL], '');
});

test('two quick presses ask once', async () => {
  const b = browser();
  const asker = b.open('/p/1');
  b.open('/p/2');
  const answers = await Promise.all([asker.ask(['/p/2']), asker.ask(['/p/2'])]);
  assert.deepEqual(answers, [['/p/2'], ['/p/2']]);
  await settle();
  assert.equal(b.writes.length, 3); // the question, the answer, the reset
});
