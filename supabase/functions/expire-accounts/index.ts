import postgres from "npm:postgres@3.4.5";
import { timingSafeEqual } from "node:crypto";
import { coreApi, emptyCounts, run } from "./worker.ts";

// Scheduled every night by Supabase Cron (F18, ADR-012). Only the scheduler's bearer secret may start it.
const secret = Deno.env.get("EXPIRE_ACCOUNTS_SECRET");
const databaseUrl = Deno.env.get("EXPIRE_ACCOUNTS_DATABASE_URL");
const internalSecret = Deno.env.get("INTERNAL_CALL_SECRET");
// The internal secret is only ever sent to a plain https origin.
const origin = Deno.env.get("CORE_API_URL") ?? "";
const api = /^https:\/\/[a-zA-Z0-9.-]+$/.test(origin) ? origin : "";
const sql = databaseUrl ? postgres(databaseUrl, { max: 1, prepare: false, ssl: "require", connect_timeout: 5 }) : null;
const bytes = new TextEncoder();

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!secret || !internalSecret || !api || !sql) return new Response(null, { status: 503 });
  const credential = bytes.encode(request.headers.get("Authorization") ?? "");
  const expected = bytes.encode("Bearer " + secret);
  if (credential.length !== expected.length || !timingSafeEqual(credential, expected)) {
    return new Response(null, { status: 401 });
  }

  const runId = crypto.randomUUID();
  const start = performance.now();
  const counts = emptyCounts();
  const summary = (status: "ok" | "error") => JSON.stringify({
    event: "expire-accounts", runId, status, durationMs: Math.round(performance.now() - start), ...counts,
  });
  try {
    await run(sql, coreApi(api, internalSecret), counts);
    console.log(summary("ok"));
    return Response.json({ runId, ...counts });
  } catch {
    console.error(summary("error"));
    return Response.json({ runId }, { status: 503 });
  }
});
