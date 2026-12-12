# alfred-jira

Alfred workflow: `jira ABC-123` focuses the browser tab that already shows that Jira issue, or opens a new tab. See README.md for how to use it.

## Status

- Originally written in a Claude cloud session. Firefox tab switching was confirmed working on Felix's Mac (Firefox 154, 2026-12-12). Felix also tested Chrome and Safari successfully. **Arc and the other browsers have not been tested yet.**
- Public on GitHub as `fsanjuan/alfred-jira`. The README and the plist `webaddress` use that name, so update them if it changes. Pushing a `v*` tag publishes a release.

## Layout

- `workflow/jira.js` is the JXA script that does all the work. Alfred runs it via bash: `/usr/bin/osascript -l JavaScript ./jira.js "$1"`.
- `workflow/info.plist` is **generated** by `scripts/gen_info_plist.py`. Edit the generator, not the plist. The object UIDs are fixed so diffs stay stable.
- `test/jira.test.js` runs `jira.js` in Node with `$`, `ObjC` and `Application` faked. `.github/workflows/test.yml` runs it on PRs and pushes to `main`, along with shellcheck, actionlint and a build that's attached to the run. `release.yml` runs the same checks before publishing.
- `scripts/build.sh` zips the workflow into `dist/`. `.github/workflows/release.yml` builds and attaches it on `v*` tags. The tag must match `version` in the generator.

## Design decisions

- **Config** comes from Alfred User Configuration, which Alfred passes as env vars: `jira_base_url` (required), `browser` (`default` means the system default browser via NSWorkspace; other values are app names like "Google Chrome" or "Brave Browser"), and `default_project` (optional, so `jira 123` becomes `ABC-123`).
- **Key parsing:** strict, so a typo never opens the wrong issue. Accepted: `KEY-123` or `key 123` as the whole input, a bare number with a default project, or a pasted URL (no spaces). In a URL, a key after `/browse/` or `selectedIssue=` wins, and the host name is never read. Pasted ticket titles are deliberately rejected.
- **Input** is an Alfred Script Filter: `jira.js --filter` returns one row, invalid (Enter does nothing) when there's no key. It runs as you type, so it must not script any app. A valid row passes the key to `jira.js`.
- **Tab matching:** first `/browse/KEY`, then `?selectedIssue=KEY` (boards). It uses a `(?![0-9])` lookahead so ABC-12 doesn't match ABC-123, and is case-insensitive.
- **Focusing:** Chromium browsers use `activeTabIndex` plus `window.index = 1`. Safari uses `currentTab`. Arc uses `tab.select()`. Then `activate()`. If anything throws (for example, no Automation permission), it falls back to opening a new tab with `open -a <browser> <url>`.
- **Firefox approach:** Firefox has no AppleScript tab access, so `focusFirefox` walks its Accessibility tree through System Events and performs `AXPress` on the tab's `AXRadioButton`. Alfred needs the Accessibility permission plus Automation for System Events. Only titles are available, so it matches `^\[KEY\]`, preferring titles ending in "- Jira" and skipping pull/merge requests. Boards (`selectedIssue`) can't be matched.
  - This replaced a companion WebExtension (see the first commit), which needed Mozilla signing and a separate install.
  - Possible extension: Firefox's `sessionstore-backups/recovery.jsonlz4` has tab URLs, but it lags behind by several seconds.
- **Errors** are logged with `console.log`, which shows up in Alfred's workflow debugger.

## Testing

- Run `node --test`. The fakes encode what we assume browsers do, so a pass doesn't show that a real browser works. The `macos` CI job also runs the real script in ways that open nothing. Check syntax on a Mac with `osacompile -l JavaScript -o "$TMPDIR/x.scpt" workflow/jira.js` and `plutil -lint workflow/info.plist`.
- Test Firefox switching through Alfred, not by running `osascript` from a terminal or editor: macOS applies the Accessibility permission of the app that launched it, so it fails with "not allowed assistive access" unless that app has it too.
- After `./scripts/build.sh`, double-click `dist/Jira-Open-or-Focus.alfredworkflow` to replace the installed copy. Edits in the repo don't reach Alfred until then.

## Repository rules

Set as GitHub rulesets (Settings > Rules), so they aren't visible in the code.

- **`main`** only changes through a PR, with `lint`, `test` and `macos` passing on an up-to-date branch. No approvals are required, force pushes and deletion are blocked, and nobody can bypass it.
- **If you rename a job in `test.yml`,** update the required checks in the ruleset too, or PRs will wait forever for the old name.
- **`v*` tags** can't be moved or deleted. If a release has bad code, publish a new version. A mistyped tag can only be removed by disabling the tag ruleset for a moment.
- Merged branches are deleted automatically.

## Still to verify on the Mac

1. Check that the User Configuration fields show up (the `popupbutton` format for the Browser setting was written from memory).
2. Arc: check that `win.tabs` and `tab.select()` behave as expected.

## Next ideas (not done)

- A workflow icon (`icon.png` in `workflow/`).
