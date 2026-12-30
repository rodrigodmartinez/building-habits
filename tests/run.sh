#!/bin/sh
# Every check. Needs Node, and Python with Playwright: pip install playwright && playwright install chromium
cd "$(dirname "$0")/.." && node build.mjs && node tests/rules.js | grep -v '^ok' || exit 1
for f in basics light_weeks bad_habits focus_notes reminder finish_line tasks schedule quotes sync screens; do
  printf '%s: ' $f; timeout 400 python3 tests/$f.py > /tmp/bh-$f.log 2>&1; r=$(grep 'passed\|FAIL\|waited\|WIDE\|ERR' /tmp/bh-$f.log | tail -1); echo "${r:-$(tail -1 /tmp/bh-$f.log)}"
done
