/**
 * Fluent Future - Email OTP authentication Worker
 * POST /send-otp    { "email": "..." }
 * POST /verify-otp  { "email": "...", "otp": "123456" }
 *
 * POST /profile     (Authorization: Bearer <jwt>)
 * GET  /logo.jpg    (embedded academy logo for OTP emails)
 *
 * A Durable Object (OtpGuard) stores the hashed OTP (5 min TTL) and makes the
 * cooldown, attempt limit, and single use atomic. OTP_KV is no longer needed.
 */
import { DurableObject } from "cloudflare:workers";

const ALLOWED_ORIGIN = "https://fluentfuture.edu.lk";
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const OTP_TTL = 300;            // seconds (the code lives in the Durable Object)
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
    return (await this.ctx.storage.get("s")) || { sends: [], hits: [], hash: null, exp: 0, tries: 0 };
  }
  async save(s) {
    await this.ctx.storage.put("s", s);
    await this.ctx.storage.setAlarm(Date.now() + 25 * 3600_000);
  }
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
  /** Starts a new code. The hash (never the code itself) lives only in this Durable Object. */
  async reserveSend(hash) {
    const s = await this.load(), now = Date.now();
    s.sends = s.sends.filter((t) => now - t < 86_400_000);
    const last = s.sends.at(-1) || 0;
    if (now - last < COOLDOWN_MS) return { ok: false, retry: Math.ceil((COOLDOWN_MS - (now - last)) / 1000) };
    if (s.sends.length >= DAILY_PER_EMAIL) return { ok: false, retry: Math.ceil((86_400_000 - (now - s.sends[0])) / 1000) };
    s.sends.push(now);
    s.hash = hash;
    s.exp = now + OTP_TTL * 1000;
    s.tries = 0;
    await this.save(s);
    return { ok: true };
  }
  /** Email could not be sent: forget the code and give the cooldown back. */
  async cancel() {
    const s = await this.load();
    s.hash = null;
    s.sends.pop();
    await this.save(s);
  }
  /** One atomic step: count the guess, compare, and burn the code on success. */
  async verify(hash) {
    const s = await this.load();
    if (!s.hash || Date.now() > s.exp) return "invalid";
    if (s.tries >= MAX_ATTEMPTS) return "locked";
    s.tries += 1;
    const ok = safeEqual(hash, s.hash);
    if (ok) s.hash = null;
    await this.save(s);
    return ok ? "ok" : "invalid";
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
const LOGO = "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";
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
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    console.error("Missing FIREBASE_SERVICE_ACCOUNT secret");
    return reply(origin, { error: "Profile service is not configured (missing FIREBASE_SERVICE_ACCOUNT)." }, 500);
  }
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
function emailHtml(otp, env) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your Fluent Future code</title></head>
<body style="margin:0;padding:0;background:#eef4fa;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Your sign-in code expires in 5 minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef4fa;"><tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
    <tr><td align="center" bgcolor="#155fa4" style="background:#155fa4;background-image:linear-gradient(135deg,#155fa4,#2f8a4a);padding:28px 20px;">
      <img src="${env.PUBLIC_URL || "https://fluent-otp.fluentfutureacademylk.workers.dev"}/logo.jpg" width="72" height="72" alt="Fluent Future logo" style="display:block;border:0;border-radius:14px;background:#ffffff;">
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
      htmlContent: emailHtml(otp, env),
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
  const otp = generateOtp();
  const hash = hex(await hmac(env.JWT_SECRET, `otp:${email}:${otp}`));
  const stub = guard(env, `email:${id}`);
  const slot = await stub.reserveSend(hash);
  if (!slot.ok) {
    return reply(origin, { error: "Please wait before requesting another code.", retryAfter: slot.retry }, 429, { "Retry-After": String(slot.retry) });
  }
  try {
    await sendEmail(env, email, otp);
  } catch (error) {
    console.error("send failed:", error.message);
    await stub.cancel();
    return reply(origin, { error: "We could not send the email. Try again in a minute." }, 502);
  }
  return reply(origin, { success: true, expiresIn: OTP_TTL, resendIn: COOLDOWN_MS / 1000 });
}

async function handleVerify(env, origin, data) {
  const email = cleanEmail(data.email);
  const otp = typeof data.otp === "string" ? data.otp.trim() : "";
  if (!email || !/^\d{6}$/.test(otp)) return reply(origin, { error: "Enter your email and the 6-digit code." }, 400);
  const id = hex(await hmac(env.JWT_SECRET, `id:${email}`));
  const hash = hex(await hmac(env.JWT_SECRET, `otp:${email}:${otp}`));
  const state = await guard(env, `email:${id}`).verify(hash);
  if (state === "locked") return reply(origin, { error: "Too many wrong attempts. Request a new code." }, 429);
  if (state !== "ok") return reply(origin, { error: "That code is wrong or has expired. Use the newest email, or tap Resend." }, 401);
  const session = await signJwt(email, env.JWT_SECRET);
  const custom = env.FIREBASE_SERVICE_ACCOUNT ? await firebaseToken(env, email, session.expiresAt) : undefined;
  return reply(origin, { success: true, ...session, email, firebaseToken: custom });
}

export default {
  async fetch(request, env) {
    const origin = corsOrigin(request, env);
    const { pathname } = new URL(request.url);
    if (pathname === "/logo.jpg" && (request.method === "GET" || request.method === "HEAD")) {
      return new Response(Uint8Array.from(atob(LOGO), (c) => c.charCodeAt(0)), {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800", "X-Content-Type-Options": "nosniff" },
      });
    }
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
