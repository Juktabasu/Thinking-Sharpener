// Unit tests for the Algorithms to Live By additions in index.html: the 18 moves, the decision shapes,
// move selection per prompt, the shape guess, and the verdict's algorithmic check (arithmetic + quote validation).
// Run: node --test tests/*.test.mjs
// Like optimizer.test.mjs, this slices the block between /* OPTIMIZER:BEGIN */ and /* OPTIMIZER:END */ out of
// index.html and evaluates it in a vm, so it tests exactly the code the page runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const a = html.indexOf("/* OPTIMIZER:BEGIN"), b = html.indexOf("/* OPTIMIZER:END */");
assert.ok(a > 0 && b > a, "optimizer block markers not found in index.html");
const T = vm.runInNewContext(html.slice(a, b) + `
;({movesFor, guessShape, guessClaimType, normShape, shapeFor, algoShape, personTexts, algorithmicCheck, numbersIn, lookCount,
   reduceTurn, CONFIG, DIMENSIONS, MOVES, CLAIM_TYPES, MODES, GENERAL_MOVES, DECISION_SHAPES, SHAPE_TYPES, ALGO_RULES})`, {});
const K = T.DIMENSIONS.map(d => d.key);
const CTK = T.CLAIM_TYPES.map(c => c.key);
const MODES = Object.keys(T.MODES);
const NEW = ["look_then_leap","can_go_back","search_threshold","time_horizon","untested_option","recency_check","schedule_metric",
  "switching_cost","prior_shape","track_record","holdout","proxy_metric","relax_constraint","local_peak","backoff","cascade_check",
  "change_the_game","process_vs_outcome"];
const words = s => s.trim().split(/\s+/).length;

/* ---------- library integrity ---------- */
test("library: 60 unique moves, 18 new ones credited to Christian & Griffiths with a chapter", () => {
  const ids = T.MOVES.map(m => m.id);
  assert.equal(ids.length, 60);
  assert.equal(new Set(ids).size, 60, "duplicate move id");
  NEW.forEach(id => {
    const m = T.MOVES.find(x => x.id === id);
    assert.ok(m, "missing " + id);
    assert.match(m.by, /^Christian & Griffiths, (ch\. \d+|Conclusion)$/, id + " by: " + m.by);
    assert.match(m.source, /^Christian & Griffiths, Algorithms to Live By, /, id);
  });
  // Existing moves got a source extension instead of a duplicate.
  ["regret_min","value_of_information","base_rate","calibrate","second_order","pyramid"].forEach(id =>
    assert.match(T.MOVES.find(m => m.id === id).source, /; Christian & Griffiths ch\. /, id));
  assert.doesNotMatch(T.MOVES.find(m => m.id === "reversibility").source, /Christian/, "reversibility is unchanged by design");
});

test("library: every move's dims and claim types are valid, templates are 35 words or fewer", () => {
  T.MOVES.forEach(m => {
    assert.ok(m.feeds.length >= 1, m.id);
    m.feeds.forEach(f => assert.ok(K.includes(f), `${m.id} feeds ${f}`));
    m.types.forEach(t => assert.ok(CTK.includes(t), `${m.id} type ${t}`));
    assert.ok(words(m.template) <= 35, `${m.id}: ${words(m.template)} words`);
    assert.ok(!/\d/.test(m.template), `${m.id} template supplies a number`);
  });
});

test("library: 8 shapes; every frame, rule and claim-type/mode move resolves", () => {
  const ids = new Set(T.MOVES.map(m => m.id));
  assert.equal(T.DECISION_SHAPES.length, 8);
  assert.deepEqual([...T.DECISION_SHAPES.map(s => s.key)],
    ["stopping","explore_exploit","ordering","prediction","strategic","constrained","retry","overload"]);
  T.DECISION_SHAPES.forEach(s => {
    assert.ok(s.frames.length >= 4, s.key);
    s.frames.forEach(id => assert.ok(ids.has(id), `${s.key} frame ${id}`));
    s.rules.forEach(r => assert.ok(T.ALGO_RULES[r], `${s.key} rule ${r}`));
    assert.ok(s.name && s.ch && s.desc && typeof s.cue.test === "function", s.key);
  });
  T.CLAIM_TYPES.forEach(c => c.moves.forEach(id => assert.ok(ids.has(id), `${c.key} move ${id}`)));
  Object.entries(T.MODES).forEach(([k, m]) => m.moves.forEach(id => assert.ok(ids.has(id), `${k} move ${id}`)));
  T.SHAPE_TYPES.forEach(t => assert.ok(CTK.includes(t), t));
  // Every new move is reachable: some shape frames it, or a claim type or mode lists it.
  NEW.forEach(id => assert.ok(T.DECISION_SHAPES.some(s => s.frames.includes(id)) || T.CLAIM_TYPES.some(c => c.moves.includes(id)), id));
});

/* ---------- move selection ---------- */
test("prompts: 10-16 moves for every claim type x mode x shape, frames and core moves keep their place", () => {
  const cap = T.CONFIG.optimizer.maxMovesInPrompt, nf = T.CONFIG.optimizer.framesInPrompt;
  for (const ct of CTK) for (const mode of MODES) for (const sh of [null, ...T.DECISION_SHAPES.map(s => s.key)]) {
    const list = T.movesFor(ct, mode, null, sh), ids = list.map(m => m.id), tag = `${ct}/${mode}/${sh}`;
    assert.ok(list.length >= 10 && list.length <= cap, `${tag}: ${list.length}`);
    assert.equal(new Set(ids).size, ids.length, `${tag}: duplicate`);
    const c = T.CLAIM_TYPES.find(x => x.key === ct);
    list.forEach(m => assert.ok(c.moves.includes(m.id) || m.types.includes(ct), `${tag}: ${m.id} does not suit ${ct}`));
    ["define_terms","elenchus","know_vs_assume"].forEach(id => assert.ok(ids.includes(id), `${tag}: core move ${id} dropped`));
    if (sh) {
      const fits = T.DECISION_SHAPES.find(s => s.key === sh).frames.filter(id => { const m = T.MOVES.find(x => x.id === id); return c.moves.includes(id) || m.types.includes(ct); });
      fits.slice(0, nf).forEach(id => assert.ok(ids.includes(id), `${tag}: frame ${id} missing`));
    }
  }
  // A decision about whether to keep looking gets the stopping frames.
  const d = T.movesFor("decision", "Decide", null, "stopping").map(m => m.id);
  ["look_then_leap","can_go_back","search_threshold","reversibility"].forEach(id => assert.ok(d.includes(id), id));
  // Without a shape the old order is unchanged for an ethical claim in Test mode (the e2e's first prompt).
  assert.equal(T.movesFor("normative", "Test").length, 16);
});

/* ---------- decision shape: first guess, model value, lock ---------- */
test("shape guess from cue words on sample claims", () => {
  const cases = [
    ["I should take the apartment I saw today rather than keep looking for a better one.", "stopping"],
    ["I should take the job offer I have now instead of holding out for a better one.", "stopping"],
    ["I should stick with my current job rather than try something new.", "explore_exploit"],
    ["We should switch to a new supplier instead of our favourite one.", "explore_exploit"],
    ["I need to prioritise my backlog before the deadline.", "ordering"],
    ["This project will take about six months.", "prediction"],
    ["I should keep trying to reach my landlord even though he doesn’t reply.", "retry"],
    ["I'm overwhelmed by constant interruptions at work.", "overload"],
    ["We should cut our price because competitors will undercut us.", "strategic"],
    ["I should find the perfect plan that meets every constraint.", "constrained"],
    ["Bitcoin will be worth more in 2030.", "prediction"],                       // predictive claims default to prediction
    ["I should learn to code properly even though AI can now write most code for me.", null],
    ["Remote work makes teams less productive.", null]                         // causal: no shape
  ];
  for (const [text, want] of cases) {
    const ct = T.guessClaimType(text);
    assert.equal(T.guessShape(text, ct), want, `${text} (${ct})`);
  }
  // Only decision, prediction and personal claims get a shape.
  assert.equal(T.guessShape("Apartments in this city are too expensive to keep looking.", "empirical"), null);
});

test("shape from the model: aliases, explicit null clears, missing keeps, the person's choice locks", () => {
  assert.equal(T.normShape("Explore/Exploit"), "explore_exploit");
  assert.equal(T.normShape("optimal stopping"), "stopping");
  assert.equal(T.normShape("none"), null);
  assert.equal(T.normShape(null), null);
  assert.equal(T.normShape(undefined), undefined);
  assert.equal(T.normShape("astrology"), undefined);
  const st = {claimType:"decision", claimTypeLocked:false, decisionShape:"stopping", shapeLocked:false, turns:[], scores:{}, challenges:[], history:[], opt:{lowStreak:0}};
  T.reduceTurn(st, {claim_type:"decision", decision_shape:"explore_exploit", updates:[]}, {n:0});
  assert.equal(st.decisionShape, "explore_exploit");
  T.reduceTurn(st, {claim_type:"decision", updates:[]}, {n:0});
  assert.equal(st.decisionShape, "explore_exploit", "missing field keeps the shape");
  T.reduceTurn(st, {claim_type:"decision", decision_shape:null, updates:[]}, {n:0});
  assert.equal(st.decisionShape, null, "explicit null clears");
  Object.assign(st, {decisionShape:"stopping", shapeLocked:true});
  T.reduceTurn(st, {claim_type:"decision", decision_shape:"prediction", updates:[]}, {n:0});
  assert.equal(st.decisionShape, "stopping", "a shape the person chose is not overwritten");
  // shapeFor gates by claim type; algoShape also needs a personal claim to be framed as a search by the person.
  assert.equal(T.shapeFor({claimType:"causal", decisionShape:"stopping"}), null);
  assert.equal(T.shapeFor({claimType:"decision", decisionShape:"stopping"}).key, "stopping");
  const pers = {claimType:"personal", decisionShape:"retry", shapeLocked:false, claim0:"I'm bad at relationships.", turns:[]};
  assert.equal(T.algoShape(pers), null, "personal claim not framed as a search: no check");
  pers.turns = [{role:"user", text:"I keep trying to call her and she doesn't reply."}];
  assert.equal(T.algoShape(pers).key, "retry");
  assert.equal(T.algoShape({...pers, turns:[{role:"user", text:"no", stuck:true}], shapeLocked:true}).key, "retry", "the person chose it");
});

/* ---------- algorithmic check ---------- */
const CLAIM = "I should take the apartment I saw today rather than keep looking for a better one.";
const say = (...answers) => [CLAIM, ...answers];
const YES = {one_at_a_time:true, no_recall:true, rank_only:true, goal_best:true};
const check = (raw, texts, shape) => T.algorithmicCheck(raw, texts, shape === undefined ? "stopping" : shape);

test("look-then-leap: exact look counts match the reference values", () => {
  const ref = {3:1, 5:2, 10:3, 12:4, 20:7, 50:18, 100:37};
  for (const [n, k] of Object.entries(ref)) assert.equal(T.lookCount(+n).k, k, `n=${n}`);
  assert.equal(Math.round(T.lookCount(3).p * 100), 50);
  assert.equal(Math.round(T.lookCount(10).p * 1000), 399);
  assert.equal(Math.round(T.lookCount(100).p * 1000), 371);
});

test("look-then-leap from the person's typed numbers: look phase, phase complete, past it", () => {
  const t = say("I've looked at 2 apartments and expect to see about 10 before my lease ends.");
  const r = check({rule:"look_then_leap", quotes:["looked at 2 apartments", "expect to see about 10"], n_seen:2, n_total:10, ...YES}, t);
  assert.equal(r.status, "applies");
  assert.equal(r.text, "You have seen 2 of about 10. Under the 37% rule you are still in the look phase: it would look at 3 before committing, so 1 more.");
  assert.match(r.calc, /For 10 options the exact best is to look at 3, then leap; that finds the very best 40% of the time\./);
  assert.deepEqual([...r.quotes], ["looked at 2 apartments", "expect to see about 10"]);
  // 3 of about 10: the exact rule looks at 3, so the look phase is complete (it is not "37% of 10 = 3.7").
  const t3 = say("I've looked at 3 apartments and expect to see about 10");
  const r3 = check({rule:"look_then_leap", quotes:["I've looked at 3 apartments and expect to see about 10"], n_seen:3, n_total:10, ...YES}, t3);
  assert.match(r3.text, /^You have seen 3 of about 10, which completes the 37% rule's look phase/);
  // Number words count, and so does a quote with other spacing and case.
  const r4 = check({rule:"look_then_leap", quotes:["SEEN   five places", "maybe twelve in total"], n_seen:5, n_total:12, ...YES},
    say("I have seen five places so far, maybe twelve in total."));
  assert.match(r4.text, /past the look phase.*about 40% of the time/);
});

test("anti-hallucination: fabricated quotes and numbers are discarded, never shown", () => {
  const t = say("I've looked at 3 apartments so far and expect to see about 12.");
  // The quote is not in the person's words: nothing is shown.
  assert.equal(check({rule:"look_then_leap", quotes:["I have seen 3 of 12 flats"], n_seen:3, n_total:12, ...YES}, t), null);
  // A real quote, but n_total is not in it: the number is dropped and the rule cannot run.
  assert.equal(check({rule:"look_then_leap", quotes:["looked at 3 apartments so far"], n_seen:3, n_total:12, ...YES}, t), null);
  // A number the model changed (12 -> 20) is dropped even though a quote checks out.
  assert.equal(check({rule:"look_then_leap", quotes:["looked at 3 apartments so far", "expect to see about 12"], n_seen:3, n_total:20, ...YES}, t), null);
  // A fabricated extra quote and number are left out; the verified ones still compute.
  const r = check({rule:"look_then_leap", quotes:["looked at 3 apartments so far", "expect to see about 12", "each viewing costs me $500"],
    n_seen:3, n_total:12, cost_per_round:500, ...YES}, t);
  assert.equal(r.text, "You have seen 3 of about 12. Under the 37% rule you are still in the look phase: it would look at 4 before committing, so 1 more.");
  assert.equal(r.rejected, 1);
  assert.ok(!JSON.stringify(r).includes("500"), "fabricated number must not appear anywhere in the result");
  // One "3" cannot back two inputs.
  assert.equal(check({rule:"look_then_leap", quotes:["looked at 3 apartments so far"], n_seen:3, n_total:3, ...YES}, t), null);
  // One-word quotes are too weak to count; quotes from the coach's words do not count.
  assert.equal(check({rule:"look_then_leap", quotes:["12"], n_seen:3, n_total:12, ...YES}, t), null);
  assert.equal(check({rule:"look_then_leap", quotes:["how many have you seen so far"], ...YES}, t), null);
  // A rule from another shape is refused.
  assert.equal(check({rule:"laplace", quotes:["looked at 3 apartments so far"], successes:3, tries:12}, t), null);
});

test("assumptions: a failed one gives the does-not-apply sentence; an unknown one the conditional", () => {
  const t = say("I've seen 4 flats out of maybe 12, and I could still go back to the first one if nothing beats it.");
  const q = ["seen 4 flats out of maybe 12", "I could still go back to the first one"];
  const na = check({rule:"look_then_leap", quotes:q, n_seen:4, n_total:12, ...YES, no_recall:false}, t);
  assert.equal(na.status, "not_applicable");
  assert.equal(na.text, "The 37% rule assumes you cannot go back; you said you can, so it does not apply as stated, and being able to go back justifies looking longer.");
  assert.doesNotMatch(na.text, /\b(25|58|61)%/, "no book percentages for variant rules");
  const goal = check({rule:"look_then_leap", quotes:q, n_seen:4, n_total:12, ...YES, goal_best:false}, t);
  assert.match(goal.text, /good enough would do, which favours committing earlier/);
  const cond = check({rule:"look_then_leap", quotes:q, n_seen:4, n_total:12, one_at_a_time:true, no_recall:null, rank_only:true, goal_best:true}, t);
  assert.equal(cond.status, "conditional");
  assert.equal(cond.text, "If you cannot go back to options you pass, the 37% rule applies: with about 12 options it would look at 4 first; you have seen 4, so take the next option better than all so far.");
  const many = check({rule:"look_then_leap", quotes:q, n_seen:4, n_total:12}, t);
  assert.match(many.text, /^If its assumptions hold \(one at a time, no going back, best only\), the 37% rule applies/);
  // A failed assumption needs no number, but still needs a verified quote.
  assert.equal(check({rule:"look_then_leap", quotes:["made up words here"], no_recall:false}, t), null);
});

test("time-limited search: 37% of the period, in the person's unit", () => {
  const t = say("I have 8 weeks to find a place and I'm 2 weeks in.");
  const r = check({rule:"look_then_leap", quotes:["I have 8 weeks to find a place", "I'm 2 weeks in"], period:8, elapsed:2, unit:"weeks", ...YES}, t);
  assert.equal(r.text, "You are 2 weeks into about 8 weeks of searching. Under the 37% rule you are still in the look phase, which lasts about 2.9 weeks.");
  assert.equal(r.calc, "8 × 0.37 (1/e) = 2.9 weeks.");
  assert.equal(check({rule:"look_then_leap", quotes:["I have 8 weeks to find a place"], period:8, unit:"months", ...YES}, t), null, "unit not in their words");
});

test("the other rules compute from the person's numbers only", () => {
  const P = (rule, quotes, f, text, shape) => T.algorithmicCheck({rule, quotes, ...f}, [text], shape);
  // Laplace: (3+1)/(4+2) = 66.7% -> 65% (nearest 5%).
  let r = P("laplace", ["it worked 3 of the 4 times"], {successes:3, tries:4, similar_trials:true, no_better_prior:true}, "The builder said it worked 3 of the 4 times I asked.", "prediction");
  assert.equal(r.text, "You have seen it work 3 of 4 times. With nothing else to go on, Laplace's rule puts the next one at about 65%.");
  assert.equal(r.calc, "(3 + 1) / (4 + 2) = 66.7%, shown to the nearest 5%: 65%.");
  r = P("laplace", ["it worked 3 of the 4 times"], {successes:3, tries:4, similar_trials:true, no_better_prior:false}, "it worked 3 of the 4 times, and it usually works", "prediction");
  assert.equal(r.status, "not_applicable"); assert.match(r.text, /your own 4 tries/);
  // Copernican: 10 years -> another 10, even odds 3.3 to 30.
  r = P("copernican", ["running for 10 years"], {age:10, unit:"years", moment_not_special:true, no_better_prior:true}, "The club has been running for 10 years.", "prediction");
  assert.equal(r.text, "It has lasted 10 years. With no other knowledge, the Copernican principle expects about another 10, with even odds of between 3.3 and 30 years more.");
  // Quit rule: 60% -> 0.6/0.4 = 1.5 rounds; a failed assumption means silence.
  r = P("quit_rounds", ["about a 60% chance each time"], {p_success:0.6, one_failure_ends_it:true, independent_rounds:true}, "There's about a 60% chance each time.", "retry");
  assert.equal(r.text, "With a 60% chance each round and one failure ending it, the quitting rule suggests about 1.5 rounds.");
  assert.equal(P("quit_rounds", ["about a 60% chance each time"], {p_success:60, one_failure_ends_it:false}, "There's about a 60% chance each time.", "retry"), null);
  // Scheduling: earliest due date, shortest first, weighted, and Moore's algorithm.
  const tx = "The report is due in 5 days and takes 3 days, the slides are due in 2 days and take 1 day, the budget is due in 4 days and takes 2 days.";
  const tasks = [{name:"report", due:5, duration:3}, {name:"slides", due:2, duration:1}, {name:"budget", due:4, duration:2}];
  const q = ["report is due in 5 days and takes 3 days", "slides are due in 2 days and take 1 day", "budget is due in 4 days and takes 2 days"];
  r = P("schedule", q, {tasks, metric:"max_lateness", independent_tasks:true}, tx, "ordering");
  assert.equal(r.text, "By your own numbers, doing them in the order slides, then budget, then report keeps the latest one as little late as possible.");
  r = P("schedule", q, {tasks, metric:"total_time", independent_tasks:true}, tx, "ordering");
  assert.match(r.text, /order slides, then budget, then report finishes them soonest/);
  r = P("schedule", ["report is due in 3 days and takes 3 days", q[1], q[2]], {tasks:[{name:"report", due:3, duration:3}, {name:"slides", due:2, duration:1}, {name:"budget", due:4, duration:2}], metric:"number_late", independent_tasks:true},
    "The report is due in 3 days and takes 3 days, the slides are due in 2 days and take 1 day, the budget is due in 4 days and takes 2 days.", "ordering");
  assert.equal(r.text, "By your own numbers, doing them in the order slides, then budget, then report leaves the fewest late (report still late).");
  assert.equal(P("schedule", q, {tasks:[...tasks, {name:"taxes", due:1, duration:1}], metric:"max_lateness"}, tx, "ordering"), null, "a task the person never named");
  // Overfitting: flagged only when factors >= cases.
  r = P("overfit", ["I looked at 3 cases", "and found 5 factors"], {n_cases:3, n_factors:5}, "I looked at 3 cases and found 5 factors.", "prediction");
  assert.match(r.text, /^You named 5 factors from 3 cases\./);
  assert.equal(P("overfit", ["I looked at 30 cases", "and found 5 factors"], {n_cases:30, n_factors:5}, "I looked at 30 cases and found 5 factors.", "prediction"), null);
  // Backoff, cascade, explore/exploit horizon, threshold, prior shape.
  r = P("backoff", ["emailed them 4 times, once a week"], {attempts:4, pattern:"same_gap", failures_from_unreliability:true}, "I emailed them 4 times, once a week.", "retry");
  assert.match(r.text, /^You have tried 4 times at the same gap each time\./);
  r = P("cascade", ["everyone in my team already bought one"], {evidence_is_others_choices:true}, "Everyone in my team already bought one.", "strategic");
  assert.match(r.text, /others chose it \(“everyone in my team already bought one”\)/);
  r = P("explore_horizon", ["stay in this city for five years"], {horizon:"five years", options_stable:true}, "I'll stay in this city for five years.", "explore_exploit");
  assert.match(r.text, /^You expect to live with this for five years\./);
  assert.equal(P("explore_horizon", ["stay in this city for five years"], {horizon:"ten years"}, "I'll stay in this city for five years.", "explore_exploit"), null);
  r = P("search_threshold", ["nothing above $2,000 a month"], {threshold:2000, stable_offers:true}, "I'd take nothing above $2,000 a month.", "stopping");
  assert.match(r.text, /^You set your bar at \$2,000\./);
  r = P("prior_rule", ["a few enormous ones", "it has made 40 sales"], {shape:"heavy_tailed", observed:40}, "There are a few enormous ones; it has made 40 sales so far.", "prediction");
  assert.match(r.text, /Multiplicative Rule: expect a multiple of the 40 so far/);
});

test("every sentence the check can produce stays within 40 words", () => {
  const t = say("I've looked at 3 apartments so far and expect to see about 12, and I have 8 weeks and I'm 2 weeks in, I could go back.");
  const q = ["looked at 3 apartments so far", "expect to see about 12", "I have 8 weeks", "I'm 2 weeks in"];
  const variants = [
    {n_seen:3, n_total:12, ...YES}, {n_seen:4 - 1, n_total:12}, {n_total:12, ...YES}, {n_total:12},
    {period:8, elapsed:2, unit:"weeks", ...YES}, {period:8, elapsed:2, unit:"weeks"},
    ...["one_at_a_time","no_recall","rank_only","goal_best"].map(k => ({n_seen:3, n_total:12, ...YES, [k]:false}))
  ];
  variants.forEach(v => { const r = check({rule:"look_then_leap", quotes:q, ...v}, t); assert.ok(r, JSON.stringify(v)); assert.ok(words(r.text) <= 40, `${words(r.text)}: ${r.text}`); });
});
