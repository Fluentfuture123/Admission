/**
 * Fluent Future - Email OTP authentication Worker
 * POST /send-otp    { "email": "..." }
 * POST /verify-otp  { "email": "...", "otp": "123456" }
 *
 * KV stores the hashed OTP (5 min TTL). A small Durable Object makes the cooldown,
 * attempt limit and single use atomic, which KV alone cannot guarantee.
 */
import { DurableObject } from "cloudflare:workers";

const ALLOWED_ORIGIN = "https://fluentfuture.edu.lk";
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const OTP_TTL = 300;            // seconds
const COOLDOWN_MS = 60_000;     // 1 code per email per minute
const DAILY_PER_EMAIL = 10;
const HOURLY_PER_IP = 30;       // send + verify calls from one IP
const MAX_ATTEMPTS = 5;         // wrong guesses per code
const SESSION_TTL = 90 * 86_400; // 90 days, renewed every day the parent opens the profile
const SITE = "https://fluentfuture.edu.lk";
const DB_URL = "https://fluent-future-academy-default-rtdb.asia-southeast1.firebasedatabase.app";
const MAX_BODY = 2048;

/* ---------------- Durable Object: atomic guard ---------------- */
export class OtpGuard extends DurableObject {
  async load() {
    return (await this.ctx.storage.get("s")) || { sends: [], hits: [], nonce: null, tries: 0 };
  }
  async save(s) {
    await this.ctx.storage.put("s", s);
    await this.ctx.storage.setAlarm(Date.now() + 25 * 3600_000);
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
  async reserveSend(nonce) {
    const s = await this.load(), now = Date.now();
    s.sends = s.sends.filter((t) => now - t < 86_400_000);
    const last = s.sends.at(-1) || 0;
    if (now - last < COOLDOWN_MS) return { ok: false, retry: Math.ceil((COOLDOWN_MS - (now - last)) / 1000) };
    if (s.sends.length >= DAILY_PER_EMAIL) return { ok: false, retry: Math.ceil((86_400_000 - (now - s.sends[0])) / 1000) };
    s.sends.push(now);
    s.nonce = nonce;
    s.tries = 0;
    await this.save(s);
    return { ok: true };
  }
  /** Counts a guess BEFORE it is checked, so parallel requests cannot skip the limit. */
  async attempt(nonce) {
    const s = await this.load();
    if (s.nonce !== nonce) return "gone";
    if (s.tries >= MAX_ATTEMPTS) return "locked";
    s.tries += 1;
    await this.save(s);
    return "ok";
  }
  /** Returns true exactly once per code. */
  async consume(nonce) {
    const s = await this.load();
    if (s.nonce !== nonce) return false;
    s.nonce = null;
    await this.save(s);
    return true;
  }
  async hit(limit) {
    const s = await this.load(), now = Date.now();
    s.hits = s.hits.filter((t) => now - t < 3600_000);
    if (s.hits.length >= limit) return false;
    s.hits.push(now);
    await this.save(s);
    return true;
  }
}

/* ---------------- crypto helpers ---------------- */
const encoder = new TextEncoder();
const b64url = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hex = (data) => Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, encoder.encode(message));
}

function generateOtp() {
  // Rejection sampling: every code 000000-999999 is equally likely.
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(6, "0");
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function signJwt(email, secret) {
  const iat = Math.floor(Date.now() / 1000);
  const header = b64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = b64url(encoder.encode(JSON.stringify({
    iss: "fluentfuture-otp", aud: ALLOWED_ORIGIN, sub: email, email,
    iat, exp: iat + SESSION_TTL, jti: crypto.randomUUID(),
  })));
  const signature = b64url(await hmac(secret, `${header}.${payload}`));
  return { token: `${header}.${payload}.${signature}`, expiresAt: iat + SESSION_TTL };
}

/** Firebase custom token, so database rules can tell which parent is signed in. */
async function firebaseToken(env, email, exp) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const iat = Math.floor(Date.now() / 1000);
  const part = (o) => b64url(encoder.encode(JSON.stringify(o)));
  const body = part({ alg: "RS256", typ: "JWT" }) + "." + part({
    iss: sa.client_email, sub: sa.client_email, iat, exp: iat + 3600,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    uid: "otp_" + hex(await crypto.subtle.digest("SHA-256", encoder.encode(email))),
    claims: { portalEmail: email, portalExp: exp },
  });
  return body + "." + b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(body)));
}

/* ---------------- parent profile: reads the academy's existing records ---------------- */
async function verifyJwt(token, secret) {
  const [h, p, sig] = String(token || "").split(".");
  if (!h || !p || !sig) return null;
  if (!safeEqual(b64url(await hmac(secret, `${h}.${p}`)), sig)) return null;
  try {
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0))));
    if (c.iss !== "fluentfuture-otp" || c.aud !== ALLOWED_ORIGIN || !c.email || c.exp <= Date.now() / 1000) return null;
    return c;
  } catch { return null; }
}

let cachedGoogle = { value: "", until: 0 };
async function googleToken(env) {
  if (cachedGoogle.until > Date.now() + 60_000) return cachedGoogle.value;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const iat = Math.floor(Date.now() / 1000);
  const part = (o) => b64url(encoder.encode(JSON.stringify(o)));
  const body = part({ alg: "RS256", typ: "JWT" }) + "." + part({
    iss: sa.client_email, aud: "https://oauth2.googleapis.com/token", iat, exp: iat + 3600,
    scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
  });
  const assertion = body + "." + b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(body)));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error("google token " + res.status);
  const j = await res.json();
  cachedGoogle = { value: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return cachedGoogle.value;
}

async function dbRead(env, path) {
  const res = await fetch(`${DB_URL}/${path}.json`, { headers: { Authorization: "Bearer " + (await googleToken(env)) }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error("db " + path + " " + res.status);
  return (await res.json()) || {};
}

const gradeNumber = (v) => {
  const m = String(v ?? "").trim().match(/^(?:(?:grade|class|std|standard)\s*[-.:]?\s*)?0*([1-9]|1[0-3])(?:st|nd|rd|th)?$/i);
  return m ? Number(m[1]) : 0;
};
const money = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const letter = (p) => (p >= 75 ? "A" : p >= 65 ? "B" : p >= 55 ? "C" : p >= 40 ? "S" : "F");
const httpsUrl = (u) => (typeof u === "string" && /^https:\/\/[^\s]+$/.test(u) && u.length < 2048 ? u : "");
const photoOf = (st) =>
  typeof st?.photoData === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(st.photoData) && st.photoData.length < 60_000
    ? st.photoData : httpsUrl(st?.photoUrl);

function classIdFor(sub, st, classes) {
  const n = gradeNumber(sub?.grade) || gradeNumber(st?.grade);
  const groups = {};
  for (const [id, c] of Object.entries(classes).sort(([a], [b]) => a.localeCompare(b))) {
    if (!c || typeof c !== "object") continue;
    const g = gradeNumber(c.admissionGrade) || gradeNumber(c.name) || gradeNumber(c.className);
    if (g && (!groups[g] || id === "grade_" + g)) groups[g] = id;
  }
  const assigned = String(st?.classId || sub?.classId || "");
  if (assigned && classes[assigned]) return assigned;
  if (groups[n]) return groups[n];
  let auto = n ? "grade_" + n : "";
  while (auto && Object.hasOwn(classes, auto)) auto += "_";
  return auto;
}

/** Pure function: turns the academy's raw records into what one parent may see. */
function buildFamily(email, db) {
  const want = String(email).trim().toLowerCase();
  const classes = db.classes || {};
  const children = [];
  for (const [id, sub] of Object.entries(db.submissions || {})) {
    if (!sub || sub.status === "Deleted" || String(sub.email || "").trim().toLowerCase() !== want) continue;
    const st = db.students?.[id] || {};
    const cid = classIdFor(sub, st, classes), cls = classes[cid] || {};
    const exams = Object.entries(db.assessments?.[cid] || {})
      .filter(([, e]) => e && e.scores && e.scores[id] != null && money(e.maxMarks) > 0)
      .map(([k, e]) => ({ id: k, title: String(e.examTitle || "Exam").slice(0, 80), date: e.date || "", max: money(e.maxMarks), score: money(e.scores[id]),
        percent: Math.round((100 * money(e.scores[id])) / money(e.maxMarks)) }))
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const avg = exams.length ? Math.round(exams.reduce((t, e) => t + e.percent, 0) / exams.length) : null;
    const attendance = {};
    for (const [date, row] of Object.entries(db.attendance?.[cid] || {})) if (row?.[id]?.status) attendance[date] = row[id].status;
    const plan = cls.activePlan || "main";
    const receipts = Object.values(db.fees || {}).filter((f) => f?.studentId === id)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((f) => ({ no: f.receiptNo || "", date: f.date || "", amount: money(f.amountPaid), mode: f.paymentMode || "", balance: money(f.balanceAfter) }));
    const total = money(st.totalFee), paid = money(st.paidFee);
    children.push({
      id,
      profile: {
        name: String(sub.name || ""), admissionNumber: sub.admissionNumber || id, grade: sub.grade || "", gender: sub.gender || "", school: sub.school || "",
        subjects: String(sub.subjects || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 12),
        className: cls.name || cls.className || "", status: st.status || "active", photo: photoOf(st),
      },
      summary: { average: avg, grade: avg == null ? "" : letter(avg), exams: exams.length },
      exams, attendance,
      fees: { total, paid, balance: Math.max(0, +(total - paid).toFixed(2)), receipts },
      certificates: Object.entries(db.certificates || {}).filter(([, c]) => c?.studentId === id && c.isValid)
        .map(([code, c]) => ({ title: "Certificate of Achievement", className: c.className || "", issueDate: c.issueDate || "", grade: c.grade || "",
          verifyUrl: `${SITE}/portal.html?verify=${encodeURIComponent(code)}` })),
      schedule: Object.values(db.timetables || {}).filter((t) => t?.classId === cid && (t.plan || "main") === plan)
        .map((t) => ({ day: t.day, start: t.startTime, end: t.endTime, subject: t.subject || "", room: t.room || "", teacher: t.teacherName || "" })),
      materials: Object.values(cls.studyMaterials || {}).map((m) => ({ title: String(m.title || "Study material").slice(0, 120), link: httpsUrl(m.link), date: m.date || "" })).filter((m) => m.link),
    });
  }
  return children;
}

async function handleProfile(env, origin, request) {
  const claims = await verifyJwt((request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""), env.JWT_SECRET);
  if (!claims) return reply(origin, { error: "Please log in again." }, 401);
  const names = ["submissions", "students", "classes", "assessments", "attendance", "fees", "certificates", "timetables"];
  const parts = await Promise.all(names.map((n) => dbRead(env, n)));
  const children = buildFamily(claims.email, Object.fromEntries(names.map((n, i) => [n, parts[i]])));
  const out = { success: true, email: claims.email, children };
  if (Math.floor(Date.now() / 1000) - claims.iat > 86_400) out.session = await signJwt(claims.email, env.JWT_SECRET);
  return reply(origin, out);
}

/* ---------------- HTTP helpers ---------------- */
function corsOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (origin === ALLOWED_ORIGIN) return origin;
  if (env.ALLOW_LOCALHOST === "true" && origin && LOCAL_ORIGIN.test(origin)) return origin;
  return null;
}

function reply(origin, body, status = 200, extra = {}) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
    ...extra,
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Expose-Headers"] = "Retry-After";
  }
  return new Response(JSON.stringify(body), { status, headers });
}

async function readJson(request) {
  if (!/^application\/json\b/i.test(request.headers.get("Content-Type") || "")) return null;
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return null;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return null;
    const data = JSON.parse(text);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

function cleanEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254) return null;
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(email)
    ? email : null;
}

const guard = (env, name) => env.OTP_GUARD.get(env.OTP_GUARD.idFromName(name));

/* ---------------- email ---------------- */
function emailHtml(otp) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your Fluent Future code</title></head>
<body style="margin:0;padding:0;background:#eef4fa;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Your sign-in code expires in 5 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef4fa;"><tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
    <tr><td align="center" bgcolor="#155fa4" style="background:#155fa4;background-image:linear-gradient(135deg,#155fa4,#2f8a4a);padding:28px 20px;">
      <img src="${ALLOWED_ORIGIN}/IMG/logo.jpeg" width="72" height="72" alt="Fluent Future logo" style="display:block;border:0;border-radius:14px;background:#ffffff;">
      <h1 style="margin:14px 0 0;color:#ffffff;font-size:24px;">Fluent Future</h1>
    </td></tr>
    <tr><td align="center" style="padding:32px 20px 24px;color:#1e3853;">
      <p style="margin:0 0 20px;font-size:16px;line-height:1.6;">Use this code to sign in to your account:</p>
      <div style="display:inline-block;background:#0f2a43;color:#ffffff;border-radius:12px;padding:18px 16px 18px 26px;font-family:'Courier New',monospace;font-size:34px;font-weight:bold;letter-spacing:10px;white-space:nowrap;">${otp}</div>
      <p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#5b7085;">Never share this code. Our staff will not ask for it.</p>
    </td></tr>
    <tr><td align="center" style="background:#f5f8fb;padding:18px 20px;color:#5b7085;font-size:12px;line-height:1.7;">
      This code expires in <strong>5 minutes</strong>. If you did not request it, ignore this email.<br>
      Support: <a href="tel:+94768980815" style="color:#155fa4;">076 89 80 815</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

async function sendEmail(env, email, otp) {
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Fluent Future", email: env.SENDER_EMAIL },
      to: [{ email }],
      subject: "Your Fluent Future sign-in code",
      htmlContent: emailHtml(otp),
      textContent: `Your Fluent Future sign-in code is ${otp}. It expires in 5 minutes. Support: 076 89 80 815`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Brevo ${response.status}: ${(await response.text()).slice(0, 300)}`);
}

/* ---------------- routes ---------------- */
async function handleSend(env, origin, data) {
  const email = cleanEmail(data.email);
  if (!email) return reply(origin, { error: "Enter a valid email address." }, 400);
  const id = hex(await hmac(env.JWT_SECRET, `id:${email}`));
  const nonce = crypto.randomUUID();
  const slot = await guard(env, `email:${id}`).reserveSend(nonce);
  if (!slot.ok) {
    return reply(origin, { error: "Please wait before requesting another code.", retryAfter: slot.retry }, 429, { "Retry-After": String(slot.retry) });
  }
  const otp = generateOtp();
  const hash = hex(await hmac(env.JWT_SECRET, `otp:${email}:${otp}`));
  await env.OTP_KV.put(`otp:${id}`, JSON.stringify({ hash, nonce }), { expirationTtl: OTP_TTL });
  try {
    await sendEmail(env, email, otp);
  } catch (error) {
    console.error("send failed:", error.message);
    await env.OTP_KV.delete(`otp:${id}`);
    return reply(origin, { error: "We could not send the email. Try again in a minute." }, 502);
  }
  return reply(origin, { success: true, expiresIn: OTP_TTL, resendIn: COOLDOWN_MS / 1000 });
}

async function handleVerify(env, origin, data) {
  const email = cleanEmail(data.email);
  const otp = typeof data.otp === "string" ? data.otp.trim() : "";
  if (!email || !/^\d{6}$/.test(otp)) return reply(origin, { error: "Enter your email and the 6-digit code." }, 400);
  const invalid = () => reply(origin, { error: "Invalid or expired code." }, 401);
  const id = hex(await hmac(env.JWT_SECRET, `id:${email}`));
  const record = await env.OTP_KV.get(`otp:${id}`, "json");
  if (!record) return invalid();
  const stub = guard(env, `email:${id}`);
  const state = await stub.attempt(record.nonce);
  if (state === "locked") return reply(origin, { error: "Too many wrong attempts. Request a new code." }, 429);
  if (state !== "ok") return invalid();
  const hash = hex(await hmac(env.JWT_SECRET, `otp:${email}:${otp}`));
  if (!safeEqual(hash, record.hash)) return invalid();
  if (!(await stub.consume(record.nonce))) return invalid();
  await env.OTP_KV.delete(`otp:${id}`);
  const session = await signJwt(email, env.JWT_SECRET);
  const custom = env.FIREBASE_SERVICE_ACCOUNT ? await firebaseToken(env, email, session.expiresAt) : undefined;
  return reply(origin, { success: true, ...session, email, firebaseToken: custom });
}

export default {
  async fetch(request, env) {
    const origin = corsOrigin(request, env);
    const { pathname } = new URL(request.url);
    const route = pathname === "/send-otp" ? handleSend : pathname === "/verify-otp" ? handleVerify : pathname === "/profile" ? handleProfile : null;
    if (!route) return reply(origin, { error: "Not found." }, 404);
    if (!origin) return reply(null, { error: "Origin not allowed." }, 403);
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        },
      });
    }
    if (request.method !== "POST") return reply(origin, { error: "Method not allowed." }, 405, { Allow: "POST, OPTIONS" });
    try {
      if (!env.BREVO_API_KEY || !env.SENDER_EMAIL || !env.JWT_SECRET || env.JWT_SECRET.length < 32) {
        console.error("Missing BREVO_API_KEY, SENDER_EMAIL or a JWT_SECRET of at least 32 characters");
        return reply(origin, { error: "Service is not configured." }, 500);
      }
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!(await guard(env, pathname === "/profile" ? `ipp:${ip}` : `ip:${ip}`).hit(pathname === "/profile" ? 300 : HOURLY_PER_IP))) {
        return reply(origin, { error: "Too many requests. Try again later." }, 429, { "Retry-After": "3600" });
      }
      if (pathname === "/profile") return await handleProfile(env, origin, request);
      const data = await readJson(request);
      if (!data) return reply(origin, { error: "Send a JSON body." }, 400);
      return await route(env, origin, data);
    } catch (error) {
      console.error("unhandled:", error.stack || error.message);
      return reply(origin, { error: "Something went wrong." }, 500);
    }
  },
};
