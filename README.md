# Jira: Open or Focus Issue (Alfred workflow)

Type `jira ABC-123` in [Alfred](https://www.alfredapp.com/). If that issue is already open in a browser tab, the tab and its window come to the front. If not, it opens in a new tab.

- Works with Chrome, Safari, Arc, Brave, Edge, Vivaldi and Chromium out of the box, and with Firefox through a small companion add-on.
- Keys are case-insensitive: `jira abc-123` works.
- Paste a full issue URL instead of a key, or set a default project and type just `jira 123`.
- Matches the issue page (`/browse/ABC-123`) first, then boards showing it (`?selectedIssue=ABC-123`). `ABC-12` never matches `ABC-123`.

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

Firefox has no AppleScript access to its tabs, so the workflow opens the issue in Firefox and the **Jira Tab Focus** add-on takes over. When a new tab opens on an issue that is already open in another tab, the add-on switches to the existing tab and closes the new one.

Install `jira-tab-focus.xpi` from the [latest release](../../releases/latest) by opening it in Firefox.

Good to know:
- The add-on acts on any newly opened tab that leads to a Jira issue, whether it was opened from Alfred, Slack or a link. It doesn't touch tabs you navigate yourself, or tabs Firefox restores at startup.
- It needs the "Access browser tabs" permission so it can read tab URLs. It sends nothing anywhere.
- The add-on also works in Chrome-based browsers, but you don't need it there.

## How it works

- `workflow/jira.js` (JXA) reads the configuration from Alfred's environment, normalises the key, looks through the tabs of the chosen browser and focuses a match. If there's no match, it runs `open -a <browser> <url>`.
- `firefox-extension/` is a Manifest V3 WebExtension with one background script.

## Development

```sh
python3 scripts/gen_info_plist.py   # regenerate workflow/info.plist after changing settings
./scripts/build.sh                  # build dist/*.alfredworkflow and the unsigned add-on zip
```

To try the add-on unsigned, go to `about:debugging` › This Firefox › Load Temporary Add-on and pick `firefox-extension/manifest.json`.

### Releasing

Push a `v*` tag. The release workflow builds the Alfred workflow and attaches it to a GitHub release. To include a signed Firefox add-on, add `AMO_JWT_ISSUER` and `AMO_JWT_SECRET` repository secrets. You can get them free at [addons.mozilla.org API keys](https://addons.mozilla.org/developers/addon/api/key/). Self-distributed add-ons are signed automatically, with no review queue. Bump `version` in `firefox-extension/manifest.json` for each signed release, because Mozilla won't sign the same version twice.

## License

MIT
