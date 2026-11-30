import postgres from "npm:postgres@3.4.5";
import { timingSafeEqual } from "node:crypto";
import { emptyCounts, recompute } from "./worker.ts";

// Scheduled every 3 hours by Supabase Cron (ADR-007). Only the scheduler's bearer secret may start it.
const secret = Deno.env.get("SURPRISE_ME_SECRET");
const databaseUrl = Deno.env.get("SURPRISE_ME_DATABASE_URL");
const sql = databaseUrl ? postgres(databaseUrl, { max: 1, prepare: false, ssl: "require", connect_timeout: 5 }) : null;
const bytes = new TextEncoder();

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!secret || !sql) return new Response(null, { status: 503 });
  const credential = bytes.encode(request.headers.get("Authorization") ?? "");
  const expected = bytes.encode("Bearer " + secret);
  if (credential.length !== expected.length || !timingSafeEqual(credential, expected)) {
    return new Response(null, { status: 401 });
  }

  const runId = crypto.randomUUID();
  const start = performance.now();
  const counts = emptyCounts();
  const summary = (status: "ok" | "error") => JSON.stringify({
    event: "surprise-me", runId, status, durationMs: Math.round(performance.now() - start), ...counts,
  });
  try {
    await recompute(sql, undefined, counts);
    console.log(summary("ok"));
    return Response.json({ runId, ...counts });
  } catch {
    console.error(summary("error"));
    return Response.json({ runId }, { status: 503 });
  }
});
