#!/usr/bin/env bash
# Read-only checks against the seeded PostgreSQL container.
set -euo pipefail
api=http://localhost:8080/api/v1
token=$(curl -fsS -H 'Content-Type: application/json' \
  -d '{"email":"acceptance.student@uni-demo.pt","password":"skeleton-demo"}' "$api/auth/login" | jq -er '.token')
search() { curl -fsSG -H "Authorization: Bearer $token" "$api/events" "$@"; }
culture=00000000-0000-0000-0000-000000000203
sports=00000000-0000-0000-0000-000000000202
filters=(--data-urlencode "category=$culture" --data-urlencode "category=$sports" --data-urlencode maxPrice=0)
search "${filters[@]}" --data-urlencode 'q=SUBTITLES' --data-urlencode 'place=union' |
  jq -e '[.items[].title] == ["Portuguese Movie Night"]'
cursor=$(search "${filters[@]}" --data-urlencode limit=1 | jq -er 'select(.items[0].title == "Futsal Tournament") | .nextCursor')
search "${filters[@]}" --data-urlencode limit=1 --data-urlencode "cursor=$cursor" |
  jq -e '.nextCursor == null and [.items[].title] == ["Portuguese Movie Night"]'
search --data-urlencode 'q=%' | jq -e '.items == []'
event=00000000-0000-0000-0000-000000000403
for method in PUT PUT; do
  curl -fsS -X "$method" -H "Authorization: Bearer $token" "$api/events/$event/hidden" | jq -e '.hidden == true'
done
search --data-urlencode 'q=subtitles' | jq -e '.items == []'
other=$(curl -fsS -H 'Content-Type: application/json' \
  -d '{"email":"demo.student@uni-demo.pt","password":"skeleton-demo"}' "$api/auth/login" | jq -er '.token')
curl -fsS -H "Authorization: Bearer $other" "$api/events?q=subtitles" | jq -e --arg id "$event" '.items[0].id == $id'
for method in DELETE DELETE; do
  curl -fsS -X "$method" -H "Authorization: Bearer $token" "$api/events/$event/hidden" | jq -e '.hidden == false'
done
search --data-urlencode 'q=subtitles' | jq -e --arg id "$event" '.items[0].id == $id'
