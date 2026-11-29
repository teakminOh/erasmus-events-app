#!/usr/bin/env bash
# The CI container has seeded students and events. Never run against a shared database.
set -euo pipefail
db=postgresql://postgres:ci-only@localhost:5432/postgres
api=http://localhost:8080/api/v1
student=00000000-0000-0000-0000-000000000104
event=00000000-0000-0000-0000-000000000401
psql "$db" -v ON_ERROR_STOP=1 -v student="$student" -v event="$event" <<'SQL'
begin;
set local role core_api;
update core.users set departure_date = current_date + 90 where id = :'student';
insert into core.subscriptions (user_id, event_id) values (:'student', :'event');
set local role surprise_me;
do $$
begin
    if has_table_privilege(current_user, 'core.users', 'SELECT')
        or has_table_privilege('core_api', 'ai.recommendations', 'INSERT')
        or has_table_privilege('core_api', 'core.v_student_profile', 'SELECT') then
        raise exception 'Recommendation role boundary is too broad';
    end if;
    if not exists (select from core.v_student_profile
        where student_id = '00000000-0000-0000-0000-000000000104' and subscribed_category_counts = '{}'::jsonb) then
        raise exception 'An opted-out student must have a profile with no subscription history';
    end if;
end $$;
insert into ai.recommendations (student_id, event_id, reason, fallback)
values (:'student', :'event', 'A different category', true);
commit;
SQL

login() {
  curl -fsS -H 'Content-Type: application/json' \
    -d "$(jq -nc --arg email "$1" '{email:$email,password:"skeleton-demo"}')" "$api/auth/login" | jq -er '.token'
}
token=$(login acceptance.student@uni-demo.pt)
other=$(login demo.student@uni-demo.pt)
picks() { curl -fsS -H "Authorization: Bearer $1" "$api/me/surprise-me"; }
picks "$token" | jq -e --arg id "$event" '.items | length == 1 and .[0].eventId == $id and .[0].fallback and .[0].reason != ""'
picks "$other" | jq -e '.items == []'
curl -fsS -X PUT -H "Authorization: Bearer $token" "$api/events/$event/hidden" >/dev/null
picks "$token" | jq -e '.items == []'
curl -fsS -X DELETE -H "Authorization: Bearer $token" "$api/events/$event/hidden" >/dev/null
psql "$db" -v ON_ERROR_STOP=1 -c "update core.users set departure_date = current_date where id = '$student'"
picks "$token" | jq -e '.items == []'
