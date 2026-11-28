// Shared helpers for the Vercel backend. Files starting with "_" are not routes.
// The Gemini key lives only in the GEMINI_API_KEY environment variable on Vercel.
const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
const APP_MARKER = process.env.APP_MARKER ?? "[thinking-sharpener/v2]";
const MAX_PROMPT_CHARS = 60000;
const TIMEOUT_MS = 45000;
const DEFAULT_ORIGINS = [
  "https://juktabasu.github.io",
  "https://whetstone-phi-six.vercel.app",
  "https://whetstone-juktabasus-projects.vercel.app",
];

function models() {
  const list = (process.env.GEMINI_MODELS || "").split(",").map(s => s.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_MODELS;
}

function originAllowed(origin) {
  if (!origin) return false;
  const extra = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (DEFAULT_ORIGINS.concat(extra).includes(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  // This project's own preview deployments.
  return /^https:\/\/whetstone-[a-z0-9-]+-juktabasus-projects\.vercel\.app$/.test(origin);
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (originAllowed(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.setHeader("Access-Control-Expose-Headers", "Retry-After");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
}

function fail(res, status, code, message, retryAfter) {
  if (retryAfter) res.setHeader("Retry-After", String(retryAfter));
  return res.status(status).json({ error: { code, message } });
}

// Per-visitor limits. In memory, so they apply per server instance: a soft guard,
// not a hard cap. Gemini's own free-tier quota is the hard ceiling.
const LIMITS = { perMinute: 6, perDay: 60 };
const hits = new Map();
function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || req.socket?.remoteAddress || "unknown";
}
function checkRate(req) {
  const now = Date.now(), ip = clientIp(req);
  const list = (hits.get(ip) || []).filter(t => now - t < 86400000);
  const lastMinute = list.filter(t => now - t < 60000).length;
  if (lastMinute >= LIMITS.perMinute) return { limited: true, retryAfter: 60 };
  if (list.length >= LIMITS.perDay) return { limited: true, retryAfter: 3600 };
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return { limited: false };
}

// One Gemini call. Returns {ok, text} or {ok:false, status, retryable, reason}.
async function callGemini(model, prompt, maxTokens, key) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  let r;
  try {
    r = await fetch(url, {
      method: "POST", signal: ctl.signal,
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          // Gemini counts its internal thinking against this cap, so leave headroom.
          maxOutputTokens: Math.max(4096, maxTokens * 4),
          responseMimeType: "application/json",
        },
      }),
    });
  } catch (e) {
    return { ok: false, status: 504, retryable: true, reason: "timeout" };
  } finally { clearTimeout(timer); }
  if (!r.ok) {
    // 429 = out of quota, 5xx = overloaded, 404 = model not available to this key: try the next model.
    const retryable = r.status === 429 || r.status >= 500 || r.status === 404;
    return { ok: false, status: r.status, retryable, reason: `http_${r.status}` };
  }
  const data = await r.json().catch(() => null);
  const cand = data && data.candidates && data.candidates[0];
  const text = cand && cand.content && Array.isArray(cand.content.parts)
    ? cand.content.parts.filter(p => !p.thought).map(p => p.text || "").join("") : "";
  if (!text) {
    const reason = (cand && cand.finishReason) || (data && data.promptFeedback && data.promptFeedback.blockReason) || "empty";
    // A cut-off or empty reply may succeed on the next model; a safety block will not.
    return { ok: false, status: 502, retryable: reason !== "SAFETY" && reason !== "PROHIBITED_CONTENT", reason };
  }
  return { ok: true, text };
}

module.exports = { APP_MARKER, MAX_PROMPT_CHARS, models, originAllowed, cors, fail, checkRate, callGemini };
