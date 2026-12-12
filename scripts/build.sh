#!/bin/sh
# Builds dist/Jira-Open-or-Focus.alfredworkflow
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir dist
(cd workflow && zip -q -X ../dist/Jira-Open-or-Focus.alfredworkflow info.plist jira.js)
ls -l dist
