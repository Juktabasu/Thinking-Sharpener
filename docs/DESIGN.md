# Design notes

How Thinking Sharpener gets a language model to act as a Socratic coach rather than an answer engine, how it decides when to stop questioning, and the trade-offs behind each choice. The research behind the frameworks is in [research/THINKING_FRAMEWORKS.md](research/THINKING_FRAMEWORKS.md).

## 1. The core constraint: the coach asks while it questions, and judges only at the end

LLMs are tuned to help, and for them "helping" usually means answering. A Socratic coach that slips in its own opinion is just a chatbot. The turn prompt therefore leads with hard rules:

- Never give an opinion, verdict, fact, example, or argument. Never rewrite the person's argument. Only ask.
- Exactly **one** question, **under 35 words**, with no compound questions.
- If the person asks the coach to decide for them, decline in a few words and hand the thinking back as a question.

The word cap and the one-question rule exist because models tend to stack several questions in one turn. That reads like an interrogation and lets the person pick the easiest question and skip the hard one.

**A deliberate change in v2: the verdict.** v1 never judged. In practice that made it a stubborn debater: it kept pushing back with no end point, so a person who had already done the work got more questions instead of a conclusion. v2 keeps the rule above for every *question* turn, and adds one exception. When the pushback optimizer (§12) finds that another question has low marginal value, or when the person asks, the coach stops and gives a **verdict on the soundness of the reasoning as argued in this conversation** (§13). The verdict:

- judges the person's reasoning and position, not the topic. The coach still has no view of its own on the subject;
- uses only what the person said and adds no new facts, examples or arguments;
- cites which of the seven tests passed or failed, and names the conditions under which the claim holds and what would change the verdict.

The person can always say "Push further anyway". The coach then returns to asking.

## 2. Structure: a five-stage arc

Free-form questioning drifts. Each turn carries a `stage` that moves through the classic Socratic sequence and advances only "when the person has earned it":

| Stage | Purpose |
|---|---|
| `definition` | *ti esti*, "what is it?" Pin down the terms. |
| `examination` | Test the claim against cases, reasons, and evidence. |
| `elenchus` | Surface tensions. When two of the person's statements conflict, quote both and ask which one they keep. |
| `aporia` | Name honestly what is still unresolved. |
| `reformulation` | State a sharper claim that survives the tests. |

The UI shows the stage as a progress bar, so the person can see where the examination stands.

## 3. Each question comes from a named move

Every turn returns a `move`: an id from the 60-move library (§10, §15), for example `premortem`. The client checks the id against the library. It then shows the move's name and source, for example *"Pre-mortem · after Gary Klein"*, with the full citation on hover. An unknown id falls back to the raw text the model wrote, or to "Question". This does three things:

1. It forces the model to pick a deliberate technique instead of a generic follow-up.
2. It teaches the person the toolkit, so they can run these moves on themselves later.
3. It makes the coach's reasoning visible and open to challenge.

## 4. Scoring every turn, not only at the end

Seven dimensions are scored 0–5 on every turn (35 in total), against the *current* state of the person's thinking. The prompt asks for three things:

- **0 means "not yet examined,"** which is different from **1, "absent or contradicted."** Without that split, a fresh claim looks like a failure.
- **Be strict:** an unexamined first claim usually scores 0–2.
- **Lower a score only for a new problem**, never again for a challenge that is already settled.

The client also enforces three rules itself, in `clampScores()`, so it does not depend on the model following the prompt:

| Rule | Enforcement |
|---|---|
| Range | Every score is rounded and clamped to 0–5. |
| No double jeopardy | If every challenge on a dimension is settled and this turn raises no new challenge on it, that dimension's score cannot drop. |
| Ethical claims | For a `normative` claim, Consequences is capped at 3 until the person has *answered* questions from two different framework families (outcomes; duty and rights; fairness (contract); character and care). The summary scores are capped the same way. |

Bands: 0 Not yet examined · 1–11 Opinion · 12–19 Argument · 20–27 Examined claim · 28–35 Defensible position.

## 5. Strict JSON, parsed defensively

Every reply is one flat JSON object. The contract is kept short because the production backend is a small free model (Gemini flash-lite):

| Prompt | Reply fields |
|---|---|
| Turn | `claim_type, decision_shape, stage, move, reflect, question, challenge{id,dim,text}, updates[{id,status}], new_info, paths, assumption, claim_now, scores{7}, ready_for_verdict` |
| Verdict | `soundness, headline, reasons[{dim,ok,why}], caveats, strongest, would_change`, plus `algo` when a decision shape applies (§15) |
| Summary | `landed, changed, strongest, scores{7:{score,why}}, assumptions, pressure, questions` |

The first line of every prompt is exactly `[thinking-sharpener/v2]`. The free proxy rejects any prompt without it. The client:

- parses the reply directly, and if that fails, takes the outermost `{…}` span;
- clamps scores and checks `stage`, `move`, `claim_type` (accepting aliases such as "ethical"), dimension keys and statuses against known lists;
- deduplicates assumptions case-insensitively;
- checks `stop_reason` (Anthropic) or the proxy's error code before reading content, so a refusal, a truncated reply or a quota error shows a clear note instead of breaking the page.

## 6. Keeping the person's ideas theirs

`claim_now`, the verdict's "strongest version" and the end-of-session summary must be built **only from words and ideas the person stated.** That rule keeps the tool honest: the improved claim at the end is the person's own work, not the model's.

## 7. Safety valve

If the person shares personal distress, the coach stops examining, acknowledges it kindly, and asks whether they have someone they trust to talk to. A thinking tool should not cross-examine someone who is struggling. For personal claims, the move list leaves out the adversarial moves (steelman, crux) and keeps the gentle ones (ladder of inference, know vs. assume).

## 8. Deployment trade-offs

| Option | Chosen? | Why |
|---|---|---|
| Single static HTML file | ✅ | No build, no backend, free on GitHub Pages, and easy to read end to end. |
| Visitor's own API key in the browser | ✅ (default) | No server to run and no shared bill. The cost: the key sits in `localStorage`, so this suits personal use. |
| Free server proxy (`CONFIG.proxyUrl`, see `worker/` and [DEPLOY.md](DEPLOY.md)) | Supported | Gemini's free tier behind a Cloudflare Worker, so visitors need no key. `POST {prompt, fast, maxTokens, kind}` returns `{text, model}`. Errors come back as `{error:{code}}` and map to specific notes: `rate_limited` (with the Retry-After wait), `daily_cap`, `bad_origin`, `challenge_required`, 413, and `upstream_error` (retryable). |
| Same file runs inside a Claude artifact | ✅ | When `window.claude` exists, it uses the artifact's built-in model access. That is how the prototype started. |

Model calls per session: one per answer, plus one per verdict, plus one at wrap-up. If the last verdict is out of date at wrap-up, a fresh verdict runs in parallel with the summary. A turn that re-raises a settled challenge costs one extra call (§11).

## 9. Voice

A Socratic examination is a long back-and-forth, and typing every answer is the bottleneck: people explain their rationale far more fully when they can say it. So both text boxes have a mic.

- **Why the Web Speech API.** It is built into Chrome, Edge and Safari, costs nothing for the owner or the visitor, and needs no key or server. Paid speech APIs would break the "one static file, no backend" design.
- **How it streams.** `continuous` and `interimResults` are on. Interim words show live in a muted line under the box; each finished phrase is inserted at the cursor (or where the person last typed or clicked), with spacing and a capital at sentence starts. Nothing the person typed is overwritten.
- **Long answers.** Browsers end recognition after a silence or about a minute. Unless the person pressed stop, the page restarts it straight away. It stops for good on permission or device errors (`not-allowed`, `service-not-allowed`, `audio-capture`, `network`), after four instant failures in a row, after 2 minutes of silence, and at a soft cap of 10 minutes. All of these are in `CONFIG`.
- **Sending.** Send or Enter while the mic is on stops it, keeps the words still in progress, then sends. Leaving the page or the view also stops it.
- **Read aloud.** An optional toggle (off by default, remembered in `localStorage`) speaks each new question, and each verdict's headline, with `speechSynthesis`. It never speaks while the mic is open, so the coach is not transcribed as the person.

**Limits.** Firefox has no Web Speech recognition, so the mic is shown disabled with a note. Chrome sends audio to Google, Edge to Microsoft and Safari to Apple; the start screen says so. Recognition has no punctuation in most languages, and the language follows the browser (`CONFIG.dictationLang` overrides it). Inside an embedded frame the microphone may need permission from the host page.

**Fallback plan.** Dictation goes through a small provider interface (`start`, `stop`, `abort`, with `onInterim` / `onFinal` / `onError` / `onEnd` callbacks). A second provider would record **one complete clip per mic press** with `MediaRecorder`: stop and restart the recorder for each clip, at most 5 minutes each, with no 15-second timeslice chunks. It would post each clip to the proxy's Whisper endpoint at `CONFIG.transcribeUrl` (empty for now, marked TODO in the code). None of the rest of the page would change.

## 10. Dimensions, move library and claim types

These replace the six single-philosopher lenses of v1, following the research recommendation. All three live as constants in `index.html` (`DIMENSIONS`, `MOVES`, `CLAIM_TYPES`).

**Seven dimensions**, each drawing on several traditions (the UI shows a short list; the full list is in the tooltip):

| Key | Name | Draws on |
|---|---|---|
| `clarity` | Clarity | Socrates · Confucius · Peirce & James · Toulmin |
| `logic` | Reasoning | Aristotle · Toulmin · Nyāya · Minto · Hume |
| `evidence` | Evidence & calibration | Hume · Kahneman & Tversky · Tetlock · Bradford Hill · Sagan |
| `testability` | Testability | Popper · Peirce · Platt · CFAR crux · Rawls |
| `otherside` | The other side | Mill · Rapoport & Dennett · Caplan · Hegel · Nāgārjuna |
| `assumptions` | Assumptions | Confucius · Argyris · Chesterton · Kahneman · Stanovich |
| `consequences` | Consequences | Bentham & Mill · Kant · Rawls & Scanlon · Aristotle · Klein · Bezos |

**60 moves** (42, plus 18 from *Algorithms to Live By*, §15). Each has an id, a name, a short "after" credit, a full source, a question template, the dimensions it feeds and the claim types it suits. Templates never supply content. The person produces the cases, rival explanations and objections; `{placeholders}` are filled only with their words.

**Seven claim types:** factual (`empirical`), causal, prediction (`predictive`), ethical (`normative`), decision, conceptual, personal. The client makes a first guess from signal words, so turn 1 already gets fitting moves. The model then classifies the claim on turn 1, and the ledger shows "Claim type: Ethical". The person can change it with the "Change" control, and their choice locks it.

**Compact prompts.** Each turn prompt lists only 10–16 moves: the claim type's priority moves, then the decision shape's frames (§15), then the mode's typical moves, then six general moves (`define_terms`, `elenchus`, `know_vs_assume`, `steelman`, `rebuttal_conditions`, `crux`). Moves that do not suit the claim type are filtered out, and the list stops at 16 (`maxMovesInPrompt`). When it would run over, the shape's first four frames (`framesInPrompt`) and the three core Socratic moves (`define_terms`, `elenchus`, `know_vs_assume`) keep their place and the rest fill in order. A first-turn prompt is about 8,300 characters for an ethical claim and about 9,000 for a decision claim with a shape.

## 11. Challenge ledger

The "stubborn debater" problem came from the coach having no memory of what was already settled. Now each turn returns the challenge its question raises (`{id, dim, text}`) and status changes for open challenges (`answered | narrowed | conceded | parked | open`). The statuses follow the research doc's adequacy rules (§7.3 there): a plausible reason, a narrowed claim, a concession, a named crux or a stated value weighting closes a challenge, while insistence only parks it.

The client keeps `state.challenges = [{id, dim, text, status, pushes, openedTurn, lastPush, closedTurn}]` and enforces these rules itself (`closeChallenges()` and `raiseChallenge()`):

| Rule | How |
|---|---|
| Two pushes at most | A challenge gets its question plus one follow-up. If the follow-up is answered and the model still leaves it open, it **auto-parks**. |
| Closed stays closed | Re-raising a settled challenge is refused unless the model sets `new_info:true`, and then only once. A "new" challenge on the same dimension whose wording overlaps a settled one by ≥ 60% counts as the same challenge. |
| Refused question is never shown | The turn is sent back once with a note ("you re-raised the settled challenge X; ask about a different gap"). |
| No double jeopardy | See §4. |

The prompt lists open challenges with their push count, and settled ones under "do NOT relitigate". It also carries anti-stubbornness instructions from the research:

- the principle of charity;
- a plausible answer is enough;
- narrowing the claim is a success, so help the person narrow it rather than refute it;
- concede ground the person has earned;
- acknowledge a settled point in `reflect` ("That answers the base-rate question."), with no other praise;
- insistence is parked neutrally, neither argued with nor accepted.

The ledger shows open challenges, plus a collapsed list of settled ones with their status.

## 12. The pushback optimizer

`pushbackValue(state, ctx)` is a pure, deterministic function. It sits near the top of the script, between `/* OPTIMIZER:BEGIN */` and `/* OPTIMIZER:END */`, and is unit-tested in `tests/optimizer.test.mjs`. It runs after every answer and returns `{value, cost, net, decision, reasons, components, lowStreak, level}`.

**Formula**

```
EG          = Σ over 7 dimensions:  w(dim) × headroom(dim) × p(dim)
  w         = 1.0 if a priority dimension for the claim type, else 0.5;  × mode multiplier
  headroom  = max(0, target − score) / 5                               (target = 4)
  p         = 0.6 × 0.55^stalls          stalls = pushes on that dimension that changed nothing
              capped at 0.1 if every challenge on the dimension is settled
              × 1.3 while it has an open challenge
              × 1.4 if it is a priority dimension still at 0 (never examined)
              capped at 0.95
momentum    = clamp(0.4 + 0.3 × moved, 0.4, 1.25)     moved = Σ |score change| over the last 2 answers
                                                       (1.0 until there are 2 answers to compare)
cost        = 0.15 base
            + 0.3 × (1 − recent/usual answer length)    when answers shrink against the person's own median
            + 0.12 per "I'm stuck" in the last 3 turns
            + 0.08 per answer under 25 characters in the last 2 turns
            + 0.06 per answer beyond 10 (wrapUpNudgeAfter)
net         = EG × momentum − cost − (0.1 if the model set ready_for_verdict)
```

**Decision**, checked in this order:

1. The person asked ("Give me a verdict", or "verdict" in their answer): **verdict**.
2. Within 2 answers of "Push further anyway": continue.
3. Fewer than 3 answers: continue.
4. 14 answers: **verdict** (hard cap).
5. Every priority dimension at 4 or more and no challenge open: **verdict**.
6. Net below 0.2 for 2 evaluations in a row: **verdict**.
7. Otherwise: continue.

The model's `ready_for_verdict` flag is one weighted input (−0.1), never the decider. Mode multipliers: Clarify (Clarity 1.5, Reasoning 1.2); Strengthen (Reasoning 1.3, Evidence 1.3, Assumptions 1.2); Test (Testability 1.5, The other side 1.5); Explore (Consequences 1.4, Assumptions 1.3); Decide (Consequences 1.5, Testability 1.2). Every constant is in `CONFIG.optimizer`.

**Why these choices.**

- *Headroom × chance* is a simple value-of-information estimate (Howard): a push is worth something only where a score can still rise and is likely to.
- *Stall decay* is the research doc's diminishing-returns rule (two pushes that changed nothing means switch).
- *Momentum* captures "if the last pushes realized nothing, the next one probably won't either".
- *Cost* stands for the person's time and patience. The fatigue signals come from the Socratic-tutor finding that frustration loops end in quitting.
- *Two consecutive lows* stop a single flat answer from ending the session.
- *The 3-answer floor* stops the coach from judging before it has examined anything.

**Readout.** The ledger shows "Value of pushing further" as High (net ≥ 0.6), Medium (≥ 0.2) or Low, with the net value and the top two reasons. "How this is worked out" expands to show the formula terms, a per-dimension table (score, chance, gain) and the remaining signals. Reasons are plain, data-based sentences, for example: "Last 2 answers moved the scores by 0 points (total 17 → 17 of 35).", "Evidence & calibration pressed twice with no change: parked.", "All 3 priority tests for a Decision claim are at 4+ and no challenge is open."

§15 reads this optimizer through *Algorithms to Live By*: it is a cost-of-search stopping rule, not a 37%-rule problem.

## 13. Verdict

When the decision is "verdict", the question the model just wrote is held back. Only its `reflect` shows, and its challenge is not raised. The client then calls `verdictPrompt()`, which receives:

- the claim type, mode, and original and current claims;
- the seven scores;
- the challenge ledger with statuses;
- the assumptions surfaced and the transcript.

It returns:

| Field | Meaning |
|---|---|
| `soundness` | `sound` · `sound_with_caveats` · `not_yet_sound` · `unsound` |
| `headline` | One line |
| `reasons` | 2–4 items, each a test key, passed or failed, and why, grounded only in the person's words |
| `caveats` | Conditions under which the claim holds |
| `strongest` | The strongest version of the claim, in the person's own words |
| `would_change` | What would change the verdict |

The verdict appears as a card in the conversation: a soundness badge, the headline, pass/fail reasons, "Holds if", the strongest version, and what would change it. The card also says "Why a verdict now", using the optimizer's top reasons. It has two actions:

- **Push further anyway.** This resets the low-value streak and gives 2 answers of grace. The coach then asks about the top remaining gap (the dimension with the highest expected gain, with its open challenge if there is one).
- **Wrap up and score.** This runs the usual summary.

The summary view and the Markdown export both include the latest verdict, the claim type, all seven dimensions with their traditions, and every challenge with its status.

## 14. Simulation: when does it stop?

Three synthetic sessions run through the real `reduceTurn()` and `pushbackValue()`. The table below is the output of `node tests/optimizer.test.mjs --table`. "Answer" counts the person's turns, including an "I'm stuck" press.

**A · Causal claim, Test mode: gains flatten.** Scores climb for four answers. Then the evidence challenge is pushed twice with no change, and answers get shorter.

| Answer | Score /35 | EG | Momentum | Cost | Net | Low streak | Decision | Top reason |
|---:|---:|---:|---:|---:|---:|---:|---|---|
| 1 | 5 | 2.58 | 1 | 0.15 | 2.43 | 0 | continue | Too early for a verdict: 1 of at least 3 answers. |
| 2 | 7 | 1.79 | 1.25 | 0.15 | 2.09 | 0 | continue | Too early for a verdict: 2 of at least 3 answers. |
| 3 | 11 | 1.07 | 1.25 | 0.15 | 1.19 | 0 | continue | Biggest opening: The other side at 1/5 (worth 0.27). |
| 4 | 13 | 0.85 | 1.25 | 0.15 | 0.91 | 0 | continue | Biggest opening: Consequences at 0/5 (worth 0.24). |
| 5 | 14 | 0.7 | 1.25 | 0.25 | 0.62 | 0 | continue | Biggest opening: Consequences at 0/5 (worth 0.24). |
| 6 | 14 | 0.65 | 0.7 | 0.46 | 0 | 1 | continue | Biggest opening: Consequences at 0/5 (worth 0.24). |
| 7 | 14 | 0.66 | 0.4 | 0.57 | -0.3 | 2 | **verdict** | Another question was worth less than its cost 2 times in a row (net -0.3 < 0.2). |

**B · Decision claim, Decide mode: priorities met.** The person answers well and closes each challenge.

| Answer | Score /35 | EG | Momentum | Cost | Net | Low streak | Decision | Top reason |
|---:|---:|---:|---:|---:|---:|---:|---|---|
| 1 | 8 | 1.92 | 1 | 0.15 | 1.77 | 0 | continue | Too early for a verdict: 1 of at least 3 answers. |
| 2 | 14 | 1.04 | 1.25 | 0.15 | 1.15 | 0 | continue | Too early for a verdict: 2 of at least 3 answers. |
| 3 | 18 | 0.71 | 1.25 | 0.15 | 0.73 | 0 | continue | Biggest opening: Testability at 1/5 (worth 0.22). |
| 4 | 21 | 0.45 | 1.25 | 0.15 | 0.42 | 0 | continue | Biggest opening: Testability at 2/5 (worth 0.14). |
| 5 | 22 | 0.33 | 1.25 | 0.15 | 0.27 | 0 | **verdict** | All 3 priority tests for a Decision claim are at 4+ and no challenge is open. |

**C · Ethical claim, Test mode: tired person.** After two long answers, the person presses "I'm stuck" and then gives short replies.

| Answer | Score /35 | EG | Momentum | Cost | Net | Low streak | Decision | Top reason |
|---:|---:|---:|---:|---:|---:|---:|---|---|
| 1 | 8 | 1.94 | 1 | 0.15 | 1.79 | 0 | continue | Too early for a verdict: 1 of at least 3 answers. |
| 2 | 13 | 1.27 | 1.25 | 0.15 | 1.44 | 0 | continue | Too early for a verdict: 2 of at least 3 answers. |
| 3 | 13 | 1.17 | 1.25 | 0.27 | 1.19 | 0 | continue | Biggest opening: Testability at 1/5 (worth 0.27). |
| 4 | 14 | 0.94 | 0.7 | 0.4 | 0.26 | 0 | continue | Biggest opening: Testability at 1/5 (worth 0.27). |
| 5 | 14 | 0.94 | 0.7 | 0.62 | 0.03 | 1 | continue | Biggest opening: Testability at 1/5 (worth 0.27). |
| 6 | 14 | 0.86 | 0.4 | 0.6 | -0.26 | 2 | **verdict** | Another question was worth less than its cost 2 times in a row (net -0.26 < 0.2). |

**Reading the table.**

- In B, the session ends as soon as the work is done (5 answers).
- In A and C, it ends two answers after the gains flatten (7 and 6 answers), well before the 14-answer cap. The cap is still there as a backstop.
- In C, fatigue (a stuck press, then replies of a few words after long answers) roughly quadruples the cost, so the session stops one answer sooner than in A.

## 15. Decision shapes and the algorithmic check (*Algorithms to Live By*)

Brian Christian & Tom Griffiths' *Algorithms to Live By* (2016) gives each chapter one class of computer-science problem and the human decision rule it yields, valid only under stated assumptions. The research note [research/ALGORITHMS_TO_LIVE_BY.md](research/ALGORITHMS_TO_LIVE_BY.md) holds the chapter-by-chapter rules, their conditions and the sources. Three things from it are in the app; none changes the seven tests or the 35-point scale.

**Decision shapes.** `DECISION_SHAPES` has eight shapes, each with a chapter, cue words, frames (moves) and the rules its check can use:

| Key | Shown as | Frames (first four go in every prompt) | Check rules |
|---|---|---|---|
| `stopping` | Optimal stopping · ch. 1 | look_then_leap, can_go_back, search_threshold, reversibility, value_of_information, process_vs_outcome | look_then_leap, search_threshold |
| `explore_exploit` | Explore / exploit · ch. 2 | time_horizon, untested_option, regret_min, value_of_information, opportunity_cost, local_peak | explore_horizon |
| `ordering` | Scheduling · ch. 5 | schedule_metric, switching_cost, relax_constraint, proxy_metric, opportunity_cost | schedule |
| `prediction` | Prediction (Bayes) · ch. 6 | prior_shape, track_record, recency_check, base_rate, calibrate, holdout, cascade_check | laplace, copernican, prior_rule, overfit, cascade |
| `strategic` | Game theory · ch. 11 | second_order, change_the_game, cascade_check, steelman, universalize | cascade |
| `constrained` | Relaxation · ch. 8 | relax_constraint, local_peak, proxy_metric, process_vs_outcome, pyramid | overfit |
| `retry` | Retry or back off · ch. 10 | backoff, track_record, process_vs_outcome, reversibility, premortem | backoff, laplace, quit_rounds |
| `overload` | Overload · ch. 4–5 | switching_cost, schedule_metric, recency_check, relax_constraint | schedule |

- A shape applies only to `decision`, `predictive` and `personal` claims (`SHAPE_TYPES`).
- The client makes a first guess with `guessShape()` from cue words, most specific shape first; a prediction with no cue defaults to `prediction`. The turn prompt asks the model for one flat field, `decision_shape` (a key or null). `normShape()` validates it against the keys and a few aliases: a valid key replaces the guess, an explicit null clears it, and a missing or unknown value keeps it.
- The ledger shows "Decision shape: Explore / exploit · ch. 2" under the claim type, with its own Change control. The person's choice locks it (`shapeLocked`), and the prompt then tells the model to keep it.
- When a shape applies, the prompt names its frames and tells the coach to ask for the person's own numbers and never supply one.
- The 18 new moves keep the `MOVES` tuple schema. Their "after" credit carries the chapter ("Look, then leap · after Christian & Griffiths, ch. 1"). Six existing moves (`regret_min`, `value_of_information`, `base_rate`, `calibrate`, `second_order`, `pyramid`) gained a source note instead of a duplicate. `prior_shape` and `track_record` joined the prediction claim type's moves; `time_horizon` and `process_vs_outcome` joined Decide mode's.
- Session state gained `decisionShape` and `shapeLocked`. Older v3 saves simply have no shape, so the storage key stays `v3`.

**The algorithmic check.** When a shape applies, `verdictPrompt()` lists that shape's rules and asks for one more field, `algo`: a rule id, the person's numbers, their answer on each of the rule's assumptions (true, false or null), and `quotes`, the exact words those came from. The model is told to copy numbers exactly, never estimate, convert, round or compute. `algorithmicCheck()` then works in four steps. It is pure, sits between the OPTIMIZER markers and is unit-tested in `tests/frameworks.test.mjs`.

1. **Quotes.** It keeps a quote only if it appears in what the person typed: the claim and their answers, case and spacing aside, with at least two words. Canned "I'm stuck" text and chosen paths are excluded, because their words come from the coach. With no verified quote, it shows nothing.
2. **Numbers.** A number counts only if it occurs in a verified quote, as digits or words ("twelve", "twenty-five", "60%", "$2,000"). Each occurrence can back one input only. Words such as a horizon, a unit or a task name must also appear in a verified quote. If any value the model gave for the rule fails this check, the whole check is dropped: a computation built on a misread is worse than none.
3. **Assumptions.** If a required assumption is false, the check gives that rule's "does not apply" sentence, for example: "The 37% rule assumes you cannot go back; you said you can, so it does not apply as stated, and being able to go back justifies looking longer." If one is unknown, it gives the conditional form ("If you cannot go back to options you pass, the 37% rule applies: …"). Otherwise it gives the "applies" sentence.
4. **Arithmetic.** The page does all of it. Look-then-leap uses the exact optimum k = argmax_r (r/n)·Σ_{i=r+1..n} 1/(i−1) (10 → 3, 12 → 4, 100 → 37) and its success chance, or 1/e of a time-limited search. The other rules: Laplace (w+1)/(n+2), shown to the nearest 5%; Copernican t/3 to 3t; the quitting rule p/(1−p); earliest due date, Moore's algorithm, shortest first and weighted shortest first for schedules; and n_factors ≥ n_cases for overfitting.

The result renders as an "Algorithmic check" block under the verdict's reasons, in the verdict card, the summary and the Markdown export. The block shows the rule and chapter, a status (Applies, If, Does not apply), one sentence of at most 40 words, the verified quotes ("From your words: …"), the arithmetic ("Worked out on this page: …"), and how many extracted items were left out. The values themselves are never shown. The check is advisory: it never changes soundness, scores or bands. It uses only the person's numbers and the rules' own constants. It never states the book's figures for the variants the research note marks unconfirmed (25% with rejection, 61% with recall, 58% with full information); for those it gives the direction only ("commits earlier", "look longer"). For a personal claim it appears only if the person framed it as a search, trial or schedule in their own words, or chose the shape.

Note on look-then-leap: with about 10 options the exact rule looks at 3, so someone who has seen 3 has *completed* the look phase. The check says so ("which completes the 37% rule's look phase") rather than rounding 37% of 10 up to 4.

**The optimizer seen through this book.** The pushback optimizer (§12) is itself a stopping rule: after each answer it decides whether one more question is worth more than a verdict.

- *Optimal stopping.* It is not a secretary problem. Nothing is lost by continuing, because insights accumulate (recall). Each state is scored on a cardinal scale (full information). Each question has a cost. That makes it the cost-of-search, house-selling family, where the right rule is the one-step look-ahead: stop when the expected gain from one more question falls below its cost. `net = EG × momentum − cost < threshold` is exactly that rule. The 37% rule would be a misapplication here. `minAnswers: 3` is a floor for gathering evidence, not a "look phase". `lowStreakToStop: 2` guards against stopping on one noisy low reading.
- *Explore/exploit.* Choosing which dimension to push is a multi-armed bandit. `stallDecay` (p × 0.55^stalls) works like a soft win-stay, lose-shift. `unexaminedBoost` (×1.4 on unexamined priority dimensions) is optimism under uncertainty, in the spirit of UCB and Gittins: an untested arm is worth more than its zero record suggests. The Gittins result suggests one refinement: exploring is worth less as the horizon shrinks, so `unexaminedBoost` could taper from ×1.4 at the start to ×1.0 at `hardCap`. This is optional and should be re-simulated before adoption.
- *Overfitting.* Pushing too long overfits the claim to the coach's rubric: the person learns to satisfy the seven tests rather than to think. Stopping early is the regularizer. Also, the optimizer's constants were tuned on a simulation. Treat that as training data, and validate them on held-out real (consented, anonymized) transcripts before retuning, or the constants will overfit the simulator.

## What I'd do next

- **An eval set:** 20–30 claims with expected score ranges, plus scripted transcripts where the person adequately answers a challenge. Assert that the coach doesn't re-ask it in the next 3 turns and that the score doesn't drop. Add the mirror case, where the person only insists, and assert that no score rises.
- **Tune the optimizer on real sessions:** log `components` (no text) per turn, and check how often people press "Push further anyway". Frequent pushes would mean the verdict comes too early.
- **Session export as a shareable link,** so a person can show their reasoning to a colleague.
