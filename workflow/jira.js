// Open a Jira issue in the browser, focusing an existing tab if one is already open.
// Usage: osascript -l JavaScript jira.js <ISSUE-KEY | "PROJECT number" | number | issue URL>
//        osascript -l JavaScript jira.js --filter <same>   (what Alfred shows while you type)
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

const HINT = 'Try jira TEST-1234 or jira test 1234';

// Returns the issue key for what was typed or pasted, or null if it isn't clearly one issue.
// Anything extra is rejected, so that a typo never opens the wrong issue.
function parseKey(input, defaultProject) {
  // Typed: test-1234 or test 1234.
  const typed = input.match(/^([A-Za-z][A-Za-z0-9_]*)(?:-|\s+)(\d+)$/);
  if (typed) return (typed[1] + '-' + typed[2]).toUpperCase();
  if (/^\d+$/.test(input)) return defaultProject ? defaultProject.toUpperCase() + '-' + input : null;

  // Otherwise it has to be a pasted URL, and those have no spaces.
  if (/\s/.test(input)) return null;

  // Where Jira puts the key in its URLs. Checked first, because other parts can look like keys.
  const inJiraUrl = input.match(/(?:\/browse\/|[?&]selectedIssue=)([A-Za-z][A-Za-z0-9_]*-\d+)/i);
  if (inJiraUrl) return inJiraUrl[1].toUpperCase();

  // Never read the key out of a URL's host name (jira-2.example.com).
  const host = /^https?:\/\/[^/?#]+/i;
  if (!host.test(input)) return null;
  const m = input.replace(host, '').match(/[A-Za-z][A-Za-z0-9_]*-\d+/);
  return m ? m[0].toUpperCase() : null;
}

// Either the key to open, or what is wrong and how to fix it.
function interpret(input) {
  if (!env('jira_base_url')) {
    return { error: 'Set the Jira URL first', help: 'Choose Configure Workflow in Alfred Preferences' };
  }
  if (!input) return { error: 'Type an issue key', help: HINT };
  const key = parseKey(input, env('default_project'));
  return key ? { key: key } : { error: 'Not an issue key', help: HINT };
}

// The single row Alfred shows under the keyword. An invalid row does nothing on Enter.
function filterResults(input) {
  const r = interpret(input);
  const item = r.key
    ? { title: 'Open ' + r.key, subtitle: 'Focus the open tab, or open a new one', arg: r.key, valid: true }
    : { title: r.error, subtitle: r.help, valid: false };
  return JSON.stringify({ items: [item] });
}

function run(argv) {
  const filtering = argv[0] === '--filter';
  const input = (argv[filtering ? 1 : 0] || '').trim();
  if (filtering) return filterResults(input);

  const r = interpret(input);
  if (!r.key) return r.error + '. ' + r.help;
  const key = r.key;
  const base = env('jira_base_url').replace(/\/+$/, '');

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
