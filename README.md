# Jira: Open or Focus Issue (Alfred workflow)

Type `jira ABC-123` in [Alfred](https://www.alfredapp.com/). If that issue is already open in a browser tab, the tab and its window come to the front. If not, it opens in a new tab.

- Works with Chrome, Safari, Arc, Brave, Edge, Vivaldi, Chromium and Firefox. No browser add-on needed.
- Keys are case-insensitive, and a space works in place of the dash: `jira abc-123` and `jira abc 123` both work.
- Alfred shows which issue will open as you type. Anything else, such as `jira abc 123 45`, shows the expected format and opens nothing.
- Paste a full issue URL instead of a key, or set a default project and type just `jira 123`.
- Matches the issue page (`/browse/ABC-123`) first, then boards showing it (`?selectedIssue=ABC-123`). Firefox matches on the tab title instead, [see below](#firefox). `ABC-12` never matches `ABC-123`.

## Install

1. Download `Jira-Open-or-Focus.alfredworkflow` from the [latest release](../../releases/latest) and double-click it. Requires Alfred 5 with the Powerpack.
2. Fill in the configuration:
   | Setting | Example | Notes |
   |---|---|---|
   | Jira URL | `https://yourco.atlassian.net` | Jira Cloud or Server/Data Center, including any context path (`https://host/jira`). |
   | Browser | Default browser | Uses your system default, or pick one. |
   | Default project | `ABC` | Optional. Lets you type `jira 123`. |
3. The first time you use it, macOS asks whether Alfred may control your browser. Click **OK**. To change this later: System Settings › Privacy & Security › Automation › Alfred.

### Firefox

Firefox doesn't let other apps read its tabs through AppleScript, so the workflow uses macOS Accessibility instead. Turn Alfred on in System Settings › Privacy & Security › **Accessibility**, and click **OK** when macOS asks whether Alfred may control **System Events**.

Accessibility shows tab titles, not addresses, so this works a little differently from other browsers:
- It looks for a tab whose title starts with the issue key, like `[ABC-123] Fix login - Jira`. Pull and merge requests titled the same way are skipped.
- An issue that is open on a board, or still loading, isn't recognised and opens in a new tab.
- Firefox windows in another Space or in full screen may not be found.

## Troubleshooting

If you keep getting a new tab for an issue that is already open:
1. Check the permissions under System Settings › Privacy & Security: **Automation** › Alfred for your browser (for Firefox, **System Events**), plus **Accessibility** › Alfred for Firefox.
2. Open the workflow in Alfred Preferences, click the bug icon to show the debugger, and run `jira ABC-123` again. If switching failed, the reason is logged there.

## How it works

- `workflow/jira.js` (JXA) reads the configuration from Alfred's environment, normalises the key, looks through the tabs of the chosen browser and focuses a match. If there's no match, it runs `open -a <browser> <url>`.
- For Firefox it finds and presses the tab through macOS Accessibility.

## Development

```sh
python3 scripts/gen_info_plist.py   # regenerate workflow/info.plist after changing settings
./scripts/build.sh                  # build dist/*.alfredworkflow
node --test                         # run the tests (Node 18 or later)
```

The tests fake macOS and the browsers, so they check the script's logic but not that a real browser behaves as expected.

### Releasing

Set `version` in `scripts/gen_info_plist.py`, regenerate the plist, and push a matching tag (version `1.0` is tag `v1.0`). The release workflow runs the tests, builds the Alfred workflow and attaches it to a GitHub release.

## License

MIT
