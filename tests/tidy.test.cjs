const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const context = vm.createContext({ window: { __vm: {} }, URL });
for (const name of ['09-stacks.js', '09-tidy.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/js', name), 'utf8'), context);
const { plan, stray } = context.window.__vm.tidy;
const plain = (value) => JSON.parse(JSON.stringify(value));

// [title, url, {group, name, mark, ...}], ids from 1 in index order. group: its stack, name: the stack's title, mark: the name Tidy gave.
const tabsOf = (...list) => list.map(([title, url, { group, name, mark, tiling, ...more } = {}], index) => ({
  id: index + 1, index, title, url, ...more,
  vivExtData: JSON.stringify({ ...(group && { group }), ...(name && { fixedGroupTitle: name }), ...(mark && { vivarcTidy: mark }), ...(tiling && { tiling }) }),
}));
const groups = (tabs, bound = []) => plain(plan(tabs, (t) => bound.includes(t.id)).groups).map(({ name, ids }) => [name, ids]);
const pr = (owner, repo, n, title) => [`${title} by ${owner} · Pull Request #${n} · ${owner}/${repo}`, `https://github.com/${owner}/${repo}/pull/${n}`];

test('a real window: groups by topic, the biggest first, the rest in Other', () => {
  assert.deepEqual(groups(tabsOf(
    ['Create Reddit Image', 'https://chatgpt.com/c/6b382adc-9040-83eb'],
    ['1Password', 'chrome-extension://aeblfdkhhhdcdjpifhhbdiojplfjncoa/app/app.html'],
    ['Courrier - Outlook', 'https://outlook.live.com/mail/0/'],
    ['GoToGate/FB', 'https://fr.gotogate.com/order-ntd-generate-ref/H4sIAAAAAAAA'],
    ['Gotogate', 'https://fr.gotogate.com/rf/order-details/travel-information'],
    ['feat(sidebar): Cmd+W lands on an awake tab · KASOGIT/vivarc@831ea34', 'https://github.com/KASOGIT/vivarc/actions/runs/53171226586/job/1'],
    pr('KASOGIT', 'vivarc', 303, 'fix(sidebar): Back does not wake the page it came from'),
    pr('KASOGIT', 'vivarc', 307, 'feat(linux): install, update and run Vivarc on Linux'),
  )), [['KASOGIT', [6, 7, 8]], ['GoToGate', [4, 5]], ['Other', [1, 2, 3]]]);
});

test('the name is the phrase the titles share', () => {
  assert.deepEqual(groups(tabsOf(
    ['How to sort a list - Stack Overflow', 'https://stackoverflow.com/questions/1/how-to-sort'],
    ['Center a div - Stack Overflow', 'https://stackoverflow.com/questions/2/center-a-div'],
    ['Budget - Google Docs', 'https://docs.google.com/document/d/abc/edit'],
    ['Roadmap - Google Docs', 'https://docs.google.com/document/d/def/edit'],
  )), [['Stack Overflow', [1, 2]], ['Google Docs', [3, 4]]]);
});

test('a topic gathers several sites', () => {
  assert.deepEqual(groups(tabsOf(
    ['Flights to Lisbon', 'https://fly.example/a'], ['Lisbon travel guide', 'https://guide.example/b'], ['Hotels in Lisbon', 'https://stay.example/c'],
  )), [['Lisbon', [1, 2, 3]]]);
});

test('with no word in common the site gives the name', () => {
  assert.deepEqual(groups(tabsOf(['Cats', 'https://www.youtube.com/watch?v=1'], ['Dogs', 'https://youtube.com/watch?v=2'])), [['YouTube', [1, 2]]]);
  assert.deepEqual(groups(tabsOf(['Cats', 'https://news.example.co.uk/1'], ['Dogs', 'https://example.co.uk/2'])), [['Example', [1, 2]]]);
});

test('the site is the name before the suffix, not the subdomain', () => {
  const two = (a, b) => groups(tabsOf(['Cats', `https://${a}/1`], ['Dogs', `https://${b}/2`]));
  assert.deepEqual(two('app.hey.co', 'app.cal.co'), []);
  assert.deepEqual(two('docs.x.ai', 'docs.z.ai'), []);
  assert.deepEqual(two('mail.sfr.fr', 'www.sfr.fr'), [['Sfr', [1, 2]]]);
  assert.deepEqual(two('constructor.com', 'docs.constructor.com'), [['Constructor', [1, 2]]]);
});

test('a repository owner splits a site, the rest of it stays together', () => {
  assert.deepEqual(groups(tabsOf(
    pr('KASOGIT', 'vivarc', 1, 'One'), pr('KASOGIT', 'vivarc', 2, 'Two'), pr('KASOGIT', 'vivarc', 3, 'Three'),
    pr('denoland', 'deno', 4, 'Four'), pr('rust-lang', 'rust', 5, 'Five'),
  )), [['KASOGIT', [1, 2, 3]], ['GitHub', [4, 5]]]);
});

test('small words, numbers and web words make no topic', () => {
  assert.deepEqual(groups(tabsOf(
    ['The best of 2026', 'https://a.example/'], ['The end of 2026', 'https://b.test/'], ['Welcome to the home page', 'https://c.invalid/'], ['Home page for you', 'https://d.localhost/'],
  )), []);
});

test('a title that is still the address counts for nothing', () => {
  assert.deepEqual(groups(tabsOf(['https://a.example/lisbon', 'https://a.example/lisbon'], ['b.test/lisbon', 'https://b.test/lisbon'])), []);
});

test('one tab left over stays loose, two make Other, and Other alone is no reason to tidy', () => {
  const cats = [['Cats - Wikipedia', 'https://en.wikipedia.org/wiki/Cats'], ['Dogs - Wikipedia', 'https://en.wikipedia.org/wiki/Dogs']];
  const x = ['Xylophone', 'https://x.example/'], y = ['Yacht', 'https://y.test/'];
  assert.deepEqual(groups(tabsOf(...cats, x)), [['Wikipedia', [1, 2]]]);
  assert.deepEqual(groups(tabsOf(...cats, x, y)), [['Wikipedia', [1, 2]], ['Other', [3, 4]]]);
  assert.deepEqual(groups(tabsOf(x, y)), []);
  assert.deepEqual(groups([]), []);
});

test('pins, pinned tabs, split views and stacks of yours are left alone', () => {
  const a = (word, more) => [`${word} - Wikipedia`, `https://en.wikipedia.org/wiki/${word}`, more];
  const mine = { group: 'h', name: 'Mine', mark: 'Wikipedia' };
  assert.deepEqual(groups(tabsOf(a('Ant'), a('Bee', { pinned: true }), a('Cat', { tiling: { id: 't', layout: 'row' } }), a('Dog', { group: 'g' }), a('Eel', { group: 'g' }),
    a('Fox', mine), a('Gnu', mine), a('Hen'), a('Ibis')), [9]), [['Wikipedia', [1, 8]]]);
});

test('a tab with no address yet is not put in Other', () => {
  assert.deepEqual(groups(tabsOf(['Cats - Wikipedia', 'https://en.wikipedia.org/wiki/Cats'], ['Dogs - Wikipedia', 'https://en.wikipedia.org/wiki/Dogs'],
    ['', ''], ['about:blank', 'about:blank'], ['Xylophone', 'https://x.example/'])), [['Wikipedia', [1, 2]]]);
});

test('the tabs are listed in index order, whatever the order they come in', () => {
  const tabs = tabsOf(['Cats - Wikipedia', 'https://en.wikipedia.org/wiki/Cats'], ['Dogs - Wikipedia', 'https://en.wikipedia.org/wiki/Dogs'], ['Cows - Wikipedia', 'https://en.wikipedia.org/wiki/Cows']);
  assert.deepEqual(groups([tabs[2], tabs[0], tabs[1]]), [['Wikipedia', [1, 2, 3]]]);
});

const made = (name, group) => ({ group, name, mark: name });
const tidied = [
  ['Cats - Wikipedia', 'https://en.wikipedia.org/wiki/Cats', made('Wikipedia', 'w')], ['Dogs - Wikipedia', 'https://en.wikipedia.org/wiki/Dogs', made('Wikipedia', 'w')],
  ['Xylophone', 'https://x.example/', made('Other', 'o')], ['Yacht', 'https://y.test/', made('Other', 'o')],
];

test('once tidied there is nothing to do until a loose tab comes', () => {
  assert.deepEqual(groups(tabsOf(...tidied)), []);
  assert.deepEqual(groups(tabsOf(...tidied, ['Cows - Wikipedia', 'https://en.wikipedia.org/wiki/Cows'])), [['Wikipedia', [1, 2, 5]], ['Other', [3, 4]]]);
  assert.deepEqual(groups(tabsOf(...tidied, ['Zebra', 'https://z.invalid/'])), [['Wikipedia', [1, 2]], ['Other', [3, 4, 5]]]);
});

test('a tab of Other joins the topic a new tab brings, and the one left behind goes loose', () => {
  const out = plan(tabsOf(...tidied, ['Yacht for sale', 'https://boats.invalid/']), () => false);
  assert.deepEqual(plain(out), { groups: [{ name: 'Wikipedia', ids: [1, 2] }, { name: 'Yacht', ids: [4, 5] }], alone: [3] });
});

test('a new page strays in a tidied stack, not in yours, and a tidied tab never does', () => {
  const tabs = tabsOf(...tidied, ['New', 'https://n.example/', { group: 'w' }], ['New', 'https://n.example/', { group: 'mine' }], ['New', 'https://n.example/', { group: 'mine' }], ['New', 'https://n.example/']);
  assert.deepEqual(tabs.map((t) => stray(t, tabs)), [false, false, false, false, true, false, false, false]);
});
