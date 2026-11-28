// Thinking Sharpener proxy: a Cloudflare Worker (Workers Free plan). No runtime dependencies.
//
// Routes
//   POST /chat        {prompt, fast?, maxTokens?, kind?}  -> {text, model}   (Gemini, JSON mode)
//   POST /transcribe  audio (raw audio/* body or multipart field "audio"/"file") -> {text}  (Workers AI Whisper)
//   POST /session     {token}  -> {session, expires}   (only when Turnstile is on)
//   GET  /health      -> {ok:true, models:[...], ...}  (no secrets)
//
// Errors are always JSON: {error:{code, message}} with code one of
//   rate_limited (429), daily_cap (429), bad_origin (403), bad_request (400/404/405/413/415),
//   challenge_required (401, Turnstile only), upstream_error (502).
//
// Secrets (wrangler secret put ...): GEMINI_API_KEY (required); TURNSTILE_SECRET (optional, turns on the bot check).
// Bindings: QUOTA (Durable Object, required), AI (Workers AI, optional; enables /transcribe).
// Vars: ALLOWED_ORIGINS, MODELS, APP_MARKER, LIMITS, STT_MODEL, THINKING_FAST, THINKING_DEEP, TIMEOUT_MS.
//
// Privacy: this file never logs prompt text, transcripts, audio, or raw IP addresses.

const DEFAULT_LIMITS = {
  chat_per_ip_per_min: 6,
  chat_per_ip_per_day: 60,
  chat_global_per_day: 950,
  stt_per_ip_per_min: 4,
  stt_per_ip_per_day: 20,
  stt_global_per_day: 300,
  max_prompt_chars: 60000,
  max_audio_bytes: 10 * 1024 * 1024,
  min_answer_tokens: 256,
  max_answer_tokens: 4000,
  thinking_headroom_fast: 1024,
  thinking_headroom_deep: 4096,
};
const DEFAULT_MODELS = "gemini-3.5-flash-lite,gemini-3.1-flash-lite";
const DEFAULT_APP_MARKER = "[thinking-sharpener/v2]";
const DEFAULT_STT_MODEL = "@cf/openai/whisper-large-v3-turbo";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models/";
const TURNSTILE_VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const SESSION_TTL_MS = 2 * 3600 * 1000;
const DAY_TZ = "America/Los_Angeles"; // Gemini's daily quotas reset at midnight Pacific.
const AUDIO_TYPES = new Set([
  "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav",
  "audio/wave", "audio/aac", "audio/m4a", "audio/x-m4a", "audio/flac", "application/octet-stream",
]);

// ---------------------------------------------------------------- config

export function config(env) {
  let limits = env.LIMITS;
  if (typeof limits === "string") {
    try { limits = JSON.parse(limits); } catch { limits = {}; }
  }
  const L = { ...DEFAULT_LIMITS };
  for (const [k, v] of Object.entries(limits || {})) {
    if (k in L && Number.isFinite(Number(v))) L[k] = Number(v);
  }
  return {
    limits: L,
    origins: list(env.ALLOWED_ORIGINS),
    models: list(env.MODELS || DEFAULT_MODELS).map(m => m.replace(/^models\//, "")),
    marker: env.APP_MARKER === undefined ? DEFAULT_APP_MARKER : String(env.APP_MARKER),
    sttModel: env.STT_MODEL || DEFAULT_STT_MODEL,
    thinkingFast: env.THINKING_FAST || "minimal",
    thinkingDeep: env.THINKING_DEEP || "low",
    timeoutMs: Number(env.TIMEOUT_MS) || 25000,
  };
}
const list = s => String(s || "").split(",").map(x => x.trim()).filter(Boolean);

// "http://localhost:*" matches any port on that host; everything else must match exactly.
export function originAllowed(origin, allowed) {
  if (!origin) return false;
  return allowed.some(a => {
    if (a === "*") return true;
    if (a.endsWith(":*")) {
      const base = a.slice(0, -2);
      return origin === base || (origin.startsWith(base + ":") && /^\d{1,5}$/.test(origin.slice(base.length + 1)));
    }
    return a === origin;
  });
}

// ---------------------------------------------------------------- HTTP helpers

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, x-session",
    "Access-Control-Expose-Headers": "retry-after",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
function reply(obj, status, cors, extra) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...(cors || {}), ...(extra || {}) },
  });
}
function fail(status, code, message, cors, extra) {
  return reply({ error: { code, message } }, status, cors, extra);
}
function log(fields) {
  // Metadata only: never prompt text, transcripts, audio or IPs.
  try { console.log(JSON.stringify(fields)); } catch {}
}

// ---------------------------------------------------------------- entry point

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const cfg = config(env);
    const origin = req.headers.get("Origin") || "";
    const okOrigin = originAllowed(origin, cfg.origins);
    const cors = okOrigin ? corsHeaders(origin) : {};

    if (path === "/health" && (req.method === "GET" || req.method === "HEAD")) {
      return reply({
        ok: true,
        models: cfg.models,
        stt: Boolean(env.AI),
        stt_model: env.AI ? cfg.sttModel : null,
        turnstile: Boolean(env.TURNSTILE_SECRET),
        gemini_key_set: Boolean(env.GEMINI_API_KEY),
      }, 200, cors);
    }

    if (!okOrigin) return fail(403, "bad_origin", "This origin is not allowed to use the proxy.");
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    const routes = { "/chat": chat, "/transcribe": transcribe, "/session": startSession };
    const handler = routes[path];
    if (!handler) return fail(404, "bad_request", "Unknown route.", cors);
    if (req.method !== "POST") return fail(405, "bad_request", "Use POST.", cors, { allow: "POST, OPTIONS" });

    const started = Date.now();
    try {
      const res = await handler(req, env, cfg, cors);
      log({ route: path, status: res.status, ms: Date.now() - started });
      return res;
    } catch (e) {
      log({ route: path, status: 500, ms: Date.now() - started, err: String(e && e.name || "error") });
      return fail(502, "upstream_error", "Something went wrong in the proxy.", cors);
    }
  },
};

// ---------------------------------------------------------------- /chat

async function chat(req, env, cfg, cors) {
  const L = cfg.limits;
  const len = Number(req.headers.get("content-length") || 0);
  if (len > L.max_prompt_chars * 4 + 4096) return fail(413, "bad_request", "Request body too large.", cors);

  let body;
  try { body = JSON.parse(await req.text()); } catch { return fail(400, "bad_request", "Body must be JSON.", cors); }
  if (!body || typeof body !== "object") return fail(400, "bad_request", "Body must be a JSON object.", cors);

  const prompt = body.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) return fail(400, "bad_request", "Missing prompt.", cors);
  if (prompt.length > L.max_prompt_chars) {
    return fail(413, "bad_request", `Prompt longer than ${L.max_prompt_chars} characters.`, cors);
  }
  if (cfg.marker && !prompt.includes(cfg.marker)) {
    return fail(400, "bad_request", "This proxy only serves Thinking Sharpener prompts.", cors);
  }
  if (body.kind !== undefined && (typeof body.kind !== "string" || !/^[a-z_]{1,32}$/.test(body.kind))) {
    return fail(400, "bad_request", "Invalid kind.", cors);
  }

  const gate = await checkChallengeAndQuota(req, env, cfg, cors, "chat", body.session);
  if (gate) return gate;

  if (!env.GEMINI_API_KEY) return fail(502, "upstream_error", "The proxy has no Gemini key configured.", cors);

  const fast = body.fast === true;
  const answer = clamp(Number(body.maxTokens) || 1200, L.min_answer_tokens, L.max_answer_tokens);
  const maxOutputTokens = answer + (fast ? L.thinking_headroom_fast : L.thinking_headroom_deep);
  const thinkingLevel = fast ? cfg.thinkingFast : cfg.thinkingDeep;

  let saw429 = false;
  for (const model of cfg.models) {
    // With a thinking level first; if the model rejects that setting (400), retry once without it.
    for (const withThinking of thinkingLevel && thinkingLevel !== "none" ? [true, false] : [false]) {
      const r = await callGemini(env, cfg, model, prompt, { maxOutputTokens, thinkingLevel: withThinking ? thinkingLevel : null });
      if (r.ok) {
        log({ route: "/chat", model, kind: body.kind || null, fast, upstream: 200, finish: r.finish });
        return reply({ text: r.text, model }, 200, cors);
      }
      log({ route: "/chat", model, kind: body.kind || null, fast, thinking: withThinking, upstream: r.status, reason: r.reason });
      if (r.status === 429) saw429 = true;
      if (r.final) return fail(502, "upstream_error", r.message, cors);
      if (!(r.status === 400 && withThinking)) break; // 429 / 5xx / timeout / 404 -> next model
    }
  }
  if (saw429) {
    return fail(429, "rate_limited", "The free AI allowance is busy or used up. Try again in a minute, or after midnight Pacific.", cors, { "retry-after": "60" });
  }
  return fail(502, "upstream_error", "The AI service did not answer. Try again.", cors);
}

async function callGemini(env, cfg, model, prompt, { maxOutputTokens, thinkingLevel }) {
  const generationConfig = { responseMimeType: "application/json", maxOutputTokens };
  if (thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel };
  let res;
  try {
    res = await fetch(GEMINI_BASE + encodeURIComponent(model) + ":generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig }),
      signal: AbortSignal.timeout(cfg.timeoutMs),
    });
  } catch (e) {
    return { ok: false, status: 504, reason: e && e.name === "TimeoutError" ? "timeout" : "network" };
  }
  if (!res.ok) {
    // Keep only Google's status enum (e.g. RESOURCE_EXHAUSTED); never the message, in case it echoes input.
    let reason = "";
    try {
      const e = (await res.json()).error || {};
      const info = (e.details || []).find(d => d && d.reason);
      reason = [e.status, info && info.reason].filter(Boolean).join("/");
    } catch {}
    // A bad, expired or blocked key fails the same way on every model: stop instead of burning retries.
    if (/API_KEY_|SERVICE_DISABLED|CONSUMER_SUSPENDED/.test(reason) || res.status === 401) {
      return { ok: false, status: res.status, reason, final: true, message: "The proxy's AI key is not working. The site owner needs to fix it." };
    }
    return { ok: false, status: res.status, reason };
  }
  let data;
  try { data = await res.json(); } catch { return { ok: false, status: 502, reason: "bad_json" }; }
  const cand = data && data.candidates && data.candidates[0];
  const finish = cand && cand.finishReason;
  const text = ((cand && cand.content && cand.content.parts) || [])
    .filter(p => p && !p.thought && typeof p.text === "string")
    .map(p => p.text).join("");
  if (text && (finish === "STOP" || !finish)) return { ok: true, text, finish: finish || null };

  const block = data && data.promptFeedback && data.promptFeedback.blockReason;
  if (block || finish === "SAFETY" || finish === "PROHIBITED_CONTENT" || finish === "BLOCKLIST" || finish === "RECITATION") {
    return { ok: false, status: 502, final: true, reason: block || finish, message: "The AI declined that turn. Try rephrasing what you sent." };
  }
  if (finish === "MAX_TOKENS") {
    return { ok: false, status: 502, final: true, reason: finish, message: "The reply was cut off. Try again." };
  }
  return { ok: false, status: 502, reason: finish || "empty" };
}

// ---------------------------------------------------------------- /transcribe

async function transcribe(req, env, cfg, cors) {
  const L = cfg.limits;
  if (!env.AI) return fail(404, "bad_request", "Speech-to-text is not enabled on this proxy.", cors);

  const len = Number(req.headers.get("content-length") || 0);
  if (len > L.max_audio_bytes + 64 * 1024) return fail(413, "bad_request", "Audio too large (max about 10 MB / 5 minutes).", cors);

  const ctype = (req.headers.get("content-type") || "").toLowerCase();
  const mime = ctype.split(";")[0].trim();
  const url = new URL(req.url);
  let bytes, lang = url.searchParams.get("lang") || "", session = null;

  if (mime === "multipart/form-data") {
    let form;
    try { form = await req.formData(); } catch { return fail(400, "bad_request", "Could not read the upload.", cors); }
    const file = form.get("audio") || form.get("file");
    if (!file || typeof file === "string") return fail(400, "bad_request", "Missing audio file field (\"audio\").", cors);
    const ftype = String(file.type || "").split(";")[0].trim().toLowerCase();
    if (ftype && !AUDIO_TYPES.has(ftype)) return fail(415, "bad_request", "Unsupported audio type.", cors);
    if (file.size > L.max_audio_bytes) return fail(413, "bad_request", "Audio too large (max about 10 MB / 5 minutes).", cors);
    bytes = new Uint8Array(await file.arrayBuffer());
    if (typeof form.get("lang") === "string") lang = form.get("lang");
    if (typeof form.get("session") === "string") session = form.get("session");
  } else if (AUDIO_TYPES.has(mime)) {
    bytes = new Uint8Array(await req.arrayBuffer());
  } else {
    return fail(415, "bad_request", "Send audio/webm, audio/mp4 or audio/ogg, or multipart/form-data.", cors);
  }
  if (!bytes.length) return fail(400, "bad_request", "Empty audio.", cors);
  if (bytes.length > L.max_audio_bytes) return fail(413, "bad_request", "Audio too large (max about 10 MB / 5 minutes).", cors);

  const gate = await checkChallengeAndQuota(req, env, cfg, cors, "stt", session);
  if (gate) return gate;

  const input = { audio: toBase64(bytes) };
  const m = /^([a-z]{2,3})(?:[-_]|$)/i.exec(String(lang));
  if (m) input.language = m[1].toLowerCase();

  let out;
  try {
    out = await env.AI.run(cfg.sttModel, input);
  } catch (e) {
    const msg = String((e && e.message) || e);
    const exhausted = /4006|neuron|allocation|quota|rate limit/i.test(msg);
    log({ route: "/transcribe", model: cfg.sttModel, upstream: exhausted ? 429 : 502 });
    return exhausted
      ? fail(429, "daily_cap", "Today's free speech-to-text allowance is used up. Try again tomorrow, or type.", cors)
      : fail(502, "upstream_error", "Speech-to-text failed. Try again, or type.", cors);
  }
  const text = String((out && out.text) || "").trim();
  log({ route: "/transcribe", model: cfg.sttModel, bytes: bytes.length, upstream: 200 });
  return reply({ text }, 200, cors);
}

export function toBase64(bytes) {
  if (typeof bytes.toBase64 === "function") return bytes.toBase64(); // native in newer V8 (fast)
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------------------------------------------------------------- Turnstile (optional) + quota

async function checkChallengeAndQuota(req, env, cfg, cors, kind, bodySession) {
  if (env.TURNSTILE_SECRET) {
    const token = req.headers.get("x-session") || bodySession || "";
    if (!(await validSession(token, env))) {
      return fail(401, "challenge_required", "Please complete the quick bot check, then retry.", cors);
    }
  }
  const L = cfg.limits;
  const limits = kind === "stt"
    ? { perMin: L.stt_per_ip_per_min, perDay: L.stt_per_ip_per_day, global: L.stt_global_per_day }
    : { perMin: L.chat_per_ip_per_min, perDay: L.chat_per_ip_per_day, global: L.chat_global_per_day };
  const ip = await ipHash(req.headers.get("CF-Connecting-IP") || "unknown");
  const stub = env.QUOTA.get(env.QUOTA.idFromName("global"));
  const r = await stub.fetch("https://quota.internal/take", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, ip, limits }),
  });
  const g = await r.json();
  if (g.ok) return null;
  const msg = {
    minute: "You're going fast. Wait a minute, then retry.",
    ip_day: "You've reached today's limit on this connection. Try again after midnight Pacific.",
    global: kind === "stt"
      ? "Today's free speech-to-text allowance is used up. Try again tomorrow, or type."
      : "Thinking Sharpener's free allowance for today is used up. Please come back after midnight Pacific.",
  }[g.scope] || "Rate limited.";
  return fail(429, g.code, msg, cors, { "retry-after": String(g.retryAfter || 60) });
}

async function startSession(req, env, cfg, cors) {
  if (!env.TURNSTILE_SECRET) return reply({ session: "", expires: 0 }, 200, cors);
  let body;
  try { body = await req.json(); } catch { return fail(400, "bad_request", "Body must be JSON.", cors); }
  const token = String((body && (body.token || body.turnstile)) || "");
  if (!token || token.length > 4096) return fail(400, "bad_request", "Missing Turnstile token.", cors);
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  const ip = req.headers.get("CF-Connecting-IP");
  if (ip) form.append("remoteip", ip);
  let out = {};
  try {
    const r = await fetch(TURNSTILE_VERIFY, { method: "POST", body: form, signal: AbortSignal.timeout(10000) });
    out = await r.json();
  } catch {}
  if (!out.success) return fail(401, "challenge_required", "The bot check failed. Reload and try again.", cors);
  const exp = String(Date.now() + SESSION_TTL_MS);
  return reply({ session: `${exp}.${await sign(exp, env)}`, expires: Number(exp) }, 200, cors);
}

async function hmacKey(env, usage) {
  const secret = env.SESSION_SECRET || `${env.TURNSTILE_SECRET}|thinking-sharpener-session`;
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}
async function sign(msg, env) {
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(env, "sign"), new TextEncoder().encode(msg)));
  return b64url(sig);
}
export async function validSession(token, env) {
  const [exp, sig] = String(token || "").split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  let raw;
  try { raw = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)); } catch { return false; }
  return crypto.subtle.verify("HMAC", await hmacKey(env, "verify"), raw, new TextEncoder().encode(exp));
}
const b64url = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const clamp = (n, lo, hi) => Math.min(Math.max(Math.round(n), lo), hi);

// IPv6 is grouped by /64 so one host cannot rotate addresses to dodge limits. The IP is hashed with
// today's date, so the quota store never holds raw addresses.
export function ipGroup(ip) {
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : [];
  const full = tail !== undefined ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t] : h;
  return full.slice(0, 4).map(x => (x || "0").toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
async function ipHash(ip) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${pacificDay(Date.now())}|${ipGroup(ip)}`)));
  return b64url(d.subarray(0, 12));
}

export function pacificDay(now) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: DAY_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
function secondsToPacificMidnight(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: DAY_TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now).map(x => [x.type, x.value]));
  return Math.max(60, 86400 - (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second)));
}

// ---------------------------------------------------------------- Durable Object: quota counters
// One SQLite-backed instance ("global") counts per-IP-hash and global calls for the current Pacific day.
// Per-minute counters live in memory (losing them on eviction is harmless).

export class Quota {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.minuteKey = -1;
    this.minute = new Map();
  }

  async fetch(request) {
    const { kind, ip, limits } = await request.json();
    return new Response(JSON.stringify(await this.take(String(kind), String(ip), limits || {})), {
      headers: { "content-type": "application/json" },
    });
  }

  async take(kind, ip, { perMin, perDay, global }) {
    const s = this.state.storage, now = Date.now();
    const day = pacificDay(now);
    if ((await s.get("day")) !== day) { await s.deleteAll(); await s.put("day", day); }

    const minute = Math.floor(now / 60000);
    if (minute !== this.minuteKey) { this.minute.clear(); this.minuteKey = minute; }
    const mk = `${kind}|${ip}`;
    const m = this.minute.get(mk) || 0;
    if (m >= perMin) return { ok: false, code: "rate_limited", scope: "minute", retryAfter: 60 - Math.floor((now % 60000) / 1000) };

    const ik = `ip:${kind}:${ip}`, gk = `global:${kind}`;
    const got = await s.get([ik, gk]);
    const i = got.get(ik) || 0, g = got.get(gk) || 0;
    if (g >= global) return { ok: false, code: "daily_cap", scope: "global", retryAfter: secondsToPacificMidnight(now) };
    if (i >= perDay) return { ok: false, code: "rate_limited", scope: "ip_day", retryAfter: secondsToPacificMidnight(now) };

    this.minute.set(mk, m + 1);
    await s.put({ [ik]: i + 1, [gk]: g + 1 });
    return { ok: true, ip_used: i + 1, global_used: g + 1 };
  }
}
