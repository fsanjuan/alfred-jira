// When a *new* tab navigates to a Jira issue (…/browse/KEY-123) that is already
// open in another tab, focus the existing tab and close the new one.
// Tabs you navigate yourself are never touched: only freshly opened tabs are checked.

const FRESH_MS = 15000;
const fresh = new Map(); // tabId -> time created
// Ignore the burst of tabs Firefox restores at startup, so restored duplicates are left alone.
const startedAt = Date.now();
const STARTUP_GRACE_MS = 10000;

function issueId(url) {
  if (!url) return null;
  const m = url.match(/^(https?:\/\/[^/?#]+)((?:\/[^/?#]+)*?)\/browse\/([A-Za-z][A-Za-z0-9_]*-\d+)(?=$|[/?#])/);
  return m ? (m[1] + m[2] + '/browse/' + m[3]).toLowerCase() : null;
}

async function dedupe(tab, url) {
  const id = issueId(url);
  if (!id) return;
  const tabs = await browser.tabs.query({});
  const existing = tabs
    .filter((t) => t.id !== tab.id && issueId(t.url) === id)
    .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
  if (!existing) return;
  fresh.delete(tab.id);
  await browser.tabs.update(existing.id, { active: true });
  await browser.windows.update(existing.windowId, { focused: true });
  await browser.tabs.remove(tab.id);
}

browser.tabs.onCreated.addListener((tab) => {
  if (Date.now() - startedAt < STARTUP_GRACE_MS) return;
  fresh.set(tab.id, Date.now());
  if (tab.url && tab.url !== 'about:blank') dedupe(tab, tab.url).catch(console.error);
});

browser.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (!info.url) return;
  const born = fresh.get(tabId);
  if (born === undefined) return;
  if (Date.now() - born > FRESH_MS) { fresh.delete(tabId); return; }
  if (info.url === 'about:blank') return;
  // First real URL of a fresh tab: check it, then stop treating the tab as fresh.
  dedupe(tab, info.url).catch(console.error).finally(() => fresh.delete(tabId));
});

browser.tabs.onRemoved.addListener((tabId) => fresh.delete(tabId));
