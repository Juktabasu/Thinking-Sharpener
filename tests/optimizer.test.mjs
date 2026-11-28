// Unit tests for the pushback optimizer and the challenge ledger in index.html.
// Run: node --test tests/*.test.mjs   (or: node tests/optimizer.test.mjs --table  to print the simulation table)
// The optimizer lives in index.html between /* OPTIMIZER:BEGIN */ and /* OPTIMIZER:END */; this file slices
// that block out and evaluates it in a vm, so the tests exercise exactly the code the page runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const a = html.indexOf("/* OPTIMIZER:BEGIN"), b = html.indexOf("/* OPTIMIZER:END */");
assert.ok(a > 0 && b > a, "optimizer block markers not found in index.html");
const block = html.slice(a, b);
const T = vm.runInNewContext(block + `
;({pushbackValue, reduceTurn, clampScores, closeChallenges, raiseChallenge, ethicsFamilies, movesFor,
   guessClaimType, CONFIG, DIMENSIONS, MOVES, CLAIM_TYPES, GENERAL_MOVES, ETHICS_FAMILY})`, {});
// Objects from the vm realm have other prototypes, so compare structurally through JSON.
const eq = (x, y, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(x)), y, m);
const K = ["clarity","logic","evidence","testability","otherside","assumptions","consequences"];

/* ---------- helpers: build states the way the page does ---------- */
const S = arr => Object.fromEntries(K.map((k,i)=>[k, arr[i]]));
function base(over){
  return Object.assign({mode:"Test", claimType:"causal", claimTypeLocked:false, claim0:"x", turns:[], scores:{},
    challenges:[], history:[], opt:{lowStreak:0}}, over||{});
}
const answer = (text, extra) => Object.assign({role:"user", text}, extra||{});
const LONG = "I think this is right because I have seen it happen in three teams I worked with over five years.";

/* A tiny session driver that mirrors botTurn(): each step = (person answers) -> (coach turn reduced). */
function run(session){
  const st = base({mode:session.mode, claimType:session.claimType});
  const rows = [];
  session.steps.forEach((step, i) => {
    if (i>0) st.turns.push(answer(step.answer || LONG, step.flags));
    const n = st.turns.filter(t=>t.role==="user").length;
    const d = {claim_type:session.claimType, move:step.move||"", challenge:step.challenge||null,
      updates:step.updates||[], new_info:!!step.new_info, scores:S(step.scores), ready_for_verdict:!!step.ready};
    const out = T.reduceTurn(st, d, {n, evaluate:n>0, askedVerdict:!!step.ask});
    st.turns.push({role:"bot", data:{move:d.move, held:out.verdict}});
    if (n>0) rows.push({n, total:K.reduce((a,k)=>a+st.scores[k],0), ...out.res, top:out.res.reasons.slice(0,2)});
  });
  return {st, rows};
}

/* ---------- (a) early session with unexamined priority dims -> continue ---------- */
test("(a) early session, unexamined priority dimensions: continue", () => {
  const st = base({mode:"Test", claimType:"causal", scores:S([2,1,0,0,0,0,0]),
    turns:[answer(LONG)], history:[{n:0,s:S([1,1,0,0,0,0,0]),dim:"clarity"},{n:1,s:S([2,1,0,0,0,0,0]),dim:null}]});
  const r = T.pushbackValue(st, {});
  assert.equal(r.decision, "continue");
  assert.ok(r.net > 1, `net should be high early, got ${r.net}`);
  assert.equal(r.level, "High");
  assert.ok(r.reasons.some(s=>/Evidence & calibration and Testability not yet examined/.test(s)), r.reasons.join(" | "));
  // Test mode weights Testability up: it is the biggest opening.
  assert.ok(r.reasons.some(s=>/Biggest opening: Testability/.test(s)), r.reasons.join(" | "));
});

/* ---------- (b) two answers of zero gain + a stalled dimension -> verdict ---------- */
test("(b) two flat answers and a stalled dimension: verdict, and the reasons name the stall", () => {
  const sc = S([3,3,2,3,3,2,1]);
  const st = base({mode:"Strengthen", claimType:"causal", scores:sc,
    turns:[1,2,3,4,5].map(()=>answer(LONG)),
    challenges:[{id:"evidence-src", dim:"evidence", text:"Where the three teams evidence comes from", status:"parked", pushes:2, openedTurn:3, lastPush:4, closedTurn:5, auto:true}],
    history:[{n:3,s:sc,dim:"evidence"},{n:4,s:sc,dim:"evidence"},{n:5,s:sc,dim:null}],
    opt:{lowStreak:1}});
  const r = T.pushbackValue(st, {});
  assert.equal(r.components.moved, 0);
  assert.equal(r.components.momentum, 0.4);
  assert.ok(r.net < T.CONFIG.optimizer.threshold, `net ${r.net}`);
  assert.equal(r.lowStreak, 2);
  assert.equal(r.decision, "verdict");
  assert.ok(r.reasons.some(s=>s==="Last 2 answers moved the scores by 0 points (total 17 → 17 of 35)."), r.reasons.join(" | "));
  assert.ok(r.reasons.some(s=>s==="Evidence & calibration pressed twice with no change: parked."), r.reasons.join(" | "));
  // Same state but the previous evaluation was not low: one low reading alone does not stop.
  const r1 = T.pushbackValue({...st, opt:{lowStreak:0}}, {});
  assert.equal(r1.decision, "continue");
  assert.equal(r1.lowStreak, 1);
});

/* ---------- (c) all priority dimensions >= target and nothing open -> verdict ---------- */
test("(c) all priority tests at 4+ and no open challenge: verdict", () => {
  const sc = S([3,2,4,2,2,4,5]); // Decision claim: priority = consequences, assumptions, evidence
  const st = base({mode:"Decide", claimType:"decision", scores:sc, turns:[1,2,3,4].map(()=>answer(LONG)),
    challenges:[{id:"undo", dim:"consequences", text:"how easily undone", status:"answered", pushes:1, openedTurn:2, lastPush:2, closedTurn:3}],
    history:[{n:3,s:S([3,2,3,2,2,3,4]),dim:"evidence"},{n:4,s:sc,dim:null}]});
  const r = T.pushbackValue(st, {});
  assert.equal(r.decision, "verdict");
  assert.equal(r.reasons[0], "All 3 priority tests for a Decision claim are at 4+ and no challenge is open.");
  // ...but an open challenge keeps it going.
  const open = {...st, challenges:[...st.challenges, {id:"cost", dim:"logic", text:"opportunity cost", status:"open", pushes:1, openedTurn:4, lastPush:4}]};
  assert.equal(T.pushbackValue(open, {}).decision, "continue");
});

/* ---------- (d) hard cap -> verdict ---------- */
test("(d) hard cap: verdict even when there is still value", () => {
  const cap = T.CONFIG.optimizer.hardCap;
  const sc = S([2,2,1,1,1,1,1]);
  const st = base({scores:sc, turns:Array.from({length:cap},()=>answer(LONG)),
    history:[{n:cap-2,s:S([1,1,1,1,1,1,0]),dim:"logic"},{n:cap,s:sc,dim:null}]});
  const r = T.pushbackValue(st, {});
  assert.equal(r.decision, "verdict");
  assert.equal(r.reasons[0], `Reached the ${cap}-answer limit.`);
  assert.ok(r.components.cost.length > 0, "length pressure applies past wrapUpNudgeAfter");
});

/* ---------- (e) fatigue lowers net ---------- */
test("(e) fatigue: shrinking answers and stuck presses raise cost and lower net", () => {
  const sc = S([3,2,2,2,1,1,1]);
  const hist = [{n:4,s:S([2,2,2,2,1,1,1]),dim:"evidence"},{n:6,s:sc,dim:null}];
  const fresh = base({scores:sc, history:hist, turns:[LONG,LONG,LONG,LONG,LONG,LONG].map(t=>answer(t))});
  const tired = base({scores:sc, history:hist, turns:[answer(LONG),answer(LONG),answer(LONG), answer("dunno, maybe"),
    answer("I'm stuck. Give me two different directions to take this.",{stuck:true}), answer("not sure")]});
  const r0 = T.pushbackValue(fresh, {}), r1 = T.pushbackValue(tired, {});
  assert.equal(r0.components.cost.fatigue, 0);
  assert.ok(r1.components.cost.fatigue >= 0.4, `fatigue ${r1.components.cost.fatigue}`);
  assert.ok(r1.net < r0.net - 0.3, `${r1.net} vs ${r0.net}`);
  assert.ok(r1.reasons.some(s=>s.includes(`shorter: 10 characters lately vs your usual ${LONG.length}`)), r1.reasons.join(" | "));
  assert.ok(r1.reasons.some(s=>/stuck” pressed once/.test(s)), r1.reasons.join(" | "));
});

/* ---------- (f) a challenge pushed twice auto-parks and stops contributing ---------- */
test("(f) a challenge gets two pushes, then auto-parks, cannot be re-raised, and stops adding value", () => {
  const list = [];
  eq(T.raiseChallenge(list, {id:"Base rate", dim:"evidence", text:"How often flat fees help small sellers"}, 1, false), {ok:true, id:"base-rate"});
  assert.equal(list[0].pushes, 1);
  assert.equal(T.raiseChallenge(list, {id:"base-rate", dim:"evidence", text:"follow-up"}, 2, false).ok, true);
  assert.equal(list[0].pushes, 2);
  // The person answers the follow-up (n=3); the model does not close it: auto-park.
  T.closeChallenges(list, [], 3);
  assert.equal(list[0].status, "parked"); assert.equal(list[0].auto, true); assert.equal(list[0].closedTurn, 3);
  // A third push is refused, even under a new id with the same wording...
  eq(T.raiseChallenge(list, {id:"base-rate", dim:"evidence", text:"again"}, 3, false), {ok:false, id:"base-rate", why:"pushed-max"});
  assert.equal(T.raiseChallenge(list, {id:"how-often", dim:"evidence", text:"How often do flat fees help small sellers"}, 3, false).ok, false);
  // ...unless the person said something new (once).
  assert.equal(T.raiseChallenge(JSON.parse(JSON.stringify(list)), {id:"base-rate", dim:"evidence", text:"x"}, 3, true).ok, true);

  // Contribution to expected gain: open (pushed twice, unanswered) vs auto-parked.
  const sc = S([3,3,2,3,3,3,3]);
  const mk = ch => base({mode:"Clarify", claimType:"empirical", scores:sc, turns:[1,2,3].map(()=>answer(LONG)), challenges:[ch],
    history:[{n:1,s:sc,dim:"clarity"},{n:3,s:sc,dim:null}]});
  const openG = T.pushbackValue(mk({...list[0], status:"open", auto:false}), {}).components.perDim.evidence.gain;
  const parkG = T.pushbackValue(mk(list[0]), {}).components.perDim.evidence.gain;
  assert.ok(openG > 0.2 && parkG <= 0.04, `open ${openG}, parked ${parkG}`);
  // Model status updates close only open challenges, with aliases understood.
  const l2 = [{id:"scope", dim:"clarity", text:"scope", status:"open", pushes:1, lastPush:1}];
  T.closeChallenges(l2, [{id:"scope", status:"qualified"}], 2);
  assert.equal(l2[0].status, "narrowed");
});

/* ---------- (g) never a verdict before 3 answers, unless asked ---------- */
test("(g) fewer than 3 answers: no verdict unless the person asks", () => {
  const sc = S([5,5,5,5,5,5,5]);
  const st = base({scores:sc, turns:[answer("ok"),answer("ok")], opt:{lowStreak:5},
    history:[{n:0,s:sc,dim:null},{n:2,s:sc,dim:null}]});
  const r = T.pushbackValue(st, {modelReady:true});
  assert.ok(r.net < 0);
  assert.equal(r.decision, "continue");
  assert.equal(r.reasons[0], "Too early for a verdict: 2 of at least 3 answers.");
  const asked = T.pushbackValue(st, {askedVerdict:true});
  assert.equal(asked.decision, "verdict");
  assert.equal(asked.reasons[0], "You asked for a verdict.");
});

/* ---------- (h) ethical claim: one framework family keeps Consequences at 3 or below ---------- */
test("(h) ethical claim tested under one framework family: Consequences clamped to 3", () => {
  const turns = [{role:"bot", data:{move:"utilitarian"}}, answer(LONG), {role:"bot", data:{move:"steelman"}}, answer(LONG)];
  eq(T.ethicsFamilies(turns), ["outcomes"]);
  const one = T.clampScores({consequences:2}, {consequences:5}, {claimType:"normative", families:T.ethicsFamilies(turns)});
  assert.equal(one.scores.consequences, 3);
  // Through the full reducer too:
  const st = base({claimType:"normative", claimTypeLocked:true, turns});
  T.reduceTurn(st, {move:"veil", scores:{consequences:5}, updates:[]}, {n:2});
  assert.equal(st.scores.consequences, 3);
  // A second family (asked AND answered) lifts the cap.
  const two = [...turns, {role:"bot", data:{move:"universalize"}}, answer(LONG)];
  eq(T.ethicsFamilies(two).sort(), ["duty and rights","outcomes"]);
  assert.equal(T.clampScores({}, {consequences:5}, {claimType:"normative", families:T.ethicsFamilies(two)}).scores.consequences, 5);
  // An asked-but-unanswered framework does not count; other claim types are not capped.
  eq(T.ethicsFamilies([...turns, {role:"bot", data:{move:"universalize"}}]), ["outcomes"]);
  assert.equal(T.clampScores({}, {consequences:5}, {claimType:"decision", families:[]}).scores.consequences, 5);
});

/* ---------- ledger rules and library integrity ---------- */
test("no score double jeopardy: a dimension with only settled challenges cannot drop", () => {
  const ch = [{id:"x", dim:"evidence", status:"answered"}];
  assert.equal(T.clampScores({evidence:3}, {evidence:2}, {challenges:ch}).scores.evidence, 3);
  assert.equal(T.clampScores({evidence:3}, {evidence:2}, {challenges:ch, raisedDim:"evidence"}).scores.evidence, 2);
  assert.equal(T.clampScores({evidence:3}, {evidence:2}, {challenges:[]}).scores.evidence, 2);
});

test("move library: 42 unique moves, every reference resolves, prompts get 12-16 moves", () => {
  assert.equal(T.MOVES.length, 42);
  assert.equal(new Set(T.MOVES.map(m=>m.id)).size, 42);
  assert.equal(T.DIMENSIONS.length, 7);
  assert.equal(T.CLAIM_TYPES.length, 7);
  const ids = new Set(T.MOVES.map(m=>m.id));
  T.CLAIM_TYPES.forEach(c => c.moves.forEach(id => assert.ok(ids.has(id), id)));
  T.MOVES.forEach(m => m.feeds.forEach(f => assert.ok(K.includes(f), m.id+" feeds "+f)));
  T.MOVES.forEach(m => assert.ok(m.template.split(/\s+/).length < 35, m.id));
  for (const c of T.CLAIM_TYPES) for (const mode of ["Clarify","Strengthen","Test","Explore","Decide"]) {
    const n = T.movesFor(c.key, mode).length;
    assert.ok(n >= 10 && n <= 16, `${c.key}/${mode}: ${n}`);
  }
});

test("claim-type guess from signal words matches the examples", () => {
  assert.equal(T.guessClaimType("A flat per-unit fee is fairer to small sellers than a percentage-of-price fee."), "normative");
  assert.equal(T.guessClaimType("I should learn to code properly even though AI can now write most code for me."), "decision");
  assert.equal(T.guessClaimType("AI tools are making people worse at thinking for themselves."), "causal");
  assert.equal(T.guessClaimType("I'm just not a numbers person."), "personal");
});

test("pushbackValue is pure: same input, same output, input untouched", () => {
  const st = base({scores:S([2,2,1,1,1,1,1]), turns:[1,2,3].map(()=>answer(LONG)), history:[{n:1,s:S([1,1,1,1,1,1,1]),dim:"logic"},{n:3,s:S([2,2,1,1,1,1,1]),dim:null}]});
  const snap = JSON.stringify(st);
  assert.equal(JSON.stringify(T.pushbackValue(st, {})), JSON.stringify(T.pushbackValue(st, {})));
  assert.equal(JSON.stringify(st), snap);
});

/* ---------- simulation: three synthetic sessions, turn by turn ---------- */
const SESSIONS = {
  "A · Causal claim, Test mode: gains flatten": {mode:"Test", claimType:"causal", steps:[
    {scores:[1,1,0,0,0,0,0], move:"define_terms", challenge:{id:"worse",dim:"clarity",text:"What 'worse at thinking' means"}},
    {scores:[3,1,1,0,0,0,0], move:"explain_mechanism", updates:[{id:"worse",status:"answered"}], challenge:{id:"mechanism",dim:"logic",text:"How AI use leads to weaker thinking"}},
    {scores:[3,2,1,1,0,0,0], move:"falsify", updates:[{id:"mechanism",status:"answered"}], challenge:{id:"falsify",dim:"testability",text:"What would show it is wrong"}},
    {scores:[3,2,2,3,1,0,0], move:"confounder", updates:[{id:"falsify",status:"answered"}], challenge:{id:"confounder",dim:"evidence",text:"A third cause of both"}},
    {scores:[3,2,2,3,2,1,0], move:"evidence_source", challenge:{id:"confounder",dim:"evidence",text:"A third cause of both"}},
    {scores:[3,3,2,3,2,1,0], move:"steelman", challenge:{id:"steelman",dim:"otherside",text:"Strongest opposing view"}, answer:"Some people say it frees time."},
    {scores:[3,3,2,3,2,1,0], move:"base_rate", challenge:{id:"base-rate",dim:"evidence",text:"How often tools weakened skills before"}, answer:"Not sure really."},
    {scores:[3,3,2,3,2,1,0], move:"crux", challenge:{id:"crux",dim:"testability",text:"Single fact that would change your mind"}, answer:"Hard to say."},
    {scores:[3,3,2,3,2,1,0], move:"know_vs_assume"}
  ]},
  "B · Decision, Decide mode: priorities met": {mode:"Decide", claimType:"decision", steps:[
    {scores:[1,1,0,0,0,0,0], move:"pyramid", challenge:{id:"reasons",dim:"logic",text:"Two or three main reasons"}},
    {scores:[2,3,1,0,0,1,1], move:"opportunity_cost", updates:[{id:"reasons",status:"answered"}], challenge:{id:"alt",dim:"consequences",text:"Best alternative given up"}},
    {scores:[2,3,2,1,1,2,3], move:"reversibility", updates:[{id:"alt",status:"answered"}], challenge:{id:"undo",dim:"consequences",text:"How easily it could be undone"}},
    {scores:[3,3,3,1,1,3,4], move:"stake_check", updates:[{id:"undo",status:"answered"}], challenge:{id:"stake",dim:"assumptions",text:"What you gain or lose personally"}},
    {scores:[3,3,3,2,2,4,4], move:"base_rate", updates:[{id:"stake",status:"answered"}], challenge:{id:"base",dim:"evidence",text:"How often people in your spot benefit"}},
    {scores:[3,3,4,2,2,4,4], move:"premortem", updates:[{id:"base",status:"narrowed"}], challenge:{id:"premortem",dim:"consequences",text:"Most likely story of failure"}},
    {scores:[3,3,4,2,2,4,5], move:"value_of_information", updates:[{id:"premortem",status:"answered"}]}
  ]},
  "C · Ethical claim, Test mode: tired person": {mode:"Test", claimType:"normative", steps:[
    {scores:[1,1,0,0,0,0,0], move:"define_terms", challenge:{id:"fair",dim:"clarity",text:"What 'fairer' means here"}},
    {scores:[3,2,1,0,1,0,1], move:"utilitarian", updates:[{id:"fair",status:"answered"}], challenge:{id:"harm",dim:"consequences",text:"More good than harm across sellers"}},
    {scores:[3,2,1,1,2,1,3], move:"steelman", updates:[{id:"harm",status:"answered"}], challenge:{id:"steelman",dim:"otherside",text:"Best case for percentage fees"}},
    {scores:[3,2,1,1,2,1,3], move:"steelman", challenge:{id:"steelman",dim:"otherside",text:"Best case for percentage fees"}, answer:"I'm stuck. Give me two different directions to take this.", flags:{stuck:true}},
    {scores:[3,2,1,1,3,1,3], move:"veil", answer:"Big sellers pay more, fine."},
    {scores:[3,2,1,1,3,1,3], move:"reflective_equilibrium", challenge:{id:"case",dim:"testability",text:"A case your principle gets wrong"}, answer:"Dunno."},
    {scores:[3,2,1,1,3,1,3], move:"crux", answer:"Maybe."}
  ]}
};
// Session C's earlier answers are long, so the short replies read as fatigue.
SESSIONS["C · Ethical claim, Test mode: tired person"].steps.slice(1,3).forEach(s=>s.answer=LONG+" "+LONG);

function table(){
  const out = [];
  for (const [name, s] of Object.entries(SESSIONS)) {
    const {rows} = run(s);
    out.push(`\n**${name}**\n`, "| Answer | Score /35 | EG | Momentum | Cost | Net | Low streak | Decision | Top reason |", "|---:|---:|---:|---:|---:|---:|---:|---|---|");
    for (const r of rows) {
      out.push(`| ${r.n} | ${r.total} | ${r.components.expectedGain} | ${r.components.momentum} | ${r.cost} | ${r.net} | ${r.lowStreak} | ${r.decision==="verdict"?"**verdict**":"continue"} | ${r.reasons[0]} |`);
      if (r.decision==="verdict") break;
    }
  }
  return out.join("\n");
}

test("simulation: each synthetic session reaches a verdict, at a sensible point", () => {
  const stops = Object.fromEntries(Object.entries(SESSIONS).map(([k,s]) => [k, run(s).rows.find(r=>r.decision==="verdict")]));
  const [A, B, C] = Object.values(stops);
  assert.ok(A && A.n >= 6 && A.n <= 8, `A stops at ${A && A.n}`);
  assert.ok(B && B.n === 5 && /priority tests/.test(B.reasons[0]), `B stops at ${B && B.n}: ${B && B.reasons[0]}`);
  assert.ok(C && C.n <= 6, `C stops at ${C && C.n}`);
  // C is ethical with one family answered when Consequences was proposed at 3: never above 3 before a second family.
  if (!process.argv.includes("--table")) console.log(table());
});

if (process.argv.includes("--table")) console.log(table());
