#!/usr/bin/env bash
# Logs in as each demo role and requests a list of routes; prints status codes. Needs both servers running: BASE is the frontend URL. Usage: BASE=http://localhost:3000 source scripts/smoke.sh
BASE=${BASE:-http://localhost:3000}
check() { # email route...
  local email=$1; shift; local jar; jar=$(mktemp)
  curl -s -c "$jar" -o /dev/null "$BASE/api/auth/demo?email=$email"
  for r in "$@"; do
    code=$(curl -s -b "$jar" -o /tmp/smoke.html -w "%{http_code}" "$BASE$r")
    err=$(grep -o 'Application error\|Unhandled Runtime Error\|Internal Server Error' /tmp/smoke.html | head -1)
    echo "$code $email $r $err"
  done
  rm -f "$jar"
}
# deal_tabs email source-page tabs... : finds /deals/ links on source page and requests each tab
deal_tabs() {
  local email=$1 src=$2; shift 2; local jar; jar=$(mktemp)
  curl -s -c "$jar" -o /dev/null "$BASE/api/auth/demo?email=$email"
  for d in $(curl -s -b "$jar" "$BASE$src" | grep -o '/deals/[0-9a-f-]\{36\}' | sort -u | head -6); do
    local line="$email $d:"
    for t in "$@"; do line="$line $t=$(curl -s -b "$jar" -o /dev/null -w '%{http_code}' "$BASE$d?tab=$t")"; done
    echo "$line"
  done
}
