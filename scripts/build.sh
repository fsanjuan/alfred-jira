#!/bin/sh
# Builds dist/Jira-Open-or-Focus.alfredworkflow and dist/jira-tab-focus-unsigned.zip
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir dist
(cd workflow && zip -q -X ../dist/Jira-Open-or-Focus.alfredworkflow info.plist jira.js)
(cd firefox-extension && zip -q -X ../dist/jira-tab-focus-unsigned.zip manifest.json background.js)
ls -l dist
