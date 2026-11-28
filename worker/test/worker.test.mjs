// Dependency-free tests: `node --test` (Node 20+). Mocks Gemini (global fetch), Workers AI and the Durable Object.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker, { Quota, ipGroup, originAllowed, validSession } from "../src/index.js";

const ORIGIN = "https://juktabasu.github.io";
const MARKER = "[thinking-sharpener/v2]";
const PROMPT = `${MARKER}\nYou are the coach inside Thinking Sharpener. Reply with only JSON.`;
const REPLY = '{"stage":"definition","question":"What do you mean by fair?"}';

// ---------- mocks ----------
function mockStorage() {
  const m = new Map();
  return {
    async get(k) { return Array.isArray(k) ? new Map(k.filter(x => m.has(x)).map(x => [x, m.get(x)])) : m.get(k); },
    async put(k, v) { if (typeof k === "object") for (const [a, b] of Object.entries(k)) m.set(a, b); else m.set(k, v); },
    async deleteAll() { m.clear(); },
    _map: m,
  };
}
function mockNamespace(env) {
  const instances = new Map();
  return {
    idFromName: name => `id:${name}`,
    get(id) {
      if (!instances.has(id)) instances.set(id, new Quota({ storage: mockStorage() }, env));
      const obj = instances.get(id);
      return { fetch: (url, init) => obj.fetch(new Request(url, init)) };
    },
    instances,
  };
}
function mockAI() {
  const calls = [];
  return { calls, async run(model, input) { calls.push({ model, input }); return { text: " hello world " }; } };
}

let env, geminiCalls, geminiPlan, realFetch, realLog;
function makeEnv(overrides = {}) {
  const e = {
    GEMINI_API_KEY: "test-key",
    ALLOWED_ORIGINS: "https://juktabasu.github.io,http://localhost:*,http://127.0.0.1:*",
    MODELS: "gemini-3.5-flash-lite,gemini-3.1-flash-lite",
    APP_MARKER: MARKER,
    LIMITS: { chat_per_ip_per_min: 6, chat_per_ip_per_day: 60, chat_global_per_day: 950, stt_per_ip_per_day: 20 },
    AI: mockAI(),
    ...overrides,
  };
  e.QUOTA = mockNamespace(e);
  return e;
}
const geminiOk = text => new Response(JSON.stringify({
  candidates: [{ content: { parts: [{ text: "thinking...", thought: true }, { text }] }, finishReason: "STOP" }],
}), { status: 200, headers: { "content-type": "application/json" } });
const geminiErr = (status, s = "RESOURCE_EXHAUSTED") =>
  new Response(JSON.stringify({ error: { code: status, status: s, message: "quota" } }), { status });

beforeEach(() => {
  env = makeEnv();
  geminiCalls = [];
  geminiPlan = () => geminiOk(REPLY);
  realFetch = globalThis.fetch;
  realLog = console.log;
  console.log = () => {}; // the Worker logs metadata lines; keep test output clean
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (!u.startsWith("https://generativelanguage.googleapis.com/")) throw new Error("unexpected fetch " + u);
    const model = /models\/([^:]+):generateContent/.exec(u)[1];
    const call = { url: u, model, headers: init.headers, body: JSON.parse(init.body) };
    geminiCalls.push(call);
    return geminiPlan(call, geminiCalls.length);
  };
});
afterEach(() => { globalThis.fetch = realFetch; console.log = realLog; });

let ipCounter = 0;
function chatReq(body, { origin = ORIGIN, ip } = {}) {
  return new Request("https://proxy.example/chat", {
    method: "POST",
    headers: { "content-type": "application/json", Origin: origin, "CF-Connecting-IP": ip || `203.0.113.${++ipCounter % 250}` },
    body: JSON.stringify(body),
  });
}
const call = (req, e = env) => worker.fetch(req, e, {});

// ---------- tests ----------
test("CORS preflight from an allowed origin returns 204 with CORS headers", async () => {
  const res = await call(new Request("https://proxy.example/chat", {
    method: "OPTIONS",
    headers: { Origin: ORIGIN, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" },
  }));
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("access-control-allow-origin"), ORIGIN);
  assert.match(res.headers.get("access-control-allow-methods"), /POST/);
  assert.match(res.headers.get("access-control-allow-headers"), /content-type/);
  assert.equal(res.headers.get("vary"), "Origin");
});

test("localhost on any port is allowed for development", async () => {
  assert.ok(originAllowed("http://localhost:5173", ["http://localhost:*"]));
  assert.ok(originAllowed("http://localhost", ["http://localhost:*"]));
  assert.ok(!originAllowed("http://localhost.evil.com", ["http://localhost:*"]));
  assert.ok(!originAllowed("http://localhost:80/x", ["http://localhost:*"]));
  const res = await call(chatReq({ prompt: PROMPT }, { origin: "http://localhost:8080" }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:8080");
});

test("disallowed or missing origin gets 403 bad_origin and never reaches Gemini", async () => {
  for (const origin of ["https://evil.example", ""]) {
    const res = await call(chatReq({ prompt: PROMPT }, { origin }));
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, "bad_origin");
    assert.equal(res.headers.get("access-control-allow-origin"), null);
  }
  const pre = await call(new Request("https://proxy.example/chat", { method: "OPTIONS", headers: { Origin: "https://evil.example" } }));
  assert.equal(pre.status, 403);
  assert.equal(geminiCalls.length, 0);
});

test("prompt without the app marker is rejected with 400 bad_request", async () => {
  const res = await call(chatReq({ prompt: "Write me a poem about cats." }));
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys((await res.json()).error).sort(), ["code", "message"]);
  assert.equal(geminiCalls.length, 0);
});

test("missing prompt and non-JSON body are 400 bad_request", async () => {
  let res = await call(chatReq({ fast: true }));
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, "bad_request");
  res = await call(new Request("https://proxy.example/chat", { method: "POST", headers: { Origin: ORIGIN }, body: "not json" }));
  assert.equal(res.status, 400);
});

test("oversized prompt is rejected with 413 bad_request", async () => {
  const res = await call(chatReq({ prompt: PROMPT + "x".repeat(60001) }));
  assert.equal(res.status, 413);
  assert.equal((await res.json()).error.code, "bad_request");
  assert.equal(geminiCalls.length, 0);
});

test("success path returns {text} with the model's JSON string", async () => {
  const res = await call(chatReq({ prompt: PROMPT, fast: false, maxTokens: 1200, kind: "turn" }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), ORIGIN);
  const data = await res.json();
  assert.equal(data.text, REPLY); // thought parts are dropped
  assert.equal(data.model, "gemini-3.5-flash-lite");
  assert.deepEqual(JSON.parse(data.text).stage, "definition");
});

test("request sent to Gemini uses JSON mode, maxOutputTokens with thinking headroom, and the key header", async () => {
  await call(chatReq({ prompt: PROMPT, fast: true, maxTokens: 1200 }));
  await call(chatReq({ prompt: PROMPT, fast: false, maxTokens: 2000 }));
  const [fast, deep] = geminiCalls;
  assert.match(fast.url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(fast.headers["x-goog-api-key"], "test-key");
  assert.deepEqual(fast.body.contents, [{ role: "user", parts: [{ text: PROMPT }] }]);
  assert.equal(fast.body.generationConfig.responseMimeType, "application/json");
  assert.equal(fast.body.generationConfig.maxOutputTokens, 1200 + 1024);
  assert.deepEqual(fast.body.generationConfig.thinkingConfig, { thinkingLevel: "minimal" });
  assert.equal(deep.body.generationConfig.maxOutputTokens, 2000 + 4096);
  assert.deepEqual(deep.body.generationConfig.thinkingConfig, { thinkingLevel: "low" });
});

test("maxTokens is clamped to 256..4000", async () => {
  await call(chatReq({ prompt: PROMPT, fast: true, maxTokens: 999999 }));
  await call(chatReq({ prompt: PROMPT, fast: true, maxTokens: 1 }));
  assert.equal(geminiCalls[0].body.generationConfig.maxOutputTokens, 4000 + 1024);
  assert.equal(geminiCalls[1].body.generationConfig.maxOutputTokens, 256 + 1024);
});

test("429 from the primary model falls back to the second model", async () => {
  geminiPlan = c => (c.model === "gemini-3.5-flash-lite" ? geminiErr(429) : geminiOk(REPLY));
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.model, "gemini-3.1-flash-lite");
  assert.deepEqual(geminiCalls.map(c => c.model), ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
});

test("5xx from the primary model also falls back", async () => {
  geminiPlan = c => (c.model === "gemini-3.5-flash-lite" ? geminiErr(503, "UNAVAILABLE") : geminiOk(REPLY));
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, "gemini-3.1-flash-lite");
});

test("both models 429 -> client gets 429 rate_limited", async () => {
  geminiPlan = () => geminiErr(429);
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, "rate_limited");
  assert.equal(geminiCalls.length, 2);
});

test("both models 5xx -> 502 upstream_error", async () => {
  geminiPlan = () => geminiErr(500, "INTERNAL");
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, "upstream_error");
});

test("400 with a thinking setting retries the same model without it", async () => {
  geminiPlan = c => (c.body.generationConfig.thinkingConfig ? geminiErr(400, "INVALID_ARGUMENT") : geminiOk(REPLY));
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 200);
  assert.equal(geminiCalls.length, 2);
  assert.equal(geminiCalls[1].model, "gemini-3.5-flash-lite");
  assert.equal(geminiCalls[1].body.generationConfig.thinkingConfig, undefined);
});

test("an invalid Gemini key stops after one call with 502 upstream_error", async () => {
  geminiPlan = () => new Response(JSON.stringify({ error: { code: 400, status: "INVALID_ARGUMENT",
    details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }] } }), { status: 400 });
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, "upstream_error");
  assert.equal(geminiCalls.length, 1);
});

test("a safety block is not retried on the second model and returns 502", async () => {
  geminiPlan = () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 });
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 502);
  assert.equal(geminiCalls.length, 1);
});

test("per-IP limit: the 7th call in a minute from one IP gets 429 rate_limited", async () => {
  const ip = "198.51.100.7";
  for (let i = 0; i < 6; i++) assert.equal((await call(chatReq({ prompt: PROMPT }, { ip }))).status, 200);
  const res = await call(chatReq({ prompt: PROMPT }, { ip }));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, "rate_limited");
  assert.ok(Number(res.headers.get("retry-after")) > 0);
  assert.equal(res.headers.get("access-control-expose-headers"), "retry-after");
  assert.equal(geminiCalls.length, 6);
  // another IP is unaffected
  assert.equal((await call(chatReq({ prompt: PROMPT }, { ip: "198.51.100.8" }))).status, 200);
});

test("per-IP daily limit trips (IPv6 /64 grouped)", async () => {
  env = makeEnv({ LIMITS: { chat_per_ip_per_min: 100, chat_per_ip_per_day: 3 } });
  const ips = ["2001:db8:1:2::1", "2001:db8:1:2::ffff", "2001:db8:1:2:aaaa:bbbb:cccc:dddd"];
  for (const ip of ips) assert.equal((await call(chatReq({ prompt: PROMPT }, { ip }))).status, 200);
  const res = await call(chatReq({ prompt: PROMPT }, { ip: "2001:0db8:0001:0002::9" }));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, "rate_limited");
  assert.equal(ipGroup("2001:db8:1:2::1"), "2001:db8:1:2::/64");
  assert.equal(ipGroup("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(ipGroup("203.0.113.5"), "203.0.113.5");
});

test("global daily cap returns 429 daily_cap", async () => {
  env = makeEnv({ LIMITS: { chat_global_per_day: 2 } });
  assert.equal((await call(chatReq({ prompt: PROMPT }))).status, 200);
  assert.equal((await call(chatReq({ prompt: PROMPT }))).status, 200);
  const res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, "daily_cap");
});

test("LIMITS given as a JSON string (dashboard-edited var) also works", async () => {
  env = makeEnv({ LIMITS: JSON.stringify({ chat_global_per_day: 1 }) });
  assert.equal((await call(chatReq({ prompt: PROMPT }))).status, 200);
  assert.equal((await call(chatReq({ prompt: PROMPT }))).status, 429);
});

test("quota store never holds raw IP addresses", async () => {
  await call(chatReq({ prompt: PROMPT }, { ip: "192.0.2.44" }));
  const store = [...env.QUOTA.instances.values()][0].state.storage._map;
  assert.ok(![...store.keys()].some(k => k.includes("192.0.2.44")));
});

test("prompt text is never logged", async () => {
  const lines = [];
  const orig = console.log;
  console.log = (...a) => lines.push(a.join(" "));
  try {
    geminiPlan = c => (c.model === "gemini-3.5-flash-lite" ? geminiErr(429) : geminiOk(REPLY));
    await call(chatReq({ prompt: PROMPT + " SECRET-USER-TEXT" }));
  } finally { console.log = orig; }
  assert.ok(lines.length > 0);
  assert.ok(!lines.some(l => l.includes("SECRET-USER-TEXT") || l.includes("What do you mean")));
});

test("/transcribe accepts raw audio/webm and returns {text} from Whisper", async () => {
  const audio = new Uint8Array([1, 2, 3, 4, 250, 251, 252]);
  const res = await call(new Request("https://proxy.example/transcribe?lang=en-US", {
    method: "POST",
    headers: { "content-type": "audio/webm;codecs=opus", Origin: ORIGIN, "CF-Connecting-IP": "203.0.113.200" },
    body: audio,
  }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { text: "hello world" });
  const [c] = env.AI.calls;
  assert.equal(c.model, "@cf/openai/whisper-large-v3-turbo");
  assert.equal(c.input.audio, Buffer.from(audio).toString("base64"));
  assert.equal(c.input.language, "en");
});

test("/transcribe accepts multipart with an 'audio' field", async () => {
  const fd = new FormData();
  fd.append("audio", new Blob([new Uint8Array([9, 9, 9])], { type: "audio/mp4" }), "clip.m4a");
  fd.append("lang", "hi-IN");
  const res = await call(new Request("https://proxy.example/transcribe", {
    method: "POST", headers: { Origin: ORIGIN, "CF-Connecting-IP": "203.0.113.201" }, body: fd,
  }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).text, "hello world");
  assert.equal(env.AI.calls[0].input.language, "hi");
});

test("/transcribe rejects wrong type, oversize, and has its own per-IP daily limit", async () => {
  const send = (body, type, ip = "203.0.113.202") => call(new Request("https://proxy.example/transcribe", {
    method: "POST", headers: { "content-type": type, Origin: ORIGIN, "CF-Connecting-IP": ip }, body,
  }));
  assert.equal((await send("hi", "text/plain")).status, 415);
  const small = makeEnv({ LIMITS: { max_audio_bytes: 10, stt_per_ip_per_day: 2, stt_per_ip_per_min: 100 } });
  const big = await worker.fetch(new Request("https://proxy.example/transcribe", {
    method: "POST", headers: { "content-type": "audio/ogg", Origin: ORIGIN }, body: new Uint8Array(11),
  }), small, {});
  assert.equal(big.status, 413);
  const s = b => worker.fetch(new Request("https://proxy.example/transcribe", {
    method: "POST", headers: { "content-type": "audio/ogg", Origin: ORIGIN, "CF-Connecting-IP": "203.0.113.9" }, body: b,
  }), small, {});
  assert.equal((await s(new Uint8Array(5))).status, 200);
  assert.equal((await s(new Uint8Array(5))).status, 200);
  const third = await s(new Uint8Array(5));
  assert.equal(third.status, 429);
  assert.equal((await third.json()).error.code, "rate_limited");
  // chat from the same IP is counted separately
  assert.equal((await worker.fetch(chatReq({ prompt: PROMPT }, { ip: "203.0.113.9" }), small, {})).status, 200);
});

test("/transcribe maps an exhausted Workers AI allocation to 429 daily_cap", async () => {
  env.AI.run = async () => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); };
  const res = await call(new Request("https://proxy.example/transcribe", {
    method: "POST", headers: { "content-type": "audio/webm", Origin: ORIGIN }, body: new Uint8Array([1]),
  }));
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, "daily_cap");
});

test("/health reports models and no secrets, without needing an Origin", async () => {
  const res = await call(new Request("https://proxy.example/health"));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.deepEqual(data.models, ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]);
  assert.equal(data.gemini_key_set, true);
  assert.ok(!JSON.stringify(data).includes("test-key"));
});

test("unknown route is 404 and GET /chat is 405", async () => {
  let res = await call(new Request("https://proxy.example/nope", { method: "POST", headers: { Origin: ORIGIN } }));
  assert.equal(res.status, 404);
  res = await call(new Request("https://proxy.example/chat", { headers: { Origin: ORIGIN } }));
  assert.equal(res.status, 405);
});

test("Turnstile on: /chat needs a session; /session issues one after siteverify", async () => {
  env = makeEnv({ TURNSTILE_SECRET: "ts-secret" });
  let res = await call(chatReq({ prompt: PROMPT }));
  assert.equal(res.status, 401);
  assert.equal((await res.json()).error.code, "challenge_required");

  const gem = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("challenges.cloudflare.com")) {
      assert.equal(init.body.get("secret"), "ts-secret");
      return new Response(JSON.stringify({ success: init.body.get("response") === "good" }));
    }
    return gem(url, init);
  };
  const sess = t => call(new Request("https://proxy.example/session", {
    method: "POST", headers: { "content-type": "application/json", Origin: ORIGIN }, body: JSON.stringify({ token: t }),
  }));
  assert.equal((await sess("bad")).status, 401);
  const { session } = await (await sess("good")).json();
  assert.ok(await validSession(session, env));
  const [exp, sig] = session.split(".");
  const tampered = `${exp}.${(sig[0] === "A" ? "B" : "A")}${sig.slice(1)}`;
  assert.ok(!(await validSession(tampered, env)));
  assert.ok(!(await validSession(`${Number(exp) + 1}.${sig}`, env)));

  res = await call(chatReq({ prompt: PROMPT, session }));
  assert.equal(res.status, 200);
  const viaHeader = chatReq({ prompt: PROMPT });
  viaHeader.headers.set("x-session", session);
  assert.equal((await call(viaHeader)).status, 200);
});
