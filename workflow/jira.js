// Open a Jira issue in the browser, focusing an existing tab if one is already open.
// Usage: osascript -l JavaScript jira.js <ISSUE-KEY | number | issue URL>
ObjC.import('AppKit');
ObjC.import('ApplicationServices');

const CHROMIUM = ['Google Chrome', 'Google Chrome Beta', 'Google Chrome Canary', 'Chromium',
  'Brave Browser', 'Microsoft Edge', 'Vivaldi', 'Opera', 'Arc'];
const SAFARI = ['Safari', 'Safari Technology Preview'];
const FIREFOX = {
  'Firefox': 'org.mozilla.firefox',
  'Firefox Developer Edition': 'org.mozilla.firefoxdeveloperedition',
  'Firefox Nightly': 'org.mozilla.nightly',
};

function env(name) {
  // Not $.getenv, which throws when the variable is unset.
  const v = ObjC.unwrap($.NSProcessInfo.processInfo.environment.objectForKey(name));
  return v ? v.trim() : '';
}

function defaultBrowserName() {
  try {
    const ws = $.NSWorkspace.sharedWorkspace;
    const url = ws.URLForApplicationToOpenURL($.NSURL.URLWithString('https://example.com'));
    return ObjC.unwrap(url.URLByDeletingPathExtension.lastPathComponent);
  } catch (e) {
    return '';
  }
}

function shellQuote(s) {
  return "'" + String(s).replace(/'/g, "'\\''") + "'";
}

function openNew(browser, url) {
  const app = Application.currentApplication();
  app.includeStandardAdditions = true;
  const target = browser ? '-a ' + shellQuote(browser) + ' ' : '';
  app.doShellScript('/usr/bin/open ' + target + shellQuote(url));
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Collects { button, title } for every tab button under el, without entering web pages.
function firefoxTabs(el, depth) {
  const roles = el.uiElements.role();
  const titles = roles.indexOf('AXRadioButton') !== -1 ? el.uiElements.title() : [];
  let found = [];
  roles.forEach(function (role, i) {
    if (role === 'AXRadioButton') {
      found.push({ button: el.uiElements[i], title: String(titles[i] || '') });
    } else if (depth > 0 && ['AXGroup', 'AXToolbar', 'AXTabGroup', 'AXSplitGroup'].indexOf(role) !== -1) {
      found = found.concat(firefoxTabs(el.uiElements[i], depth - 1));
    }
  });
  return found;
}

// Firefox has no AppleScript access to tabs, so press the tab through macOS Accessibility.
// That exposes titles, not URLs: Jira issue pages are titled "[ABC-123] Summary - Jira".
function focusFirefox(bundleId, key) {
  const proc = Application('System Events').processes.whose({ bundleIdentifier: bundleId })()[0];
  if (!proc) return false;
  // Shows the macOS permission prompt if access is missing.
  if (!$.AXIsProcessTrustedWithOptions($({ AXTrustedCheckOptionPrompt: true }))) {
    throw new Error('Alfred needs Accessibility permission to switch Firefox tabs');
  }

  const issueTitle = new RegExp('^\\[' + escapeRe(key) + '\\]', 'i');
  const codeReview = /(pull|merge) request/i; // PR pages are often titled "[ABC-123] ..." too
  const matches = [];
  proc.windows().forEach(function (win) {
    firefoxTabs(win, 6).forEach(function (tab) {
      if (issueTitle.test(tab.title)) matches.push({ win: win, button: tab.button, title: tab.title });
    });
  });
  const match = matches.filter(function (m) { return / - Jira$/i.test(m.title); })[0] ||
    matches.filter(function (m) { return !codeReview.test(m.title); })[0];
  if (!match) return false;

  try { match.win.attributes.byName('AXMinimized').value = false; } catch (e) {}
  match.button.actions.byName('AXPress').perform();
  try { match.win.actions.byName('AXRaise').perform(); } catch (e) {}
  proc.frontmost = true;
  return true;
}

function focusExisting(browser, key) {
  if (FIREFOX[browser]) return focusFirefox(FIREFOX[browser], key);

  const isChromium = CHROMIUM.indexOf(browser) !== -1;
  const isSafari = SAFARI.indexOf(browser) !== -1;
  if (!isChromium && !isSafari) return false;

  const app = Application(browser);
  if (!app.running()) return false;

  // Exact issue page first (/browse/KEY), then boards/filters showing the issue (selectedIssue=KEY).
  const k = escapeRe(key);
  const patterns = [
    new RegExp('/browse/' + k + '(?![0-9])', 'i'),
    new RegExp('[?&]selectedIssue=' + k + '(?![0-9])', 'i'),
  ];

  const windows = app.windows();
  const urls = windows.map(function (w) {
    try { return w.tabs.url(); } catch (e) { return []; }
  });

  for (const re of patterns) {
    for (let w = 0; w < windows.length; w++) {
      for (let t = 0; t < urls[w].length; t++) {
        const u = urls[w][t];
        if (!u || !re.test(String(u))) continue;
        const win = windows[w];
        if (isSafari) {
          try { win.miniaturized = false; } catch (e) {}
          win.currentTab = win.tabs[t];
        } else if (browser === 'Arc') {
          win.tabs[t].select();
        } else {
          try { win.minimized = false; } catch (e) {}
          win.activeTabIndex = t + 1;
        }
        try { win.index = 1; } catch (e) {}
        app.activate();
        return true;
      }
    }
  }
  return false;
}

// Returns the issue key for what was typed or pasted, or null for a URL with no key in it.
function parseKey(input, defaultProject) {
  // Where Jira puts the key in its URLs. Checked first, because other parts can look like keys.
  const inJiraUrl = input.match(/(?:\/browse\/|[?&]selectedIssue=)([A-Za-z][A-Za-z0-9_]*-\d+)/i);
  if (inJiraUrl) return inJiraUrl[1].toUpperCase();

  // Never read the key out of a URL's host name (jira-2.example.com).
  const host = /^https?:\/\/[^/?#]+/i;
  const m = input.replace(host, '').match(/[A-Za-z][A-Za-z0-9_]*-\d+/);
  if (m) return m[0].toUpperCase();
  if (host.test(input)) return null;

  if (/^\d+$/.test(input) && defaultProject) return defaultProject.toUpperCase() + '-' + input;
  return input.toUpperCase();
}

function run(argv) {
  const input = (argv[0] || '').trim();
  const base = env('jira_base_url').replace(/\/+$/, '');
  if (!base) return 'Set the Jira server URL in the workflow configuration first.';
  if (!input) return 'Type an issue key, e.g. jira ABC-123';

  const key = parseKey(input, env('default_project'));
  if (!key) return 'No issue key found in that URL.';

  const url = base + '/browse/' + encodeURIComponent(key);

  let browser = env('browser');
  if (!browser || browser === 'default') browser = defaultBrowserName();

  try {
    if (focusExisting(browser, key)) return key;
  } catch (e) {
    // Permission missing or browser quirk: log it (visible in Alfred's debugger) and open a new tab.
    console.log('Could not switch to an existing tab: ' + e.message);
  }
  openNew(browser, url);
  return key;
}
