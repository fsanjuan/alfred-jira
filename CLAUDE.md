# alfred-jira

Alfred workflow: `jira ABC-123` focuses the browser tab that already shows that Jira issue, or opens a new tab. There's also a companion Firefox add-on, because Firefox doesn't let other apps see its tabs. See README.md for how to use it.

## Status

- The whole thing was written in a Claude cloud session. **It has not been run on a Mac yet**: no osascript, no plutil, no Alfred import, no Firefox load. Only the JS syntax and the add-on's URL-matching regex were checked.
- No commits yet, and no GitHub remote. Felix plans to publish it as `fsanjuan/alfred-jira` later. The README, the plist `webaddress` and the add-on's gecko id already assume that name, so update them if the name changes.

## Layout

- `workflow/jira.js` is the JXA script that does all the work. Alfred runs it via bash: `/usr/bin/osascript -l JavaScript ./jira.js "$1"`.
- `workflow/info.plist` is **generated** by `scripts/gen_info_plist.py`. Edit the generator, not the plist. The object UIDs are fixed so diffs stay stable.
- `firefox-extension/` is a Manifest V3 add-on with a single `background.js` and the `tabs` permission only.
- `scripts/build.sh` zips both into `dist/`. `.github/workflows/release.yml` builds and attaches them on `v*` tags, and signs the add-on through AMO when the `AMO_JWT_ISSUER`/`AMO_JWT_SECRET` secrets are set.

## Design decisions

- **Config** comes from Alfred User Configuration, which Alfred passes as env vars: `jira_base_url` (required), `browser` (`default` means the system default browser via NSWorkspace; other values are app names like "Google Chrome" or "Brave Browser"), and `default_project` (optional, so `jira 123` becomes `ABC-123`).
- **Key parsing:** the first `[A-Za-z][A-Za-z0-9_]*-\d+` in the input wins, so pasted URLs work. The key is uppercased.
- **Tab matching:** first `/browse/KEY`, then `?selectedIssue=KEY` (boards). It uses a `(?![0-9])` lookahead so ABC-12 doesn't match ABC-123, and is case-insensitive.
- **Focusing:** Chromium browsers use `activeTabIndex` plus `window.index = 1`. Safari uses `currentTab`. Arc uses `tab.select()`. Then `activate()`. If anything throws (for example, no Automation permission), it falls back to opening a new tab with `open -a <browser> <url>`.
- **Firefox approach:** the workflow just runs `open -a Firefox <url>`. The add-on spots a *freshly created* tab whose first URL is a Jira issue that's already open elsewhere, focuses the existing tab and closes the new one. It deliberately ignores tabs created in the first 10 seconds after startup (session restore) and tabs you navigate yourself. It acts on any host's `/browse/KEY`, so it isn't limited to the configured Jira.
  - Alternatives considered: native messaging plus a local socket (much more moving parts) and UI scripting (fragile). Both were rejected.
  - Release Firefox only installs **signed** add-ons, so use unlisted AMO signing. For local testing, use about:debugging › Load Temporary Add-on.

## Things to verify first on the Mac

1. `osacompile -l JavaScript -o /tmp/x.scpt workflow/jira.js` and `plutil -lint workflow/info.plist`.
2. Import the workflow and check that the User Configuration fields show up (the `popupbutton` format for the Browser setting was written from memory).
3. Chrome/Safari: the first run should trigger the Automation prompt. Test with the issue's tab in a non-front window.
4. Arc: check that `win.tabs` and `tab.select()` behave as expected.
5. Firefox: load the add-on temporarily and run `jira KEY` twice. The second run should end on the original tab.

## Next ideas (not done)

- A workflow icon (`icon.png` in `workflow/`).
- Possibly a Script Filter that shows the resolved key/URL before running.
