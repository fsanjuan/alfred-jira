// Open a Jira issue in the browser, focusing an existing tab if one is already open.
// Usage: osascript -l JavaScript jira.js <ISSUE-KEY | number | issue URL>
ObjC.import('stdlib');
ObjC.import('AppKit');

const CHROMIUM = ['Google Chrome', 'Google Chrome Beta', 'Google Chrome Canary', 'Chromium',
  'Brave Browser', 'Microsoft Edge', 'Vivaldi', 'Opera', 'Arc'];
const SAFARI = ['Safari', 'Safari Technology Preview'];

function env(name) {
  const v = $.getenv(name);
  return v ? String(v).trim() : '';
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

function focusExisting(browser, key) {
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

function run(argv) {
  const input = (argv[0] || '').trim();
  const base = env('jira_base_url').replace(/\/+$/, '');
  if (!base) return 'Set the Jira server URL in the workflow configuration first.';
  if (!input) return 'Type an issue key, e.g. jira ABC-123';

  let key;
  const m = input.match(/([A-Za-z][A-Za-z0-9_]*-\d+)/);
  if (m) {
    key = m[1].toUpperCase();
  } else if (/^\d+$/.test(input) && env('default_project')) {
    key = env('default_project').toUpperCase() + '-' + input;
  } else {
    key = input.toUpperCase();
  }

  const url = base + '/browse/' + encodeURIComponent(key);

  let browser = env('browser');
  if (!browser || browser === 'default') browser = defaultBrowserName();

  try {
    if (focusExisting(browser, key)) return key;
  } catch (e) {
    // Automation permission missing or browser quirk: fall back to opening a new tab.
  }
  openNew(browser, url);
  return key;
}
