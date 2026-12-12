// Runs workflow/jira.js in Node with macOS and the browsers faked. Run with: node --test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'workflow', 'jira.js'), 'utf8');
const BASE = 'https://acme.atlassian.net';

// Runs the script once and reports what it did.
function jira(input, { env = {}, apps = {}, trusted = true, defaultBrowser = 'Google Chrome' } = {}) {
  const vars = { jira_base_url: BASE, browser: 'Google Chrome', ...env };
  const commands = [];
  const logs = [];
  const $ = (value) => value;
  $.NSProcessInfo = { processInfo: { environment: { objectForKey: (name) => vars[name] } } };
  $.AXIsProcessTrustedWithOptions = () => trusted;
  $.NSURL = { URLWithString: (s) => s };
  $.NSWorkspace = {
    sharedWorkspace: {
      URLForApplicationToOpenURL: () => ({ URLByDeletingPathExtension: { lastPathComponent: defaultBrowser } }),
    },
  };
  const Application = (name) => apps[name] || { running: () => false, processes: { whose: () => () => [] } };
  Application.currentApplication = () => ({ doShellScript: (c) => commands.push(c) });

  const context = vm.createContext({
    $,
    Application,
    ObjC: { import() {}, unwrap: (v) => v },
    console: { log: (m) => logs.push(m) },
  });
  vm.runInContext(source, context);
  context.argv = [input];
  return { result: vm.runInContext('run(argv)', context), commands, logs };
}

const openCommand = (key, { base = BASE, browser = 'Google Chrome' } = {}) =>
  `/usr/bin/open -a '${browser}' '${base}/browse/${key}'`;

// A scriptable browser (Chrome, Safari, Arc). Each argument is one window's list of tab URLs.
function browserApp(...windowUrls) {
  const windows = windowUrls.map((urls) => {
    const tabs = urls.map((url) => ({ url, selected: false, select() { this.selected = true; } }));
    tabs.url = () => urls;
    return { tabs, index: 2, activeTabIndex: 0, currentTab: null };
  });
  const app = { activated: false, running: () => true, windows: () => windows, activate() { app.activated = true; } };
  return app;
}

// The URL of the tab that was brought to the front, or null.
function focusedUrl(app) {
  if (!app.activated) return null;
  const win = app.windows().find((w) => w.index === 1);
  if (win.activeTabIndex) return win.tabs[win.activeTabIndex - 1].url;
  if (win.currentTab) return win.currentTab.url;
  return win.tabs.find((t) => t.selected).url;
}

// Firefox is only reachable as a tree of Accessibility elements.
function element(role, title = '', children = []) {
  const list = () => children;
  children.forEach((child, i) => { list[i] = child; });
  list.role = () => children.map((c) => c.roleName);
  list.title = () => children.map((c) => c.titleText);
  const el = {
    roleName: role,
    titleText: title,
    uiElements: list,
    pressed: false,
    actions: { byName: (name) => ({ perform: () => { if (name === 'AXPress') el.pressed = true; } }) },
    attributes: { byName: () => ({}) },
  };
  return el;
}

const firefoxWindow = (...titles) =>
  element('AXWindow', '', [
    element('AXGroup', '', [
      element('AXToolbar', '', [
        element('AXTabGroup', '', titles.map((t) => element('AXRadioButton', t))),
      ]),
      element('AXWebArea', '', [element('AXRadioButton', '[ABC-123] Button inside a web page - Jira')]),
    ]),
  ]);

const pressedTitles = (elements) =>
  elements.flatMap((el) => [...(el.pressed ? [el.titleText] : []), ...pressedTitles(el.uiElements())]);

function firefox(input, windows, options = {}) {
  const apps = { 'System Events': { processes: { whose: () => () => [{ windows: () => windows }] } } };
  const run = jira(input, { env: { browser: 'Firefox' }, apps, ...options });
  return { ...run, pressed: pressedTitles(windows) };
}

// --- Reading the issue key ---

for (const [name, input] of [
  ['a key typed in lower case', 'abc-123'],
  ['an issue URL', `${BASE}/browse/ABC-123`],
  ['a board URL', `${BASE}/jira/software/projects/ABC/boards/1?selectedIssue=ABC-123`],
  ['a URL whose host looks like a key', 'https://jira-2.example.com/browse/ABC-123'],
  ['the same without https://', 'jira-2.example.com/browse/ABC-123'],
  ['a URL whose context path looks like a key', 'https://example.com/team-7/browse/ABC-123'],
  ['another kind of URL on such a host', 'https://jira-2.example.com/projects/ABC/issues/ABC-123'],
]) {
  test(`reads the key from ${name}`, () => {
    assert.deepEqual(jira(input).commands, [openCommand('ABC-123')]);
  });
}

test('adds the default project to a bare number', () => {
  assert.deepEqual(jira('123', { env: { default_project: 'abc' } }).commands, [openCommand('ABC-123')]);
});

test('opens nothing for a URL without a key', () => {
  const { commands, result } = jira('https://jira-2.example.com/dashboard');
  assert.deepEqual(commands, []);
  assert.match(result, /No issue key/);
});

test('opens nothing until the Jira URL is set', () => {
  assert.deepEqual(jira('ABC-123', { env: { jira_base_url: '' } }).commands, []);
});

test('keeps the context path of the Jira URL', () => {
  const run = jira('ABC-1', { env: { jira_base_url: 'https://host/jira/' } });
  assert.deepEqual(run.commands, [openCommand('ABC-1', { base: 'https://host/jira' })]);
});

test('uses the system default browser when asked to', () => {
  const run = jira('ABC-1', { env: { browser: 'default' }, defaultBrowser: 'Safari' });
  assert.deepEqual(run.commands, [openCommand('ABC-1', { browser: 'Safari' })]);
});

// --- Chrome, Safari and Arc ---

for (const browser of ['Google Chrome', 'Safari', 'Arc']) {
  test(`${browser}: focuses the issue's tab in another window`, () => {
    const app = browserApp(['https://news.example'], ['https://mail.example', `${BASE}/browse/ABC-123`]);
    const run = jira('ABC-123', { env: { browser }, apps: { [browser]: app } });
    assert.equal(focusedUrl(app), `${BASE}/browse/ABC-123`);
    assert.deepEqual(run.commands, []);
  });
}

test('prefers the issue page to a board showing the issue', () => {
  const app = browserApp([`${BASE}/boards/1?selectedIssue=ABC-123`, `${BASE}/browse/ABC-123`]);
  jira('ABC-123', { apps: { 'Google Chrome': app } });
  assert.equal(focusedUrl(app), `${BASE}/browse/ABC-123`);
});

test('focuses a board showing the issue when there is no issue page', () => {
  const app = browserApp([`${BASE}/boards/1?selectedIssue=ABC-123`]);
  jira('ABC-123', { apps: { 'Google Chrome': app } });
  assert.equal(focusedUrl(app), `${BASE}/boards/1?selectedIssue=ABC-123`);
});

test('does not take ABC-123 for ABC-12', () => {
  const app = browserApp([`${BASE}/browse/ABC-123`]);
  const run = jira('ABC-12', { apps: { 'Google Chrome': app } });
  assert.equal(focusedUrl(app), null);
  assert.deepEqual(run.commands, [openCommand('ABC-12')]);
});

test('opens a new tab and logs why when the browser cannot be scripted', () => {
  const app = { running: () => true, windows: () => { throw new Error('not allowed'); } };
  const run = jira('ABC-123', { apps: { 'Google Chrome': app } });
  assert.deepEqual(run.commands, [openCommand('ABC-123')]);
  assert.match(run.logs.join(), /not allowed/);
});

// --- Firefox ---

const ISSUE = '[ABC-123] Fix login - Jira';
const PULL_REQUEST = '[ABC-123] Fix login by someone · Pull Request #5 · acme/app';

test('Firefox: presses the issue\'s tab in another window', () => {
  const run = firefox('abc-123', [firefoxWindow('News'), firefoxWindow('Mail', ISSUE)]);
  assert.deepEqual(run.pressed, [ISSUE]);
  assert.deepEqual(run.commands, []);
});

test('Firefox: does not take ABC-123 for ABC-12', () => {
  assert.deepEqual(firefox('ABC-12', [firefoxWindow(ISSUE)]).pressed, []);
});

test('Firefox: prefers the Jira tab to a pull request', () => {
  assert.deepEqual(firefox('ABC-123', [firefoxWindow(PULL_REQUEST, ISSUE)]).pressed, [ISSUE]);
});

test('Firefox: ignores a pull request on its own', () => {
  const run = firefox('ABC-123', [firefoxWindow(PULL_REQUEST)]);
  assert.deepEqual(run.pressed, []);
  assert.equal(run.commands.length, 1);
});

test('Firefox: accepts a custom site name in the title', () => {
  const title = '[ABC-123] Fix login - Acme Tracker';
  assert.deepEqual(firefox('ABC-123', [firefoxWindow(title)]).pressed, [title]);
});

test('Firefox: ignores what is inside web pages', () => {
  assert.deepEqual(firefox('ABC-123', [firefoxWindow('News')]).pressed, []);
});

test('Firefox: opens a new tab and logs why without Accessibility permission', () => {
  const run = firefox('ABC-123', [firefoxWindow(ISSUE)], { trusted: false });
  assert.deepEqual(run.pressed, []);
  assert.equal(run.commands.length, 1);
  assert.match(run.logs.join(), /Accessibility/);
});

test('Firefox: opens a new tab when Firefox is not running', () => {
  const run = jira('ABC-123', { env: { browser: 'Firefox' } });
  assert.deepEqual(run.commands, [openCommand('ABC-123', { browser: 'Firefox' })]);
});
