# Core API operating checks

The public `/actuator/health` endpoint shows overall status. In the PostgreSQL profile a failed connection makes the overall check and `/actuator/health/readiness` return 503. `/actuator/health/liveness` tracks the process. The local in-memory profile needs no database.

`GET /actuator/prometheus` requires a moderator bearer token. The shared test environment has seeded demo accounts. Treat its metrics as test data. Production must use real accounts and omit the demo profile.

| Indicator | PromQL over the previous five minutes |
|---|---|
| Requests per second | `sum(rate(http_server_requests_seconds_count[5m]))` |
| Server errors per second | `sum(rate(http_server_requests_seconds_count{status=~"5.."}[5m]))` |
| Login success fraction | `sum(rate(http_server_requests_seconds_count{uri="/api/v1/auth/login",status="200"}[5m])) / sum(rate(http_server_requests_seconds_count{uri="/api/v1/auth/login"}[5m]))` |
| Successful joins per second | `sum(rate(http_server_requests_seconds_count{uri="/api/v1/events/{id}/subscription",method="PUT",status="200"}[5m]))` |
| Feed p95 latency in seconds | `histogram_quantile(0.95, sum by (le) (rate(http_server_requests_seconds_bucket{uri="/api/v1/events",method="GET"}[5m])))` |

Every request returns `X-Request-Id`. A caller can supply a UUID to carry the same ID across services. The production JSON request log includes that ID, HTTP method, route template, status and duration. Use the ID from the browser response to find the matching Render log line.
