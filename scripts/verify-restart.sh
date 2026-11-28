#!/usr/bin/env bash
# Runs against the disposable core-api container and PostgreSQL service in CI.
set -euo pipefail
api=http://localhost:8080/api/v1
login() {
  curl -fsS -H 'Content-Type: application/json' -d '{"email":"acceptance.student@uni-demo.pt","password":"skeleton-demo"}' \
    "$api/auth/login" | jq -er '.token'
}
token="$(login)"
event="$(curl -fsS -H "Authorization: Bearer $token" "$api/events" | jq -er '.items[0].id')"
url="$api/events/$event"
details() { curl -fsS -H "Authorization: Bearer $token" "$url"; }
before="$(details | jq -er '.goingCount')"
# Two requests race for the same subscription.
join() { curl -sS -o /dev/null -w '%{http_code}\n' -X PUT -H "Authorization: Bearer $token" "$url/subscription"; }
codes="$( { join & join & wait; } | sort )"
[[ "$codes" == $'200\n409' ]]
docker restart core-api
for i in $(seq 1 60); do
  if curl -fsS http://localhost:8080/actuator/health >/dev/null; then break; fi
  sleep 2
done
token="$(login)"
details | jq -e --argjson before "$before" '.subscribed == true and .goingCount == ($before + 1)'
curl -fsS -X DELETE -H "Authorization: Bearer $token" "$url/subscription" |
  jq -e --argjson before "$before" '.subscribed == false and .goingCount == $before'
echo "PostgreSQL retained exactly one subscription across the restart."
