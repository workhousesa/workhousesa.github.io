// The Work House job board service (a Cloudflare Worker with one Durable Object that keeps the jobs).
//
// Public:
//   GET  /jobs              approved jobs that have not ended
//   POST /jobs              an employer sends a job; it waits for staff approval, and staff get a text message
// Staff (send the token from /login as "Authorization: Bearer <token>"):
//   POST /login   {password}             answers {token} that works for 12 hours
//   GET  /staff/jobs                     every job: waiting, approved, turned down
//   POST /staff/jobs/<id> {action, until}  action: approve | reject | remove.  until: YYYY-MM-DD, last day it shows
//
// Settings in Cloudflare (Settings > Variables and Secrets):
//   STAFF_PASSWORD   (secret)  the staff login password
//   TWILIO_SID, TWILIO_TOKEN (secrets), TWILIO_FROM, ALERT_TO   for the text message alert, e.g. +12105551234.
//   Without the Twilio settings everything works, only the text message is skipped.

const MAX = { biz: 80, title: 100, phone: 30, pay: 60, where: 80, details: 600 };
const DAY = 86400000;
const today = () => new Date().toISOString().slice(0, 10);
const addDays = n => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const clean = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);

export class JobStore {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, status TEXT NOT NULL, type TEXT NOT NULL,
      biz TEXT, title TEXT, phone TEXT, pay TEXT, place TEXT, details TEXT,
      posted TEXT, until TEXT, created INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS hits (k TEXT NOT NULL, t INTEGER NOT NULL)`);
  }
  // simple limiter: at most `max` events with key k in the last `ms`
  limited(k, max, ms) {
    const now = Date.now();
    this.sql.exec("DELETE FROM hits WHERE t < ?", now - DAY);
    const n = this.sql.exec("SELECT COUNT(*) AS n FROM hits WHERE k = ? AND t > ?", k, now - ms).one().n;
    if (n >= max) return true;
    this.sql.exec("INSERT INTO hits (k, t) VALUES (?, ?)", k, now);
    return false;
  }
  rows(where = "", ...args) {
    return this.sql.exec(`SELECT id, status, type, biz, title, phone, pay, place AS "where", details, posted, until, created FROM jobs ${where} ORDER BY created DESC`, ...args).toArray();
  }
  async fetch(request) {
    const { op, ...a } = await request.json();
    if (op === "limit") return Response.json({ limited: this.limited(a.k, a.max, a.ms) });
    if (op === "public") return Response.json(this.rows("WHERE status = 'approved' AND (until IS NULL OR until >= ?)", today()));
    if (op === "all") return Response.json(this.rows("WHERE status != 'removed'"));
    if (op === "add") {
      const waiting = this.sql.exec("SELECT COUNT(*) AS n FROM jobs WHERE status = 'pending'").one().n;
      if (waiting >= 200) return Response.json({ error: "full" }, { status: 429 });
      const j = a.job;
      this.sql.exec("INSERT INTO jobs (id, status, type, biz, title, phone, pay, place, details, posted, until, created) VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)",
        j.id, j.type, j.biz, j.title, j.phone, j.pay, j.where, j.details, Date.now());
      return Response.json({ ok: true });
    }
    if (op === "set") {
      const found = this.sql.exec("SELECT type FROM jobs WHERE id = ?", a.id).toArray()[0];
      if (!found) return Response.json({ error: "not found" }, { status: 404 });
      if (a.action === "approve") {
        const until = /^\d{4}-\d{2}-\d{2}$/.test(a.until || "") ? a.until : addDays(found.type === "day" ? 3 : 30);
        this.sql.exec("UPDATE jobs SET status = 'approved', posted = ?, until = ? WHERE id = ?", today(), until, a.id);
      } else if (a.action === "reject") this.sql.exec("UPDATE jobs SET status = 'rejected' WHERE id = ?", a.id);
      else if (a.action === "remove") this.sql.exec("UPDATE jobs SET status = 'removed' WHERE id = ?", a.id);
      else return Response.json({ error: "unknown action" }, { status: 400 });
      // forget turned-down and removed jobs after 30 days
      this.sql.exec("DELETE FROM jobs WHERE status IN ('rejected', 'removed') AND created < ?", Date.now() - 30 * DAY);
      return Response.json({ ok: true });
    }
    return Response.json({ error: "unknown op" }, { status: 400 });
  }
}

const store = (env, body) => env.JOBS.get(env.JOBS.idFromName("board")).fetch("https://store/", { method: "POST", body: JSON.stringify(body) });

// ---- staff sign-in: a signed ticket that ends after 12 hours (changing the password ends all tickets)
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function key(env) {
  return crypto.subtle.importKey("raw", enc.encode("workhouse-staff:" + env.STAFF_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function sign(env, text) { return b64(await crypto.subtle.sign("HMAC", await key(env), enc.encode(text))); }
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function staffOk(env, request) {
  if (!env.STAFF_PASSWORD) return false;
  const t = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const [exp, sig] = t.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  return same(sig, await sign(env, exp));
}

// ---- text message alert through Twilio
async function alertStaff(env, job) {
  if (!env.TWILIO_SID || !env.TWILIO_TOKEN || !env.TWILIO_FROM || !env.ALERT_TO) return;
  const kind = job.type === "day" ? "Day work" : "Job hire";
  const body = `Work House: new job post waiting for approval. ${kind}: ${job.title} (${job.biz}). Approve: ${env.SITE}staff-jobs.html`;
  await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(env.TWILIO_SID + ":" + env.TWILIO_TOKEN), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: env.ALERT_TO, From: env.TWILIO_FROM, Body: body.slice(0, 320) })
  }).catch(() => {});
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = [env.SITE, env.SITE_DEV].filter(Boolean).map(s => new URL(s).origin);
    const cors = {
      "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : allowed[0] || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    const json = (data, status = 200) => Response.json(data, { status, headers: { ...cors, "Cache-Control": "no-store" } });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const limited = async (k, max, ms) => (await (await store(env, { op: "limit", k, max, ms })).json()).limited;

    try {
      if (url.pathname === "/" && request.method === "GET") return json({ ready: true, staff: !!env.STAFF_PASSWORD, texts: !!(env.TWILIO_SID && env.ALERT_TO), settings: Object.keys(env).filter(k => k !== "JOBS").sort() }); // names only, never values

      if (url.pathname === "/jobs" && request.method === "GET") return json(await (await store(env, { op: "public" })).json());

      if (url.pathname === "/jobs" && request.method === "POST") {
        if (request.headers.get("Content-Type")?.includes("application/json") !== true) return json({ error: "send JSON" }, 415);
        if (origin && !allowed.includes(origin)) return json({ error: "not allowed" }, 403);
        const b = await request.json().catch(() => ({}));
        if (b.website) return json({ ok: true }); // a hidden field only robots fill in
        const job = {
          id: crypto.randomUUID(),
          type: b.type === "hire" ? "hire" : "day",
          biz: clean(b.biz, MAX.biz), title: clean(b.title, MAX.title), phone: clean(b.phone, MAX.phone),
          pay: clean(b.pay, MAX.pay), where: clean(b.where, MAX.where), details: clean(b.details, MAX.details)
        };
        if (!job.biz || !job.title || !job.phone || !job.pay || !job.where) return json({ error: "Please fill in every field." }, 400);
        if (!/\d{3}.*\d{4}/.test(job.phone)) return json({ error: "Please give a phone number." }, 400);
        if (await limited("post:" + ip, 5, 3600000)) return json({ error: "Too many posts. Please try again later or call us." }, 429);
        const r = await store(env, { op: "add", job });
        if (!r.ok) return json({ error: "The job board is full right now. Please call us." }, 429);
        ctx.waitUntil(alertStaff(env, job));
        return json({ ok: true });
      }

      if (url.pathname === "/login" && request.method === "POST") {
        if (!env.STAFF_PASSWORD) return json({ error: "Staff login is not set up yet." }, 503);
        if (await limited("login:" + ip, 8, 900000)) return json({ error: "Too many tries. Wait 15 minutes." }, 429);
        const { password } = await request.json().catch(() => ({}));
        if (typeof password !== "string" || !same(await sign(env, "check:" + password), await sign(env, "check:" + env.STAFF_PASSWORD)))
          return json({ error: "Wrong password." }, 401);
        const exp = String(Date.now() + 12 * 3600000);
        return json({ token: exp + "." + await sign(env, exp), until: Number(exp) });
      }

      if (url.pathname.startsWith("/staff/")) {
        if (!(await staffOk(env, request))) return json({ error: "Please log in again." }, 401);
        if (url.pathname === "/staff/jobs" && request.method === "GET") return json(await (await store(env, { op: "all" })).json());
        const m = url.pathname.match(/^\/staff\/jobs\/([0-9a-f-]{36})$/);
        if (m && request.method === "POST") {
          const { action, until } = await request.json().catch(() => ({}));
          const r = await store(env, { op: "set", id: m[1], action, until });
          return json(await r.json(), r.status);
        }
      }
      return json({ error: "not found" }, 404);
    } catch (e) {
      return json({ error: "Something went wrong. Please try again or call us." }, 500);
    }
  }
};
