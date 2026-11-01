#!/usr/bin/env bash
# Smoke test for a running Core API: sends the walking-skeleton requests and checks the answers.
# Usage: scripts/smoke.sh <core-api base url>   e.g. scripts/smoke.sh http://localhost:8080
# Uses the demo account loaded at startup (core-api DemoData). Leaves no data behind, so it can be re-run.
set -euo pipefail

API="${1:?usage: smoke.sh <core-api base url>}"
API="${API%/}"
EMAIL="${SMOKE_EMAIL:-demo.student@uni-demo.pt}"
PASSWORD="${SMOKE_PASSWORD:-skeleton-demo}"
failures=0

# request <method> <path> [body] [token] -> sets STATUS and BODY
request() {
  local method="$1" path="$2" body="${3:-}" token="${4:-}" out
  local args=(-s -X "$method" -w $'\n%{http_code}' --max-time 90 -H "Content-Type: application/json")
  [[ -n "$token" ]] && args+=(-H "Authorization: Bearer $token")
  [[ -n "$body" ]] && args+=(-d "$body")
  out="$(curl "${args[@]}" "$API$path")" || true
  STATUS="${out##*$'\n'}"
  BODY="${out%$'\n'*}"
}

check() {
  local name="$1" expected_status="$2" expected_text="$3"
  if [[ "$STATUS" == "$expected_status" && "$BODY" == *"$expected_text"* ]]; then
    echo "PASS  $name ($STATUS)"
  else
    echo "FAIL  $name: expected $expected_status containing '$expected_text', got $STATUS: $BODY"
    failures=$((failures + 1))
  fi
}

# The first request may wake up a sleeping free-plan service (ADR-018), hence the long --max-time.
request GET /actuator/health
check "health check is UP" 200 '"status":"UP"'

request GET /api/v1/events
check "events without a token are refused" 401 '"code":"UNAUTHORIZED"'

request POST /api/v1/auth/login "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}"
check "login with a wrong password is refused" 401 '"code":"INVALID_CREDENTIALS"'

request POST /api/v1/auth/login "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}"
check "login with the demo student" 200 '"token"'
TOKEN="$(sed -n 's/.*"token":"\([^"]*\)".*/\1/p' <<<"$BODY")"

request GET "/api/v1/events?limit=10" "" "$TOKEN"
check "events feed" 200 '"title"'
EVENT_ID="$(sed -n 's/^{"items":\[{"id":"\([^"]*\)".*/\1/p' <<<"$BODY")"

request DELETE "/api/v1/events/$EVENT_ID/subscription" "" "$TOKEN"   # start clean
request PUT "/api/v1/events/$EVENT_ID/subscription" "" "$TOKEN"
check "subscribe to the first event" 200 '"subscribed":true'

request PUT "/api/v1/events/$EVENT_ID/subscription" "" "$TOKEN"
check "subscribing twice is refused" 409 '"code":"ALREADY_SUBSCRIBED"'

request DELETE "/api/v1/events/$EVENT_ID/subscription" "" "$TOKEN"
check "unsubscribe" 200 '"subscribed":false'

if (( failures > 0 )); then
  echo "$failures smoke check(s) failed"
  exit 1
fi
echo "All smoke checks passed"
