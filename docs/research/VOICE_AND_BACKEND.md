# Voice input and a free backend for Thinking Sharpener

*Research note · checked 2026-11-28 · scope: free LLM processing, proxy hosting, speech-to-text, optional text-to-speech, direct voice AI*

---

## 1. Recommendation (BLUF)

1. **LLM: stay on Google Gemini's free tier, called through a small proxy.** Use `gemini-3.5-flash-lite` as the main model and `gemini-3.1-flash-lite` as the fallback when the first returns 429. Each model has its own daily quota. Recent readings put each one at about 15 requests/minute and 500 requests/day. Together that is about **1,000 calls a day, or about 80 coaching sessions a day**, at no cost to you or your users. Gemini supports a JSON-only response mode and a JSON Schema for the reply, so each turn returns valid JSON with all six scores. No other free provider comes close. Groq, Cloudflare Workers AI and OpenRouter's no-purchase tier each give about **3–7 sessions a day**. Cerebras and Hugging Face no longer have a lasting free tier.
2. **Proxy: a Cloudflare Worker on the Workers Free plan.** It allows 100,000 requests a day, keeps the key as an encrypted secret, and allows commercial use. Vercel's free Hobby plan is for non-commercial use only. The Workers Free plan also gives you three things in the same account:
   - a free Durable Object to count requests per IP address and per day, so one person cannot use up the shared quota;
   - Turnstile (a free bot check) for when you need it;
   - a Workers AI binding that runs Whisper speech-to-text with no extra signup.

   The full Worker is in §7: about 200 lines, with no dependencies and no build step.
3. **Voice: a dictation mic button, not a voice-to-voice AI.**
   - **First choice:** the browser's built-in Web Speech API. It is free and needs no backend. It works in Chrome, Edge, Safari on macOS and iOS, and Firefox desktop 160 and later (released 2026-11-10, recognition runs on the device).
   - **When the browser lacks it** (Firefox on Android, Brave, in-app browsers), or when it fails with a `network` error: record the audio and send it to the Worker's `/transcribe` route, which runs Whisper on Workers AI. The free allowance is about 200 minutes of audio a day.
   - **In App Store or Play Store builds:** use a native Capacitor speech plugin. Web Speech does not work inside the iOS and Android web views that app wrappers use.
4. **Reading questions aloud (optional):** the browser's `speechSynthesis`. It is free, works in all major browsers, and needs one function.
5. **Do not use direct voice-to-voice AI** (Gemini Live, OpenAI Realtime).
   - OpenAI Realtime has no free tier: about $0.05–0.46 per minute.
   - Gemini Live's free quota is unpublished and unreliable.
   - Neither returns a JSON-validated reply each turn, so the per-turn scores would no longer be reliable.
   - Dictation also suits this product better: people explaining their reasoning at length can see and edit the transcript before sending it.

**Two things to do before launch**
- **Change the privacy note.** On the free tier, Google may use what users type to improve its products, and human reviewers may read it. Users should be told.
- **Treat the app as 18+.** Gemini API terms have required users to be 18 or older and barred apps likely to be used by under-18s. This affects app-store age ratings.

---

## 2. What the app needs (from `index.html` and `docs/DESIGN.md` §8)

- The client already supports a proxy. When `CONFIG.proxyUrl` is set, `ask()` sends `POST proxyUrl` with `{prompt, fast, maxTokens}`. It expects `{text}` back, where `text` is the model's JSON as a string, and then runs `parseJSON(text)` on it. Status 401/403 shows as `bad_key`, 429/529 as `rate_limited`, and any other non-2xx as `upstream_error`.
- There are two kinds of prompt. Both arrive as one long user message:
  - **Turn prompt** (starts with `You are the coach inside Thinking Sharpener`). The reply has `stage, move, who, reflect, question, paths, assumption, claim_now, scores{6 lenses, each 0–5}`. `maxTokens` defaults to 1200.
  - **Summary prompt** (starts with `You are closing a Thinking Sharpener session`). The reply has `landed, changed, strongest, scores{lens:{score,why}}, assumptions, pressure, questions`. `maxTokens` is 2000.
- Size of each call: about 1k tokens of instructions plus a transcript that keeps growing. Sessions run about 10–12 turns, since the coach suggests wrapping up after 10. The planning figures below use the brief's numbers: about 3k input and 400 output tokens per call, rising to about 6k input late in a session. The average is about **4.9k tokens per call and about 59k per session**.
- DESIGN.md §8 already names "server proxy with rate limiting" as the right setup for a public deployment. This note specifies that proxy.

---

## 3. Free LLM APIs compared (late 2026)

**Caveat on the numbers:** Google, Mistral and Groq no longer publish fixed free-tier tables, and limits are set per project or organization. The figures below are the most recent readings from developers' own consoles (September–November 2026). **Check your own limits in the AI Studio rate-limit page, or the Groq console, before relying on them.**

### 3.1 Capacity

Sessions per day = the tighter of (requests per day ÷ 12) and (tokens per day ÷ 59k). Concurrency means how many people can send a message in the same minute.

| Provider · model | Free limits (latest reading) | Calls/day | **Sessions/day** | Concurrency | JSON support | Verdict |
|---|---|---|---|---|---|---|
| **Gemini · `gemini-3.5-flash-lite`** (GA Jul 2026) | ~15 RPM, 250k TPM, **~500 RPD** per project per model | ~500 | **~41** | ~15 calls/min | `responseMimeType: application/json` plus `responseJsonSchema` (constrained output) | **Primary** |
| **Gemini · `gemini-3.1-flash-lite`** (GA May 2026) | ~15 RPM, 250k TPM, ~500 RPD, **counted separately** | ~500 | **~41** | ~15 calls/min | same | **Fallback** |
| Gemini · `gemini-3.5-flash` / `gemini-3.8-flash` | ~5 RPM, **20 RPD** | 20 | ~1.6 | 5 calls/min | same | Too small. Could serve the end-of-session summary only. |
| Gemini · 3.x Pro | none on the free tier (reported removed April 2026) | 0 | 0 | none | none | No |
| Gemini · `gemini-2.5-flash-lite` | 10 RPM / 20 RPD; new projects reportedly blocked since 2026-09-18 | 20 | ~1.6 | 10 calls/min | yes | No |
| Groq · `openai/gpt-oss-120b` | 30 RPM, 1,000 RPD, **8k TPM, 200k TPD** | 40–58 (TPD-bound) | **~3–5** | **~1–2 calls/min** (8k TPM) | `json_schema` with strict mode, but reports of it being ignored | Small backup only |
| Groq · `qwen/qwen3.8-27b` (preview) | ~1,000 RPD (some say 250), 8k TPM, 200k TPD | 40–58 | ~3–5 | ~1–2 calls/min | best effort | Small backup |
| Cloudflare Workers AI · `@cf/openai/gpt-oss-120b` | 10,000 neurons/day, shared across all Workers AI use; 31,818 neurons per M input tokens, 68,182 per M output | 59–81 | **~5–7** | fine | JSON mode | Small. Better spent on Whisper (§5). |
| Cloudflare Workers AI · Llama 3.3 70B fp8-fast | same pool; 26,668 / 204,805 neurons per M tokens | 49–62 | ~4–5 | fine | JSON mode | Weaker than Gemini for this task |
| OpenRouter · `:free` models | 20 RPM; **50 RPD** across all free models; 1,000 RPD once **$10** of credit has ever been bought | 50 (1,000) | **~4** (~83) | 20 calls/min | varies by model | 1,000 RPD costs $10 once, so not free. Models come and go, and about half the free hosts may train on prompts. |
| Mistral La Plateforme · "Free mode" (was "Experiment") | **No longer published**; the old figures were 1 req/s, 500k TPM, 1B tokens/month | possibly thousands | possibly hundreds | ~1 call/s | `response_format` json_object / json_schema | Credible reserve option. Training-on-data rules are unclear (opt-in vs opt-out). Plan meant for experimenting. Check in the console. |
| GitHub Models | ~150 RPD (low tier), 15 RPM; **8k input tokens per request** | 150 | ~12 in theory | 15 calls/min | yes | No. Long transcripts pass the 8k input cap, and the terms frame it as for prototyping. |
| Cerebras | **No lasting free tier**: $5 trial credit that expires after 30 days and needs a card | none | none | none | yes | No |
| Hugging Face Inference Providers | **$0/month for free accounts** (the $0.10 credit was removed in October 2026); PRO gets $2/month | ~0 | 0 | none | varies | No |

### 3.2 Quality, terms and signup

| Provider | Quality for this task (strict JSON, scoring on a rubric, one Socratic question) | Terms for a public app | Signup |
|---|---|---|---|
| **Gemini Flash-Lite 3.x** | Good. Schema-constrained JSON removes malformed replies. A "thinking" setting (`thinkingLevel`) gives deeper reasoning on the "deep" path. Weaker than Sonnet at refusing to give its own opinion, so the eval set from DESIGN.md "what I'd do next" matters. | **Allowed, with conditions.** On the unpaid tier, Google uses prompts and replies to improve products, and human reviewers may read them (except in the EEA, Switzerland and the UK, where paid-tier data terms apply to free use as well). Terms say not to send sensitive or personal information. Users must be 18+, and services must not be "directed towards or likely to be accessed by" under-18s (in 2025 versions of the terms; the 2026 wording was not retrieved). Only available in Google's listed regions. | Google account → AI Studio → "Get API key". No card. **Keep the project free:** a project with billing turned on is paid tier and is charged. |
| Groq gpt-oss-120b | Good reasoning. The 8k TPM limit is what makes it unusable. | Terms say prompts are not used for training, and zero data retention is available. Free plan allows API use. | Email signup, no card |
| Workers AI | Fine for Whisper. Middling for the coach. | Cloudflare terms; no training on your data | Same account as the proxy |
| OpenRouter free | Varies; models change often | Each provider's own policy; some train on prompts | Email signup; $10 for usable limits |
| Mistral free | Good (Medium/Large class) | Free mode is meant for evaluation; training defaults disputed | Phone number check, no card |

**Conclusion:** Gemini's two Flash-Lite models are the only free option that supports tens of sessions a day with schema-checked JSON. When both quotas run out, the user should see a clear "daily free allowance used up" message rather than a silent switch to a weaker provider. A second provider (Groq or Mistral) can be added later with about 15 lines (§7.4). Do it only if usage shows it is needed.

---

## 4. Where to host the proxy (free)

| | **Cloudflare Workers Free** | Vercel Hobby | Netlify Free | Deno Deploy Free |
|---|---|---|---|---|
| Free allowance | **100,000 requests/day**; 10 ms CPU per request (time spent waiting on Gemini does not count); 50 outbound requests per call | 1M function calls/month, 4 active-CPU-hours | **300 credits/month** shared by bandwidth, deploys (15 credits each) and functions; **all sites pause** when credits run out | ~1M requests/month; lower limits until a card is linked |
| Commercial use / app stores | **Allowed** | **Not allowed:** "non-commercial personal use only" | Allowed | Allowed |
| Keeping the key secret | `wrangler secret put GEMINI_API_KEY` (encrypted, never shown in the dashboard) | Environment variable | Environment variable | Environment variable |
| Per-IP and daily limits | **Durable Objects (SQLite) are free:** 100k requests/day; plus a built-in `ratelimit` binding (10 s or 60 s windows) | Needs an outside store (e.g. Upstash) | Needs an outside store | Deno KV |
| Bot check | **Turnstile**, same dashboard, free (Managed mode unlimited) | Turnstile works anywhere | same | same |
| Speech-to-text in the same place | **Workers AI binding (Whisper)** | No | No | No |
| Cold starts | ~none (isolates) | Some | Some | ~none |
| Verdict | **Recommended** | Ruled out by the non-commercial rule once you publish to app stores | Workable, but a usage spike pauses the whole account | Workable; fewer free building blocks |

### Protecting the free quota

Gemini's daily quota is shared by everyone. One script could use up the 1,000 calls in a few hours. The Worker in §7 has five layers of protection, cheapest first:

1. **Origin allowlist plus CORS.** Only `https://juktabasu.github.io`, plus Capacitor origins if you add them, get CORS headers. Other websites cannot call the proxy from a browser. This does not stop `curl`; layers 2–5 handle that.
2. **Only accept this app's prompts.** The prompt must start with one of the app's two fixed openings and be under 120k characters. Anyone who wants to use the proxy as a general free AI endpoint would have to wrap their request in the coaching instructions and parse the coach's JSON back out.
3. **Per-IP limits** in one Durable Object: 6 calls/minute and 60 calls/day per IP (about 5 sessions). IPv6 addresses are grouped by their /64 prefix, so one user cannot dodge the limit by rotating addresses.
4. **Global daily cap** (950 calls). The app shows a polite "come back tomorrow" message before Gemini starts refusing. The day resets at midnight Pacific time, which is when Gemini's daily quotas reset.
5. **Turnstile (optional, turned on by setting a secret).** The page solves an invisible check once, gets a 2-hour signed session token, and sends it with each call. Turn this on as soon as you see abuse in `wrangler tail`.

---

## 5. Speech-to-text options

### 5.1 Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`)

| Browser / platform | Works? | Where the audio goes | Notes |
|---|---|---|---|
| Chrome desktop | Yes | **Google's servers by default.** On the device when `processLocally = true` (Chrome 139+, after `SpeechRecognition.available()` / `install()` of a language pack, Google-branded Chrome only) | `continuous` sessions end on their own, after anything from ~7 s of silence to about a minute. Restart in `onend`, with a guard. |
| Chrome Android | Yes | Google speech services on the device or in the cloud | Test the continuous mode; restart in `onend` |
| Edge desktop | Yes, with problems | Microsoft's cloud | A May 2026 thread (Edge 147) reports repeated `network` errors. **Fall back to server-side transcription when `network` errors occur.** |
| Safari macOS 14.1+ / iOS 14.5+ (and every iOS browser, since all use WebKit) | Yes (prefixed) | Apple's servers or on-device dictation; reported not to work offline on macOS 26 | Must start from a tap. Interim results are inconsistent. Test continuous mode on a real iPhone. |
| **Firefox desktop 160+** (2026-11-10) | **Yes, on by default** | **On the device only (40 languages), no cloud** | New. Test it. |
| Firefox Android | **No** | none | Use the fallback |
| Brave | **No:** the object exists, but calls fail with `network` | none | Feature checks wrongly say yes. Fall back on error. |
| Opera | Unclear (sources disagree) | none | Fall back on error |
| In-app browsers (Instagram, Facebook and similar) | Usually no | none | Fall back |
| **Capacitor iOS (WKWebView)** | **No:** exposed but does nothing (WebKit bug 239816) | none | Use a native plugin |
| **Capacitor Android (WebView)** | **No:** not wired up in WebView | none | Use a native plugin |

Requirements for every row: HTTPS (GitHub Pages already serves it) and microphone permission. Start recognition from a click or tap. Set `lang` to the user's language with `navigator.language`. The Web Speech API covers dozens of languages in Chrome and Safari and 40 on-device in Firefox. Turn on `interimResults = true` to show the words live, and write only the final results into the text box.

### 5.2 Fallbacks and alternatives

| Option | Free allowance | Pros | Cons | Use? |
|---|---|---|---|---|
| **Workers AI `@cf/openai/whisper-large-v3-turbo`** via the Worker's `AI` binding | 10,000 neurons/day ≈ **~210–240 audio minutes/day**; shared with any other Workers AI use | No extra account or key; same Worker; ~100 languages; adds punctuation | Not live (record, then transcribe); audio goes to Cloudflare | **Yes: the fallback** |
| Groq `whisper-large-v3-turbo` | 20 RPM, **2,000 RPD, 28,800 audio-seconds/day (8 h)**; 25 MB per file; minimum 10 s billed per request | Twice the Workers AI allowance; very fast | A second key and signup | Swap in if Workers AI minutes run out |
| Whisper in the browser (transformers.js + WebGPU) | Free; runs on the device | Private; works offline | **~120–206 MB download** (tiny/base); Moonshine tiny/base 26–98 MB, English only; no published phone benchmarks; Safari WebGPU still rolling out | Not now. Revisit as a privacy mode. |
| Gemini audio input (audio sent to Flash-Lite) | Uses the **same ~500 RPD** as the coach; 32 tokens per second of audio | One provider for everything | Takes quota from the coaching itself | No |
| Native plugin for app-store builds (`@capgo/capacitor-speech-recognition`, or `@capacitor-community/speech-recognition`) | Free (iOS Speech framework / Android `SpeechRecognizer`) | Live partial results; works in the app wrappers | Native code; needs the iOS permission strings `NSSpeechRecognitionUsageDescription` and `NSMicrophoneUsageDescription` | **Yes, for app stores** |

### 5.3 Text-to-speech (optional "read the question aloud")

`window.speechSynthesis` is free and on the device. It is supported in Chrome, Edge, Firefox, Safari (iOS 7+) and Samsung Internet. Known problems:
- Voices load asynchronously; listen for `voiceschanged`, which Safari lacks.
- iOS speaks only from a user gesture, so the first call must come from a click.
- Chrome desktop may cut off text after about 15 s. The coach's questions are under 35 words, so this does not matter here.
- iOS 18+ exposes fewer high-quality voices.

Make it an opt-in toggle. Do not use Gemini's TTS models: they take free quota and their limits are unclear.

---

## 6. Direct voice AI (speech-to-speech)

| | Gemini Live API (native audio) | OpenAI Realtime (`gpt-realtime-2.x`) |
|---|---|---|
| Free? | Free tier exists in principle, but **limits are unpublished**. A forum report (2026) describes rejections well below the limit shown in the console. | **No free tier.** ~$32/$64 per M audio tokens in/out ≈ **$0.05–0.46 per minute** |
| Browser connection | WebSocket using **short-lived tokens** minted by your backend (1 min to start a session, 30 min to use it) | WebRTC with short-lived keys |
| Session limits | 15 min of audio per session; 128k context | Billed per token |
| Strict JSON with scores every turn | **Not built in.** Audio-output models talk; scores would need a tool call each turn, which the model may skip. | Same problem |
| Fit with the Socratic rules (one question under 35 words, no opinions) | Harder to enforce in speech; no `parseJSON` safety net | Same |
| Data | Free tier: used to improve Google products | Paid |

**Verdict: dictation plus the text LLM.** It is the only design that meets all three requirements: free for everyone, strict JSON every turn, and a minimal backend. It also suits the product. A thinking tool gains when the person sees their own words before sending them, and long spoken explanations are easier to fix as text. Voice-to-voice would make sense only in a later paid tier.

---

## 7. Architecture and implementation

### 7.1 Overall design

```
GitHub Pages (index.html)
 ├─ mic button ─► Web Speech API (on device / browser vendor) ─► fills #answer / #claimIn
 │       └─ on unsupported or "network" error ─► MediaRecorder ─► POST {proxy}/transcribe ─► Workers AI Whisper
 ├─ ask() ─► POST {proxy}/ {prompt, fast, maxTokens[, session]}
 │              Cloudflare Worker: origin check → prompt check → Quota Durable Object (IP/min, IP/day, global/day)
 │              → Gemini gemini-3.5-flash-lite (JSON + schema) ─429/5xx/timeout─► gemini-3.1-flash-lite
 │              ◄─ {text, model}
 └─ optional 🔊 speechSynthesis.speak(question)
App stores: Capacitor wrapper + native speech plugin; add its origins to ALLOWED_ORIGINS.
```

### 7.2 Proxy request and response contract (backward compatible)

**`POST /`** generates one coach reply.

| Field | Type | Required | Notes |
|---|---|---|---|
| `prompt` | string | yes | Must start with one of the two app prompt openings; ≤ 120,000 characters |
| `fast` | boolean | no | `true` → `thinkingLevel: "minimal"`; `false` → `"low"` (both can be changed with env vars) |
| `maxTokens` | number | no | Answer budget, limited to 256–4000. The proxy adds thinking headroom, because Gemini counts thinking tokens against `maxOutputTokens`. Without the headroom, replies come back empty with `MAX_TOKENS`. |
| `kind` | `"turn"` \| `"summary"` | no | Chooses the response schema. If missing, the proxy works it out from the prompt's opening. |
| `session` | string | only when Turnstile is on | Token from `POST /session` |

| Status | Body | Client today maps to |
|---|---|---|
| 200 | `{"text":"<JSON string>","model":"gemini-3.5-flash-lite"}` | parses `text` |
| 400 | `{"error":"bad_prompt"\|"bad_json"}` | `upstream_error` |
| 401 | `{"error":"session_required"\|"turnstile_failed"}` | `bad_key` (change the wording when adding Turnstile) |
| 403 | plain text, origin not allowed | n/a (other sites only) |
| 429 | `{"error":"slow_down"\|"ip_daily_limit"\|"daily_limit"\|"rate_limited"}` | `rate_limited` |
| 502 | `{"error":"upstream_error"}` | `upstream_error` |

**`POST /transcribe`** (optional; on only when the `AI` binding is set). Request: `{"audio":"<base64 of webm/opus or mp4/aac>","lang":"en-US"[, "session"]}`, ≤ ~1.1 MB of audio, so record clips of 2 minutes or less at 32 kbps. Response: `{"text":"…"}`. Uses the same per-IP limits, with a separate global cap.

**`POST /session`** (optional; Turnstile). Request: `{"turnstile":"<widget token>"}`. Response: `{"session":"<exp>.<hmac>"}`, valid for 2 hours. When Turnstile is off it returns `{"session":""}`.

### 7.3 Proxy code: `proxy/src/worker.js`

```js
// Thinking Sharpener proxy: Cloudflare Workers Free plan. No dependencies.
// Secrets:  GEMINI_API_KEY (required), TURNSTILE_SECRET + SESSION_SECRET (optional)
// Bindings: QUOTA (Durable Object, required), AI (Workers AI, optional, enables /transcribe)
import { DurableObject } from "cloudflare:workers";

const PREFIXES = {
  turn: "You are the coach inside Thinking Sharpener",
  summary: "You are closing a Thinking Sharpener session",
};
const MAX_PROMPT_CHARS = 120_000;
const MAX_AUDIO_B64 = 1_500_000;
const LENSES = ["definition", "consistency", "evidence", "falsifiability", "otherside", "humility"];
const str = { type: "string" };
const strArr = { type: "array", items: str };
const SCHEMAS = {
  turn: {
    type: "object",
    properties: {
      stage: { type: "string", enum: ["definition", "examination", "elenchus", "aporia", "reformulation"] },
      move: str, who: str, reflect: str, question: str,
      paths: { type: "array", items: str, maxItems: 2 },
      assumption: str, claim_now: str,
      scores: {
        type: "object",
        properties: Object.fromEntries(LENSES.map(k => [k, { type: "integer", minimum: 0, maximum: 5 }])),
        required: LENSES,
      },
    },
    required: ["stage", "move", "who", "reflect", "question", "paths", "assumption", "claim_now", "scores"],
  },
  summary: {
    type: "object",
    properties: {
      landed: str, changed: str, strongest: str,
      scores: {
        type: "object",
        properties: Object.fromEntries(LENSES.map(k => [k, {
          type: "object",
          properties: { score: { type: "integer", minimum: 0, maximum: 5 }, why: str },
          required: ["score", "why"],
        }])),
        required: LENSES,
      },
      assumptions: strArr, pressure: strArr, questions: strArr,
    },
    required: ["landed", "changed", "strongest", "scores", "assumptions", "pressure", "questions"],
  },
};

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response("Forbidden origin", { status: 403 });
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cors } });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return json({ error: "method" }, 405);

    let body;
    try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
    const realIp = req.headers.get("CF-Connecting-IP") || "0.0.0.0";

    if (url.pathname === "/session") return startSession(body, realIp, env, json);
    if (env.TURNSTILE_SECRET && !(await validSession(body.session, env))) {
      return json({ error: "session_required" }, 401);
    }

    const isStt = url.pathname === "/transcribe";
    if (!isStt && url.pathname !== "/") return json({ error: "not_found" }, 404);
    if (isStt && !env.AI) return json({ error: "stt_disabled" }, 404);

    // Cheap validation before spending quota.
    if (!isStt) {
      const p = typeof body.prompt === "string" ? body.prompt : "";
      if (!p || p.length > MAX_PROMPT_CHARS || !Object.values(PREFIXES).some(x => p.startsWith(x))) {
        return json({ error: "bad_prompt" }, 400);
      }
    } else if (typeof body.audio !== "string" || !body.audio || body.audio.length > MAX_AUDIO_B64) {
      return json({ error: "bad_audio" }, 400);
    }

    const quota = env.QUOTA.get(env.QUOTA.idFromName("global"));
    const gate = await quota.take(ipKey(realIp), isStt ? "stt" : "llm");
    if (!gate.ok) return json({ error: gate.reason }, 429);

    return isStt ? transcribe(body, env, json) : generate(body, env, json);
  },
};

// ---------- Gemini ----------
async function generate(body, env, json) {
  const prompt = body.prompt;
  const kind = body.kind in SCHEMAS ? body.kind : prompt.startsWith(PREFIXES.summary) ? "summary" : "turn";
  const fast = !!body.fast;
  const answerTokens = Math.min(Math.max(Number(body.maxTokens) || 1200, 256), 4000);
  const models = (env.MODELS || "gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",").map(s => s.trim()).filter(Boolean);

  let lastStatus = 502;
  for (const model of models) {
    // First try: schema-constrained JSON with a thinking level. On HTTP 400 (e.g. a model that
    // rejects the schema or thinking setting) retry the same model with plain JSON mode.
    for (const strict of [true, false]) {
      const r = await callGemini(env, model, prompt, { fast, answerTokens, schema: strict ? SCHEMAS[kind] : null, strict });
      if (r.ok) return json({ text: r.text, model });
      lastStatus = r.status;
      console.log(JSON.stringify({ model, strict, status: r.status, detail: r.detail }));
      if (!(r.status === 400 && strict)) break; // 429 / 5xx / timeout / empty → next model
    }
  }
  return lastStatus === 429 ? json({ error: "rate_limited" }, 429) : json({ error: "upstream_error" }, 502);
}

async function callGemini(env, model, prompt, { fast, answerTokens, schema, strict }) {
  const generationConfig = {
    responseMimeType: "application/json",
    // Thinking tokens count against maxOutputTokens; leave headroom or replies come back empty.
    maxOutputTokens: answerTokens + (fast ? 1024 : 4096),
  };
  if (strict) generationConfig.thinkingConfig = { thinkingLevel: fast ? (env.THINKING_FAST || "minimal") : (env.THINKING_DEEP || "low") };
  if (schema) generationConfig.responseJsonSchema = schema;

  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig }),
      signal: AbortSignal.timeout(Number(env.TIMEOUT_MS || 30000)),
    });
  } catch (e) {
    return { ok: false, status: 504, detail: String(e) };
  }
  if (!res.ok) return { ok: false, status: res.status, detail: (await res.text()).slice(0, 300) };

  const data = await res.json();
  const cand = data.candidates && data.candidates[0];
  const text = ((cand && cand.content && cand.content.parts) || [])
    .filter(p => !p.thought && typeof p.text === "string").map(p => p.text).join("");
  if (!text || cand.finishReason !== "STOP") {
    return { ok: false, status: 502, detail: (data.promptFeedback && data.promptFeedback.blockReason) || (cand && cand.finishReason) || "empty" };
  }
  return { ok: true, text };
}

// ---------- Speech-to-text fallback (Workers AI Whisper) ----------
async function transcribe(body, env, json) {
  const input = { audio: body.audio };
  if (typeof body.lang === "string" && /^[a-z]{2}/i.test(body.lang)) input.language = body.lang.slice(0, 2).toLowerCase();
  try {
    const out = await env.AI.run("@cf/openai/whisper-large-v3-turbo", input);
    return json({ text: String((out && out.text) || "").trim() });
  } catch (e) {
    console.log("stt_error", String(e));
    return json({ error: "stt_failed" }, 502);
  }
}

// ---------- Turnstile session (optional) ----------
async function startSession(body, realIp, env, json) {
  if (!env.TURNSTILE_SECRET) return json({ session: "" });
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", String(body.turnstile || ""));
  form.append("remoteip", realIp);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const out = await r.json();
  if (!out.success) return json({ error: "turnstile_failed" }, 401);
  const exp = String(Date.now() + 2 * 3600_000);
  return json({ session: `${exp}.${await hmac(exp, env.SESSION_SECRET)}` });
}
async function validSession(token, env) {
  const [exp, sig] = String(token || "").split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return sig === (await hmac(exp, env.SESSION_SECRET));
}
async function hmac(msg, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
  return btoa(String.fromCharCode(...sig)).replace(/=+$/, "");
}

// ---------- Rate limiting ----------
function ipKey(ip) {
  // Group IPv6 by /64 so a single host cannot rotate addresses to dodge limits (approximate).
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") + "::/64" : ip;
}

export class Quota extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.minute = new Map(); // in-memory per-minute counters; resetting on eviction is fine
  }
  async take(ip, kind) {
    const env = this.env, s = this.ctx.storage, now = Date.now();
    // Gemini's daily quotas reset at midnight Pacific; align the global counter with that.
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(now);
    if ((await s.get("day")) !== day) { await s.deleteAll(); await s.put("day", day); }

    const perMin = Number(env.PER_IP_PER_MIN || 6);
    const perDay = Number(env.PER_IP_PER_DAY || 60);
    const global = Number(kind === "stt" ? env.GLOBAL_STT_PER_DAY || 300 : env.GLOBAL_PER_DAY || 950);

    const mk = `${kind}|${ip}|${Math.floor(now / 60000)}`;
    const m = (this.minute.get(mk) || 0) + 1;
    if (m > perMin) return { ok: false, reason: "slow_down" };

    const ik = `ip:${kind}:${ip}`, gk = `global:${kind}`;
    const i = (await s.get(ik)) || 0, g = (await s.get(gk)) || 0;
    if (i >= perDay) return { ok: false, reason: "ip_daily_limit" };
    if (g >= global) return { ok: false, reason: "daily_limit" };

    if (this.minute.size > 5000) this.minute.clear();
    this.minute.set(mk, m);
    await s.put({ [ik]: i + 1, [gk]: g + 1 });
    return { ok: true };
  }
}
```

### `proxy/wrangler.toml`

```toml
name = "thinking-sharpener-proxy"
main = "src/worker.js"
compatibility_date = "2026-09-01"

# Run the Worker near Google's API rather than near the user. This also avoids Gemini's
# "user location is not supported" error when a nearby Cloudflare data center is in an unsupported region.
[placement]
mode = "smart"

[vars]
ALLOWED_ORIGINS = "https://juktabasu.github.io"   # add capacitor://localhost,https://localhost for app builds
MODELS = "gemini-3.5-flash-lite,gemini-3.1-flash-lite"
THINKING_DEEP = "low"
THINKING_FAST = "minimal"
PER_IP_PER_MIN = "6"
PER_IP_PER_DAY = "60"
GLOBAL_PER_DAY = "950"
GLOBAL_STT_PER_DAY = "300"

[[durable_objects.bindings]]
name = "QUOTA"
class_name = "Quota"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["Quota"]   # SQLite-backed DOs are the ones available on the Free plan

# Optional: enables POST /transcribe (Whisper on Workers AI, 10k free neurons/day). Delete to disable.
[ai]
binding = "AI"
```

### 7.4 Optional: Groq as a third fallback (add only if usage needs it)

```js
// In generate(), after the Gemini loop and before the final return:
if (env.GROQ_API_KEY) {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: "openai/gpt-oss-120b", messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" }, max_completion_tokens: answerTokens + 2048, reasoning_effort: fast ? "low" : "medium" }),
    signal: AbortSignal.timeout(30000),
  }).catch(() => null);
  if (r && r.ok) { const d = await r.json(); const t = d.choices?.[0]?.message?.content; if (t) return json({ text: t, model: "groq" }); }
}
```
Expect this to add only about 3–5 sessions a day, because of the 8k TPM and 200k TPD limits.

### 7.5 Client changes (for whoever edits `index.html` later; not done here)

1. `CONFIG.proxyUrl = "https://thinking-sharpener-proxy.<your-subdomain>.workers.dev/"`. When it is set, the current code already hides the key panel and shows `#privacy`.
2. **Change the privacy copy.** For example: "Your messages are processed by Google Gemini's free tier, where Google may use them to improve its products and human reviewers may read them. Don't include personal or sensitive information. 18+."
3. Change the `rate_limited` message to: "Today's free allowance is used up, or you're going fast. Try again in a minute, or after midnight Pacific."
4. **Mic button** next to `#answer` and `#claimIn`:

```js
// Dictation: Web Speech first, Whisper-on-Worker fallback. Appends to a textarea.
function attachMic(btn, ta){
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, want = false, base = "", mediaRec = null, chunks = [];
  const lang = navigator.language || "en-US";
  const set = on => { btn.setAttribute("aria-pressed", on); btn.textContent = on ? "■ Stop" : "🎤 Speak"; };

  function startWebSpeech(){
    rec = new SR(); rec.lang = lang; rec.continuous = true; rec.interimResults = true;
    base = ta.value ? ta.value.replace(/\s*$/, " ") : "";
    rec.onresult = e => {
      let fin = "", interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++){
        const t = e.results[i][0].transcript;
        e.results[i].isFinal ? (fin += t) : (interim += t);
      }
      if (fin) base += fin.trim() + " ";
      ta.value = base + interim; ta.dispatchEvent(new Event("input"));
    };
    rec.onerror = e => {
      if (["network","service-not-allowed","language-not-supported"].includes(e.error) && CONFIG.proxyUrl){ want = false; startRecorder(); }
      else if (e.error === "not-allowed"){ want = false; set(false); }
    };
    rec.onend = () => { if (want) setTimeout(() => { try{ rec.start(); }catch(_){} }, 250); else set(false); }; // engines auto-stop
    rec.start();
  }
  async function startRecorder(){
    const stream = await navigator.mediaDevices.getUserMedia({audio:true});
    mediaRec = new MediaRecorder(stream, {audioBitsPerSecond: 32000}); chunks = [];
    mediaRec.ondataavailable = e => chunks.push(e.data);
    mediaRec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(chunks, {type: mediaRec.mimeType});
      const b64 = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(blob); });
      btn.textContent = "…";
      try{
        const res = await fetch(CONFIG.proxyUrl.replace(/\/?$/, "/transcribe"), {method:"POST", headers:{"content-type":"application/json"}, body: JSON.stringify({audio:b64, lang})});
        const d = await res.json(); if (d.text) { ta.value = (ta.value ? ta.value.replace(/\s*$/, " ") : "") + d.text; ta.dispatchEvent(new Event("input")); }
      } finally { set(false); }
    };
    mediaRec.start(); set(true);
    setTimeout(() => mediaRec && mediaRec.state === "recording" && mediaRec.stop(), 120000); // keep clips ≤ 2 min
  }
  btn.onclick = () => {
    if (rec && want){ want = false; rec.stop(); return; }
    if (mediaRec && mediaRec.state === "recording"){ mediaRec.stop(); return; }
    want = true; set(true);
    if (SR) { try { startWebSpeech(); return; } catch(_){} }
    if (CONFIG.proxyUrl && window.MediaRecorder) startRecorder(); else { btn.hidden = true; }
  };
}
// Optional read-aloud (must be first triggered from a click on iOS):
const speak = t => { try{ speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = navigator.language; speechSynthesis.speak(u); }catch(_){} };
```

---

## 8. Deploy steps

1. **Gemini key (free tier).**
   - Open <https://aistudio.google.com/apikey> and choose **Create API key**, in a project with **no billing turned on**.
   - In AI Studio, open the rate-limit page for that project. Note the RPM and RPD for `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`.
   - Set `GLOBAL_PER_DAY` to about 95% of their combined RPD.
2. **Cloudflare account.** Sign up at <https://dash.cloudflare.com/sign-up>; the Free plan is enough. Install Node.js 20 or later.
3. **Create the project.** Make a `proxy/` folder holding `wrangler.toml` and `src/worker.js` from §7.3. It is fine to keep this in the repo, because it contains no secrets.
4. **Log in and add the secret:**
   ```bash
   cd proxy
   npx wrangler@latest login
   npx wrangler@latest secret put GEMINI_API_KEY      # paste the key when prompted
   ```
5. **Deploy:** `npx wrangler@latest deploy`. Note the URL it prints, e.g. `https://thinking-sharpener-proxy.<subdomain>.workers.dev`.
6. **Smoke test:**
   ```bash
   curl -s -X POST "https://thinking-sharpener-proxy.<subdomain>.workers.dev/" \
     -H "Origin: https://juktabasu.github.io" -H "content-type: application/json" \
     -d '{"prompt":"You are the coach inside Thinking Sharpener. Claim: \"Cats are better than dogs.\" Reply with only this JSON object: {\"stage\":\"definition\",\"move\":\"Definition\",\"who\":\"Socrates\",\"reflect\":\"\",\"question\":\"...\",\"paths\":[],\"assumption\":\"\",\"claim_now\":\"...\",\"scores\":{\"definition\":1,\"consistency\":0,\"evidence\":0,\"falsifiability\":0,\"otherside\":0,\"humility\":0}}","fast":true,"maxTokens":600}'
   ```
   Expected result: `{"text":"{\"stage\":\"definition\",…}","model":"gemini-3.5-flash-lite"}`. Without the `Origin` header you get 403.
7. **Wire up the client.** Set `CONFIG.proxyUrl` in `index.html`, update the privacy copy, and push to GitHub Pages.
8. **Watch it:** `npx wrangler@latest tail` shows each Gemini failure with the model and status. Check the AI Studio usage page each week.
9. **Optional Turnstile** (when abuse shows up):
   - In the Cloudflare dashboard, go to Turnstile → **Add widget**: hostname `juktabasu.github.io`, mode Managed (or Invisible).
   - Add the secrets: `npx wrangler secret put TURNSTILE_SECRET` and `npx wrangler secret put SESSION_SECRET`. For the second, paste the output of `openssl rand -base64 32`.
   - In the client, render the widget, then `POST /session {turnstile}`. Keep the returned `session` in memory and add it to every request body.
10. **Optional app stores (Capacitor):**
    - Add `capacitor://localhost,https://localhost` to `ALLOWED_ORIGINS`.
    - Use `@capgo/capacitor-speech-recognition` for the mic.
    - Add `NSMicrophoneUsageDescription` and `NSSpeechRecognitionUsageDescription` to the iOS app's settings file (Info.plist).
    - Declare in Apple's privacy labels and Google Play's Data safety form that text goes to Google.
    - Set the age rating to 18+ to match Gemini's terms.

---

## 9. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Google cuts the free tier again (it cut 2.5 Flash from 250 to 20 RPD in December 2025, and Pro has been removed) | **High** over 12 months | App stops working | Model IDs are config (`MODELS`), so moving to a new model needs no code change. The bring-your-own-key path in `index.html` stays as a fallback. Optional Groq or Mistral fallback (§7.4). The global cap shows a clear message. |
| Model retired or renamed (2.5 retired on Vertex 2026-10-20; `gemini-flash-lite-latest` now points to 3.5) | Medium | Errors | Pin GA model IDs. Watch Google's deprecations page. Fallback chain. |
| Free-tier data use and human review | Certain | Privacy and trust | Say so plainly in the privacy note. Ask users not to share sensitive information. Paid tier stops data use (about $0.30/$2.50 per M tokens for 3.5 Flash-Lite, roughly $0.004 per session). |
| Under-18 terms and app-store rating | Medium | Store rejection or terms breach | 18+ rating. No marketing to students under 18. |
| Quota drained by scripts | Medium | Outage until midnight Pacific | Per-IP and global caps (on now); Turnstile (one secret away). |
| "User location not supported" from Gemini when the Worker runs in an unsupported region | Low–medium | Errors for some users | `[placement] mode = "smart"`. Watch `wrangler tail` for 400 `FAILED_PRECONDITION` errors. |
| Web Speech quirks (auto-stop, Edge `network` errors, Brave false positives, broken in WebViews) | High | Mic seems broken | Restart in `onend` with a guard; fall back to Whisper on errors; native plugin in app builds. |
| Weaker model breaks the coaching rules (gives opinions, lenient scores) | Medium | Lower quality | JSON schema; `thinkingLevel: low` on the deep path; build the 20–30-claim eval set from DESIGN.md before launch. |
| Workers AI Whisper minutes run out (~200 min/day) | Low–medium | Fallback STT stops for the day | Separate global STT cap; switch to Groq Whisper (8 h/day) if needed. |
| Free-tier numbers above are from developers' readings, not Google's own tables | Certain | Planning error | Check the numbers in your own AI Studio before launch; all caps are env vars. |

---

## 10. Sources (all checked 2026-11-28)

*How these were gathered: this session's network blocked direct fetches of `ai.google.dev` and other sites, so every figure comes from web-search results that quote or summarize the pages below. Where sources disagreed, this note says so and uses the most recent dated reading.*

**Gemini**
- Rate limits (official; Google no longer lists fixed free numbers): https://ai.google.dev/gemini-api/docs/rate-limits
- Free-project readings, October 2026 (Flash-Lite 15 RPM / 250k TPM / 500 RPD; 3.8 Flash 5 RPM / 20 RPD): https://aipromptshub.co/blog/gemini-api-free-tier-rate-limits · https://imisofts.com/blog/gemini-api-free-tier-limits/ · https://aiplug.work/en/blog/gemini-free-tier-limits · https://discuss.ai.google.dev/t/gemini-3-8-flash-free-tier-20-rpd-is-too-limited-for-practical-evaluation/180609 · https://www.aifreeapi.com/en/posts/gemini-api-rate-limits-per-tier
- December 2025 cut to 20 RPD: https://www.technobezz.com/news/google-slashes-free-gemini-api-requests-to-20-per-day-2025-12-20-gl06
- Pricing and "used to improve our products": https://ai.google.dev/gemini-api/docs/pricing · https://wiki.licenseware.io/catalog/rules/google-gemini-api-unpaid-services-content-used-to-improve-google-products/
- 3.5 Flash-Lite model (GA 2026-07-21): https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/gemini/3-5-flash-lite · https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite
- 3.1 Flash-Lite GA ID: https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-1-flash-lite
- `flash-lite-latest` points to 3.5 (2026-11-24): https://github.com/anomalyco/models.dev/pull/14446
- 2.5 retirement and restrictions: https://modelcanary.com/event/985 · https://www.evalshift.dev/blog/gemini-model-deprecation-migration-checklist
- Structured outputs: https://ai.google.dev/gemini-api/docs/structured-output · https://blog.google/technology/developers/gemini-api-structured-outputs/
- Thinking levels: https://ai.google.dev/gemini-api/docs/gemini-3 · https://docs.cloud.google.com/vertex-ai/generative-ai/docs/start/get-started-with-gemini-3
- Thinking tokens consume `maxOutputTokens`: https://discuss.ai.google.dev/t/finishreason-max-tokens-but-text-is-empty/81874 · https://github.com/googleapis/python-genai/issues/782
- Terms (18+, unpaid services, sensitive data): https://ai.google.dev/gemini-api/terms-archive/terms_10_07_25 · https://ai.google.dev/gemini-api/terms-archive/terms_04_03_25 · https://ai.google.dev/terms
- Available regions: https://ai.google.dev/gemini-api/docs/available-regions
- Live API: https://ai.google.dev/gemini-api/docs/live-api/capabilities · https://ai.google.dev/gemini-api/docs/ephemeral-tokens · https://discuss.ai.google.dev/t/native-audio-live-free-tier-setup-quota-rejection-below-visible-tpm-which-admission-metric-applies/186840
- Audio is 32 tokens per second: https://ai.google.dev/gemini-api/docs/generate-content/tokens.md.txt

**Other LLM providers**
- Groq: https://plugsky.com/articles/free-groq-api-limits · https://klymentiev.com/blog/groq-pricing · https://inferenceapis.com/reference/rate-limits · https://console.groq.com/docs/structured-outputs · https://console.groq.com/docs/your-data · https://groq.com/terms-of-use
- OpenRouter: https://klymentiev.com/blog/openrouter-free-tier · https://www.truefoundry.com/blog/openrouter-free-models-whats-actually-free-and-what-it-costs-you · https://openrouter.ai/docs/guides/privacy/provider-logging
- Cloudflare Workers AI: https://developers.cloudflare.com/workers-ai/platform/pricing/ · https://toolfreebie.com/cloudflare-workers-ai/ · https://kompozy.io/reviews/cloudflare-whisper
- Mistral: https://www.aifreeapi.com/en/posts/mistral-api-free-tier · https://mintlify.wiki/cheahjs/free-llm-api-resources/providers/free/mistral-plateforme
- GitHub Models: https://getaitools.dev/service/github-models · https://toolchew.com/en/review-github-models-2026/
- Cerebras: https://www.morphllm.com/cerebras-pricing · https://benchlm.ai/free-tier/cerebras
- Hugging Face: https://klymentiev.com/blog/huggingface-inference-api · https://www.developersdigest.tech/models/free-api/huggingface
- OpenAI Realtime pricing: https://www.forasoft.com/blog/article/openai-realtime-api-pricing · https://micdrop.dev/blog/openai-realtime-api-pricing

**Hosting**
- Workers Free limits: https://www.cloudhim.com/cloudflare/cloudflare-workers-free-plan-limits · https://developers.cloudflare.com/workers/platform/limits/
- Rate Limiting binding: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
- Durable Objects on Free: https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier · https://developers.cloudflare.com/durable-objects/platform/pricing
- Turnstile: https://blog.cloudflare.com/turnstile-ga/ · https://community.cloudflare.com/t/invisible-mode-in-turnstile-free/653722
- Vercel Hobby non-commercial: https://convika.com/compare/vercel-hobby-commercial-use/ · https://www.lilachbullock.com/is-vercel-free/
- Netlify credits: https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/ · https://netli.fyi/blog/netlify-free-plan-limits-2026
- Deno Deploy: https://www.srvrlss.io/provider/deno-deploy/ · https://pocketlantern.dev/briefs/deno-deploy-request-egress-cpu-budgeting-2026

**Speech**
- Browser support: https://textintoaudio.com/speech-recognition-browser-support · https://caniuse.com/mdn-api_speechrecognition_continuous · https://caniuse.com/mdn-api_speechrecognition_interimresults
- Firefox 160 on-device recognition: https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/160 · https://www.it-connect.tech/firefox-160-adds-mini-window-pip-speed-controls-and-on-device-speech-recognition/
- Chrome on-device (`processLocally`, `available()`, `install()`): https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static · https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/install_static · https://modernwebweekly.substack.com/p/on-device-speech-recognition-in-pwas · https://github.com/amngy/glossa/issues/47
- Auto-stop and restart: https://groups.google.com/a/chromium.org/g/chromium-html5/c/s2XhT-Y5qAc · https://lists.w3.org/Archives/Public/public-speech-api/2015May/0000.html
- Edge `network` errors: https://techcommunity.microsoft.com/discussions/edgeinsiderdiscussions/web-speech-api-not-working-in-edge-v-147/4514880
- Brave: https://github.com/brave/brave-browser/issues/2802
- Safari: https://developer.apple.com/forums/thread/775699 · https://blog.addpipe.com/apple-speechanalyzer-api/
- WKWebView bug: https://bugs.webkit.org/show_bug.cgi?id=239816
- Android WebView: https://issues.chromium.org/41172064
- Capacitor plugins: https://github.com/Cap-go/capacitor-speech-recognition · https://github.com/capacitor-community/speech-recognition
- In-browser Whisper: https://github.com/tanpreetjolly/browser-whisper · https://www.assemblyai.com/blog/offline-speech-recognition-whisper-browser-node-js · https://huggingface.co/posts/Xenova/486935205804807
- Groq Whisper limits: https://spokenly.app/blog/free-speech-to-text-apis · https://www.ayautomate.com/free-models/groq-whisper-large-v3
- speechSynthesis: https://caniuse.com/speech-synthesis · https://readium.org/speech/docs/WebSpeech.html · https://developer.apple.com/forums/thread/764438
