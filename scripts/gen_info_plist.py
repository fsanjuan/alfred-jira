# Regenerates workflow/info.plist. Run from the repo root: python3 scripts/gen_info_plist.py
import plistlib
kw, sc = "2B6C8F0E-6C1A-4E39-9B57-6E3F7F0D2A11", "8D0A4C77-1E5B-4C0F-A1D2-3B9E5F6A7C22"
browsers = [("Default browser","default"),("Google Chrome","Google Chrome"),("Safari","Safari"),("Arc","Arc"),
            ("Brave","Brave Browser"),("Microsoft Edge","Microsoft Edge"),("Vivaldi","Vivaldi"),("Chromium","Chromium"),("Firefox (needs the Jira Tab Focus add-on)","Firefox")]
readme = """Type `jira ABC-123` to jump to that issue. If a tab with the issue is already open in the chosen browser, that tab and its window come to the front; otherwise a new tab opens.

Also accepts a pasted issue URL, and a bare number (e.g. `jira 123`) when a default project key is set.

Configure the Jira URL and browser under Configure Workflow. The first run asks to let Alfred control your browser: allow it (System Settings > Privacy & Security > Automation). Firefox can't be scripted for tabs: install the Jira Tab Focus add-on from the GitHub release and it will switch to the existing tab instead of keeping a duplicate."""
info = {
 "bundleid": "io.github.fsanjuan.alfred-jira",
 "name": "Jira: Open or Focus Issue",
 "description": "jira ABC-123: focus the open tab, or open a new one",
 "createdby": "fsanjuan", "version": "1.0", "category": "Productivity",
 "readme": readme, "webaddress": "https://github.com/fsanjuan/alfred-jira",
 "objects": [
  {"uid": kw, "type": "alfred.workflow.input.keyword", "version": 1,
   "config": {"keyword": "jira", "argumenttype": 0, "withspace": True,
              "text": "Open Jira issue {query}", "subtext": "Focus the open tab or open a new one"}},
  {"uid": sc, "type": "alfred.workflow.action.script", "version": 2,
   "config": {"type": 0, "scriptargtype": 1, "escaping": 0, "concurrently": False, "scriptfile": "",
              "script": '/usr/bin/osascript -l JavaScript ./jira.js "$1"'}},
 ],
 "connections": {kw: [{"destinationuid": sc, "modifiers": 0, "modifiersubtext": "", "vitoclose": False}]},
 "uidata": {kw: {"xpos": 40, "ypos": 40}, sc: {"xpos": 240, "ypos": 40}},
 "variablesdontexport": [],
 "userconfigurationconfig": [
  {"variable": "jira_base_url", "type": "textfield", "label": "Jira URL",
   "description": "Your Jira server, e.g. https://jira.example.com or https://yourco.atlassian.net",
   "config": {"default": "", "placeholder": "https://yourco.atlassian.net", "required": True, "trim": True}},
  {"variable": "browser", "type": "popupbutton", "label": "Browser",
   "description": "Browser to search for open tabs and to open new ones in",
   "config": {"default": "default", "pairs": [[a, b] for a, b in browsers]}},
  {"variable": "default_project", "type": "textfield", "label": "Default project",
   "description": "Optional. With e.g. ABC set, `jira 123` opens ABC-123",
   "config": {"default": "", "placeholder": "ABC", "required": False, "trim": True}},
 ],
}
plistlib.dump(info, open("workflow/info.plist", "wb"))
