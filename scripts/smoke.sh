#!/usr/bin/env bash
# Logs in as each demo role and requests a list of routes; prints status codes. Usage: scripts/smoke.sh [base] [routes...]
BASE=${BASE:-http://localhost:3100}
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
