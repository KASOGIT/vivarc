const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../src/js/45-settings.js'), 'utf8');

function element(tag) {
  const e = {
    tag, className: '', textContent: '', children: [], listeners: {},
    classList: { add: (...names) => { e.className = `${e.className} ${names.join(' ')}`.trim(); } },
    append: (...nodes) => { e.children.push(...nodes); },
    replaceChildren: (...nodes) => { e.children = nodes; },
    addEventListener: (type, fn) => { (e.listeners[type] ||= []).push(fn); },
    click: () => (e.listeners.click || []).forEach((fn) => fn({ target: e, preventDefault() {}, stopPropagation() {} })),
  };
  return e;
}

const walk = (node) => [node, ...node.children.flatMap(walk)];
const hasClass = (node, name) => String(node.className).split(/\s+/).includes(name);

function load({ version, startUrl } = {}) {
  const config = {};
  if (version !== undefined) config.version = version;
  if (startUrl !== undefined) config.startUrl = startUrl;
  const body = element('body');
  const created = [];
  const left = [];
  const listeners = {};
  const window = {
    __vm: {
      settings: { SCHEMA: [], sections: () => [], reset() {} },
      config,
      communityUrl: 'https://www.reddit.com/r/vivarc/',
      cssLoaded: true,
      onShortcut() {},
      leave: (node) => { left.push(node); },
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const document = { createElement: element, querySelector: () => null, body };
  const chrome = { tabs: { create: (options) => { created.push(options); } } };
  vm.runInNewContext(source, { window, document, chrome });
  return { window, left, panel: window.__vm.settingsPanel, open: () => listeners['vm-open-settings'](), body, created };
}

test('the version link points to the release notes of that version', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(load().panel.versionLink('0.1.36'))), {
    label: 'Vivarc 0.1.36',
    url: 'https://github.com/KASOGIT/vivarc/releases/tag/v0.1.36',
  });
});

test('there is no version link when the version is unknown', () => {
  assert.equal(load().panel.versionLink(undefined), null);
});

test('there is no version link when the version is empty', () => {
  assert.equal(load().panel.versionLink(''), null);
});

test('there is no version link when the version is not numeric', () => {
  assert.equal(load().panel.versionLink('dev'), null);
});

test('the open panel shows the version before the saved note, and a click opens its release notes', () => {
  const { open, body, created } = load({ version: '0.1.36' });
  open();
  const nodes = walk(body);
  const link = nodes.find((n) => hasClass(n, 'vm-set-version'));
  assert.ok(link, 'an element with class vm-set-version');
  assert.equal(link.textContent, 'Vivarc 0.1.36');
  const note = nodes.find((n) => hasClass(n, 'vm-set-note'));
  assert.equal(note.textContent, 'Saved for this profile.');
  assert.ok(nodes.indexOf(link) < nodes.indexOf(note), 'the version comes before the note');
  link.click();
  assert.deepEqual(JSON.parse(JSON.stringify(created)), [{ url: 'https://github.com/KASOGIT/vivarc/releases/tag/v0.1.36' }]);
});

test('the open panel shows no version element when the version is unknown', () => {
  const { open, body } = load();
  open();
  const nodes = walk(body);
  assert.equal(nodes.some((n) => hasClass(n, 'vm-set-version')), false);
  assert.equal(nodes.find((n) => hasClass(n, 'vm-set-note')).textContent, 'Saved for this profile.');
});

test('clicking the version closes the settings panel so the release notes are not hidden behind it', () => {
  const { open, body, window, left } = load({ version: '0.1.36' });
  open();
  assert.equal(window.__vm.settings.isOpen(), true);
  const overlay = body.children[0];
  assert.ok(hasClass(overlay, 'vm-set-overlay'));
  walk(body).find((n) => hasClass(n, 'vm-set-version')).click();
  assert.equal(window.__vm.settings.isOpen(), false);
  assert.deepEqual(left, [overlay]);
});

const GUIDE_URL = 'file:///Users/x/.vivarc/start/index.html';

test('the guide link points to the start page', () => {
  const { panel } = load();
  assert.equal(typeof panel.guideLink, 'function');
  assert.deepEqual(JSON.parse(JSON.stringify(panel.guideLink(GUIDE_URL))), {
    label: 'Vivarc Guide',
    url: GUIDE_URL,
  });
});

test('there is no guide link when the start page is unknown', () => {
  const { panel } = load();
  assert.equal(typeof panel.guideLink, 'function');
  assert.equal(panel.guideLink(undefined), null);
});

test('there is no guide link when the start page is empty', () => {
  const { panel } = load();
  assert.equal(typeof panel.guideLink, 'function');
  assert.equal(panel.guideLink(''), null);
});

test('the open panel shows a Vivarc Guide button, and a click opens the start page and closes the panel', () => {
  const { open, body, window, left, created } = load({ startUrl: GUIDE_URL });
  open();
  const overlay = body.children[0];
  const guide = walk(body).find((n) => hasClass(n, 'vm-set-guide'));
  assert.ok(guide, 'an element with class vm-set-guide');
  assert.equal(guide.textContent, 'Vivarc Guide');
  guide.click();
  assert.deepEqual(JSON.parse(JSON.stringify(created)), [{ url: GUIDE_URL }]);
  assert.equal(window.__vm.settings.isOpen(), false);
  assert.deepEqual(left, [overlay]);
});

test('the guide button comes right after the version in the foot', () => {
  const { open, body } = load({ version: '0.1.40', startUrl: GUIDE_URL });
  open();
  const foot = walk(body).find((n) => hasClass(n, 'vm-set-foot'));
  const kids = foot.children;
  const version = kids.findIndex((n) => hasClass(n, 'vm-set-version'));
  assert.notEqual(version, -1, 'the version is in the foot');
  assert.ok(hasClass(kids[version + 1], 'vm-set-guide'), 'the guide is the next element after the version');
});

test('the open panel shows no guide button when the start page is unknown', () => {
  const { open, body } = load({ version: '0.1.40' });
  open();
  assert.equal(walk(body).some((n) => hasClass(n, 'vm-set-guide')), false);
});

const REDDIT_URL = 'https://www.reddit.com/r/vivarc/';
const footButtons = (body) => walk(body).find((n) => hasClass(n, 'vm-set-foot')).children.filter((n) => n.tag === 'button');

test('the foot shows Vivarc on Reddit right after the Vivarc Guide button', () => {
  const { open, body } = load({ version: '0.1.40', startUrl: GUIDE_URL });
  open();
  const labels = footButtons(body).map((n) => n.textContent);
  const guide = labels.indexOf('Vivarc Guide');
  assert.notEqual(guide, -1, `the guide is in the foot: ${labels.join(' | ')}`);
  assert.equal(labels[guide + 1], 'Vivarc on Reddit', `buttons: ${labels.join(' | ')}`);
  assert.ok(hasClass(footButtons(body)[guide + 1], 'vm-set-reddit'), 'the button has class vm-set-reddit');
});

test('the foot shows Vivarc on Reddit, and no guide, when the start page is empty', () => {
  const { open, body } = load({ version: '0.1.40', startUrl: '' });
  open();
  const nodes = walk(body);
  const reddit = nodes.find((n) => hasClass(n, 'vm-set-reddit'));
  assert.ok(reddit, 'an element with class vm-set-reddit');
  assert.equal(reddit.textContent, 'Vivarc on Reddit');
  assert.equal(nodes.some((n) => hasClass(n, 'vm-set-guide')), false);
});

test('clicking Vivarc on Reddit closes the panel and opens the community in a tab', () => {
  const { open, body, window, left, created } = load({ startUrl: GUIDE_URL });
  open();
  const overlay = body.children[0];
  const reddit = walk(body).find((n) => hasClass(n, 'vm-set-reddit'));
  assert.ok(reddit, 'an element with class vm-set-reddit');
  reddit.click();
  assert.deepEqual(JSON.parse(JSON.stringify(created)), [{ url: REDDIT_URL }]);
  assert.equal(window.__vm.settings.isOpen(), false);
  assert.deepEqual(left, [overlay]);
});
