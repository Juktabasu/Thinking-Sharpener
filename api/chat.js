// POST /api/chat  {prompt, fast?, maxTokens?, kind?} -> {text, model}
// Errors: {error:{code,message}} with codes rate_limited (429), daily_cap (429),
// bad_origin (403), bad_request (400/413), upstream_error (502).
const { APP_MARKER, MAX_PROMPT_CHARS, models, originAllowed, cors, fail, checkRate, callGemini } = require("./_gemini.js");

module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return fail(res, 405, "bad_request", "Use POST.");
  if (!originAllowed(req.headers.origin)) return fail(res, 403, "bad_origin", "This site is not allowed to use this service.");

  const key = process.env.GEMINI_API_KEY;
  if (!key) return fail(res, 502, "upstream_error", "The service is not configured.");

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  const prompt = body && typeof body.prompt === "string" ? body.prompt : "";
  if (!prompt) return fail(res, 400, "bad_request", "Missing prompt.");
  if (APP_MARKER && !prompt.includes(APP_MARKER)) return fail(res, 400, "bad_request", "Unrecognised request.");
  if (prompt.length > MAX_PROMPT_CHARS) return fail(res, 413, "bad_request", "Prompt too large.");
  const maxTokens = Math.min(4000, Math.max(256, Number(body.maxTokens) || 1200));

  const rate = checkRate(req);
  if (rate.limited) return fail(res, 429, "rate_limited", "Too many requests. Wait and retry.", rate.retryAfter);

  let allQuota = true;
  for (const model of models()) {
    const r = await callGemini(model, prompt, maxTokens, key);
    if (r.ok) return res.status(200).json({ text: r.text, model });
    if (r.status !== 429) allQuota = false;
    console.log(`chat: ${model} failed (${r.reason})`); // never logs prompt text
    if (!r.retryable) break;
  }
  if (allQuota) return fail(res, 429, "daily_cap", "Today's free capacity is used up.", 3600);
  return fail(res, 502, "upstream_error", "The AI service had a problem with that turn.");
};
