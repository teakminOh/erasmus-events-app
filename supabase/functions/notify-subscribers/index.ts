import postgres from "npm:postgres@3.4.5";
import { timingSafeEqual } from "node:crypto";
import { drain, emptyCounts, remind } from "./worker.ts";

const secret = Deno.env.get("NOTIFIER_SECRET");
const key = Deno.env.get("RESEND_API_KEY");
const from = Deno.env.get("NOTIFICATION_EMAIL_FROM");
const databaseUrl = Deno.env.get("NOTIFIER_DATABASE_URL");
// Optional: the student website, so emails link to the changed event (#45). Only a plain https origin is used.
const origin = Deno.env.get("STUDENT_WEB_ORIGIN") ?? "";
const site = /^https:\/\/[a-zA-Z0-9.-]+$/.test(origin) ? origin : "";
const sql = databaseUrl ? postgres(databaseUrl, { max: 1, prepare: false, ssl: "require", connect_timeout: 5 }) : null;
const bytes = new TextEncoder();

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!secret || !key || !from || !sql) return new Response(null, { status: 503 });
  const credential = bytes.encode(request.headers.get("Authorization") ?? "");
  const expected = bytes.encode("Bearer " + secret);
  if (credential.length !== expected.length || !timingSafeEqual(credential, expected)) {
    return new Response(null, { status: 401 });
  }

  const runId = crypto.randomUUID();
  const start = performance.now();
  const counts = emptyCounts();
  let reminders = 0;
  const summary = (status: "ok" | "error") => JSON.stringify({
    event: "notify-subscribers", runId, status, durationMs: Math.round(performance.now() - start), reminders, ...counts,
  });
  try {
    // Reminders can wait for the next run. The emails about changes can't.
    reminders = await remind(sql);
  } catch {
    console.error(JSON.stringify({ event: "queue-event-reminders", runId, status: "error" }));
  }
  try {
    await drain(sql, async (id, recipient, subject, text) => {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "Idempotency-Key": id },
        body: JSON.stringify({ from, to: recipient, subject, text }),
        signal: AbortSignal.timeout(8000),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error("Delivery unsuccessful");
    }, 25, counts, site);
    console.log(summary("ok"));
    return Response.json({ runId, ...counts });
  } catch {
    console.error(summary("error"));
    return Response.json({ runId }, { status: 503 });
  }
});
