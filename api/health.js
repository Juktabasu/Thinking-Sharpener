// GET /api/health            -> {ok, models, gemini_key_set}. Never returns the key.
// GET /api/health?test=turn  -> runs one real first-turn prompt through each model and checks the reply's shape.
// GET /api/health?test=decision -> same, with a decision claim; also reports the decision_shape chosen.
const SAMPLE_TURN = require("./_sample-turn.js");
const SAMPLE_DECISION = require("./_sample-decision.js");
const { models, callGemini } = require("./_gemini.js");
const REQUIRED = ["stage", "move", "question", "scores", "claim_now"];
let lastTest = 0;

module.exports = async (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  const list = models();
  const test = req.query && req.query.test;
  if (test !== "turn" && test !== "decision") {
    return res.status(200).json({ ok: !!key, models: list, gemini_key_set: !!key });
  }
  if (!key) return res.status(500).json({ ok: false, error: "GEMINI_API_KEY not set" });
  if (Date.now() - lastTest < 20000) return res.status(429).json({ ok: false, error: "Test ran moments ago; wait 20 seconds." });
  lastTest = Date.now();
  const results = [];
  for (const model of list) {
    const t0 = Date.now();
    const r = await callGemini(model, test === "decision" ? SAMPLE_DECISION : SAMPLE_TURN, 1200, key);
    const row = { model, ok: r.ok, ms: Date.now() - t0 };
    if (r.ok) {
      try {
        const j = JSON.parse(r.text);
        row.missing = REQUIRED.filter(k => !(k in j));
        row.valid = row.missing.length === 0;
        row.question = String(j.question || "").slice(0, 160);
        row.move = j.move; row.claim_type = j.claim_type; row.decision_shape = j.decision_shape;
      } catch (e) { row.valid = false; row.error = "reply was not JSON"; }
    } else { row.status = r.status; row.reason = r.reason; }
    results.push(row);
  }
  res.status(200).json({ ok: results.some(r => r.valid), first_working: (results.find(r => r.valid) || {}).model || null, results });
};
