# Algorithms to Live By for Thinking Sharpener

*Research note and integration design. Source book: Brian Christian & Tom Griffiths, *Algorithms to Live By: The Computer Science of Human Decisions* (Henry Holt, 19 April 2016, 368 pp.). This note summarizes the book in our own words. It quotes no passage longer than a few words. Companion to [THINKING_FRAMEWORKS.md](THINKING_FRAMEWORKS.md), whose schema (7 dimensions, 7 claim types, `MOVES` tuples) this note follows exactly.*

## 0. Summary

**The book gives the coach something the current 42-move library lacks: an account of what shape a decision has, and of how to tell when a well-known rule fits it.** Its 11 chapters each take one class of computer-science problem (stopping, explore/exploit, sorting, caching, scheduling, Bayesian prediction, overfitting, relaxation, randomness, networking, game theory). Each one yields a human decision rule, and each rule holds only under stated assumptions. The 37% rule is the obvious example. It assumes options come one at a time, you cannot go back, you can only rank them, you roughly know how many there are, and only the single best counts. Even then it succeeds only about 37% of the time.

We recommend four additions, none of which changes the 7 dimensions or the 35-point scale:

1. **A decision-shape classifier** with 8 shapes: stopping, explore/exploit, ordering, prediction, strategic, constrained, retry, overload. It runs alongside the claim type, mainly for `decision` and `predictive` claims, and selects frames (moves). §5.1.
2. **18 new moves** in the exact `MOVES` tuple schema. Each one asks the person for the quantity or condition a rule needs, and never supplies it. Seven existing moves get a source extension instead of a duplicate: `regret_min`, `value_of_information`, `base_rate`, `calibrate`, `second_order`, `reversibility`, `pyramid`. §5.2.
3. **An "algorithmic check"** line in the verdict for decision and prediction claims. The model only *extracts* the person's own numbers and their answers on each assumption. The client then *computes* what the rule implies, for example the exact look-phase length or Laplace's estimate. When an assumption fails, the line says so. §5.3.
4. **A docs note** placing the pushback optimizer in this frame. It is a cost-of-search stopping rule with recall, not a 37%-rule problem. Its choice of which dimension to push is a bandit problem. Stopping early protects against overfitting the claim to the rubric. §5.4.

The main risk is false precision: quoting "37%" at someone whose situation breaks every assumption. The design answers this by gating each rule on its assumptions and by saying plainly when a rule does not apply.

**Chapter titles: confirmed, with subtitles added** (no corrections to the list in the brief). The book opens with an Introduction ("Algorithms to Live By"), and the Conclusion is titled "Computational Kindness".

---

## 1. Method and confidence

- **Verification.** Web search only. Direct page fetches (Wikipedia, Macmillan, obalkyknih.cz) were blocked by the session's network policy. Each detail in §3 is marked:
  - **V**: confirmed by a cited source in §8, such as a table of contents, review, interview, primary paper or lecture notes.
  - **B**: from the book as we know it, not confirmed by a web source in this session.
  
  A build agent should confirm the **B** items (especially the variant percentages 25%, 61% and 58%) against a print copy before any of them appears in UI text.
- **Claim-type keys.** The brief's labels map to the app's `CLAIM_TYPES` keys: factual → `empirical`, prediction → `predictive`, ethical → `normative`. `decision`, `causal`, `conceptual` and `personal` are unchanged.
- **Copyright.** Summaries are paraphrased. Rule names and numbers come from the underlying mathematics, which predates the book and is credited to its originators.

## 2. Chapter table

| # | Title: subtitle | Core problem | Headline rule for people | Confidence |
|---|---|---|---|---|
| — | Introduction: Algorithms to Live By | Why CS problems mirror everyday ones | Many everyday dilemmas are solved or well-studied problems | V |
| 1 | Optimal Stopping: When to Stop Looking | Commit now or keep looking? | Look-then-leap (37%); thresholds when you can score options | V |
| 2 | Explore/Exploit: The Latest vs. the Greatest | Try new vs. use known | Explore more the longer you will benefit; be optimistic about the unknown | V |
| 3 | Sorting: Making Order | Is ordering worth its cost? | Sort only what you will search; a shared measure avoids pairwise fights | V (title) / B |
| 4 | Caching: Forget About It | What to keep close | Keep what you used most recently close; forgetting is tuned to need | V (title) / B |
| 5 | Scheduling: First Things First | Which task first? | Choose the metric first; then EDD, Moore, or (weighted) SPT | V |
| 6 | Bayes's Rule: Predicting the Future | Predict from little data | Know the prior's shape: average, multiplicative or additive rule | V |
| 7 | Overfitting: When to Think Less | When more analysis hurts | Under uncertainty, use fewer factors and stop earlier | V (title) / partly V |
| 8 | Relaxation: Let It Slide | Problems too hard to solve exactly | Solve an easier version: drop, soften or price a constraint | V |
| 9 | Randomness: When to Leave It to Chance | When chance beats reasoning | Sample; add randomness to escape local peaks, cooling over time | V |
| 10 | Networking: How We Connect | Communicating over unreliable links | Exponential backoff; additive increase, multiplicative decrease; drop rather than queue forever | V (title, backoff) / B |
| 11 | Game Theory: The Minds of Others | Decisions that depend on others | Change the game, not just your move; watch for cascades; prefer truth-telling mechanisms | V (title) / B |
| — | Conclusion: Computational Kindness | Living with hard problems | Judge process, not outcome; frame problems to save others computation | V |

Front and back matter after the Conclusion: Notes, Bibliography, Acknowledgments, Index (V).

---

## 3. Per-chapter algorithms

Each table gives the rule a person can use, the **conditions** under which it is valid, common **misapplications**, and the **claim types** it suits (app keys).

### 3.1 Ch. 1, Optimal Stopping

| Algorithm (originator) | Human decision rule | Conditions (assumptions) | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Secretary problem, look-then-leap (Gardner 1960 popularized; Gilbert & Mosteller 1966) | Spend the first ~37% (1/e) of the options, or of the search period, looking without committing. Then take the first option better than every one seen so far. | One choice; options arrive one at a time in random order; **no recall** (a passed option is gone); **no rejection** (your offer is accepted); **rank-only** comparisons (no absolute score); pool size or search period roughly known; **only the very best counts**. Even then it finds the best only ~37% of the time. For small pools the exact look count differs: 3 of 10, 1 of 3 (§5.3). | Using it when you can go back; when you have an absolute standard; when "good enough" would do; treating 37% as a guarantee; using a time-based cutoff when options do not arrive evenly in time; using it with no idea of the pool size. | decision, personal | V |
| Rejection variant | If an offer may be refused, start committing earlier. The book's figure: with a 50% refusal chance, leap after ~25%, success ~25%. | As above, plus independent refusals at a known rate. | Applying it to situations where refusal depends on you. | decision | B |
| Recall variant | If you can go back to earlier options, look longer. The book's figure: if going back works half the time, look through ~61%. | As above, but a belated offer is possible with known acceptance. | Assuming recall is free when it is not. | decision | B |
| Full information, threshold rule (Gilbert & Mosteller 1966) | If you can score options on an absolute scale (percentile), skip the look phase. Accept anything above a bar that falls as fewer options remain. Success ~58%. | You know the distribution well enough to place each option on it. | Claiming "full information" from a gut feeling; never lowering the bar. | decision | B (math: G&M) |
| Cost of search: house selling, parking (Shoup on parking) | Set a threshold from the spread of possible offers and the cost of each extra round. Take the first offer above it. Do not lower the bar from impatience, and do not regret passed offers (the model assumes they are gone). Parking: occupancy sets how far out you start taking spots. | Offers drawn from a roughly known, stable range; a known per-round cost. | Using it when the market is moving; fixing a threshold without any sense of the range. | decision | V (lecture notes) / B |
| When to quit: the "burglar problem" | For a repeated gamble with a known chance of loss each round, the number of rounds is about the chance of success divided by the chance of failure. | Independent rounds; one failure ends everything. | Applying it to rounds that are not independent. | decision | B |
| Human data (Seale & Rapoport 1997) | Lab participants stop earlier than the 37% rule. This can be rational once time itself has a cost. | — | Calling early stopping irrational without checking the cost of time. | decision | B |

**Critique to carry into the app.** Ernest Davis (*Artificial Intelligence*, 2016) praises chapters 8–11 but calls the stopping, caching and overfitting chapters seriously flawed. His main point: real hiring and dating violate the model's assumptions, so ignoring the rule is not irrational (V). Reader reviews add that the rule maximizes the chance of the very best, not the expected quality of the choice (V, low authority). In an interview, Griffiths himself puts the value in understanding what optimal solutions look like, not in following a specific formula (V). **Design consequence: the app states the rule only after checking its assumptions (§5.3).**

### 3.2 Ch. 2, Explore/Exploit

| Algorithm (originator) | Human decision rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Multi-armed bandit; win-stay, lose-shift (Robbins 1952) | Keep using an option while it pays; switch after a failure. Better than chance, not optimal. | Rewards are win/lose; options do not change. | Switching on a single bad outcome from a noisy option. | decision, personal | B |
| Gittins index (Gittins 1979) | Give each option one score combining its record with what you could still learn from it. Pick the highest. An option you know little about is worth more than its average so far. | Future rewards discounted at a steady rate; options independent and unchanged while unused; you can estimate a horizon. | Treating an untried option as merely average; using it when options drift ("restless" bandits). | decision | V (Gittins 1979; index ≈ UCB for patient agents, Russo 2019) |
| Regret and Upper Confidence Bound (Lai & Robbins 1985; Auer et al. 2002) | Optimism under uncertainty: choose the option whose *best plausible* value is highest. Regret can only be held to slow (logarithmic) growth, so expect to keep exploring at a falling rate. The chapter also cites Bezos's regret-minimization framework. | Repeated choices; feedback after each; stable options. | Using "regret" to mean the one-off emotional test (the existing `regret_min` move) when cumulative regret over many choices is meant. | decision, personal | V (UCB) / B (Bezos in ch. 2) |
| Interval: explore early, exploit late | The value of exploring falls as the time left to enjoy what you find shrinks. Children explore; older adults focus on known, rewarding ties (Carstensen's socioemotional selectivity), which can be rational, not decline. | A real horizon on how long the choice pays off. | Telling someone near the end of a horizon to "try new things" by default. | decision, personal, predictive | V |
| A/B testing; adaptive clinical trials (e.g., play-the-winner, Zelen 1969) | Try options in small, cheap, comparable trials, and shift effort toward what is winning as evidence comes in. | You can run comparable trials and observe outcomes. | Trials too small or too confounded to tell anything. | decision, causal | B |
| Restless bandits; human over-exploration (Tversky & Edwards 1966) | In a changing world, keep some exploration going forever. People's "excess" exploring in labs may be rational if they assume change. | The world may change. | — | decision | B |

### 3.3 Ch. 3, Sorting

| Algorithm | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Bubble/insertion sort (O(n²)) vs. mergesort (O(n log n), von Neumann 1945); bucket sort | Sorting cost grows faster than the pile. Split and merge; coarse buckets are often enough. | Large collections; comparisons cost effort. | Fine-sorting what is only ever bucketed. | decision | B (V: divide-and-conquer framing) |
| Sort vs. search trade-off | Sort only what you will search enough to repay the sorting; for many personal collections, mess is efficient. | You can estimate how often you will search. | Organizing everything "on principle". | decision | B |
| Tournaments and noisy comparisons | Single elimination finds only the winner reliably; round-robin is costly. With noisy comparisons, robust methods (each item compared to many) beat efficient ones. | Comparisons are noisy. | Treating one head-to-head as a ranking. | empirical, normative, decision | B |
| Pecking orders; displacement ("a race, not a fight") | A shared cardinal measure ranks everyone at once without pairwise contests. | A measure that tracks what matters exists. | Picking a measure that diverges from the goal (see ch. 7). | normative, decision | B |

### 3.4 Ch. 4, Caching

| Algorithm | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Bélády's optimal eviction (Bélády 1966) | Ideal: discard what you will need furthest in the future. It needs foresight, so it serves as a benchmark only. | Clairvoyance. | — | — | V (background) |
| LRU, least recently used (vs. Random, FIFO) | Discard what you have gone longest without using. Close to optimal in practice because the recent past predicts the near future. | Temporal locality. | Assuming recency equals importance. | personal, decision | V (background) |
| Noguchi filing; move-to-front (Sleator & Tarjan 1985) | Return each used item to the front. A self-organizing pile is provably close to optimal for search. | Items reused unevenly. | — | decision | V (MTF theory) / B (book) |
| Forgetting curve (Ebbinghaus 1885); rational analysis of memory (Anderson & Schooler 1991); aging and recall (Ramscar et al. 2014) | Memory makes available what the environment is likely to need, by recency and frequency. Slower recall in age partly reflects a bigger store. | — | **Our application:** what is "in cache" is what you met recently or vividly, not what is typical. This is the availability caveat for predictions. | empirical, predictive, personal | B |

### 3.5 Ch. 5, Scheduling

| Algorithm (originator) | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Choose the metric first | No schedule is best overall; first decide what you are minimizing. | — | Optimizing the wrong metric. | decision | V |
| Earliest Due Date (Jackson 1955) | Do tasks in deadline order to minimize the *maximum* lateness. | One worker; known deadlines; no dependencies. | Using it when the number of late tasks matters more. | decision | V |
| Moore's algorithm (Moore 1968) | To minimize the *number* of late tasks: go in deadline order; when one would be late, drop the longest task so far. | Known durations and deadlines; dropped tasks can be dropped. | Dropping tasks that cannot actually be dropped. | decision | V |
| Shortest Processing Time (Smith 1956); weighted SPT | To minimize total completion time, do short tasks first. With unequal importance, rank by importance ÷ time. | Known durations; independent tasks. | Doing only quick, trivial tasks (procrastination by SPT on an unweighted metric). | decision | V (SPT) / B (weighted) |
| Preemption and uncertainty | When new tasks arrive, EDD and SPT still hold if you switch to a newly arrived task that is more urgent or shorter. | Switching is cheap. | Ignoring switch costs. | decision | V |
| Precedence constraints; priority inversion (Mars Pathfinder 1997; priority inheritance) | When something important is blocked by something minor, do the minor task with the important one's priority. Adding dependencies or release times makes many variants intractable. | Dependencies exist. | — | decision | B |
| Context switching; thrashing (Denning); responsiveness vs. throughput; interrupt coalescing | Every switch costs. Past a point, all effort goes to overhead. Set a minimum work block and batch interruptions (e.g., office hours, checking messages at set times). | Switches have real cost. | Batching where fast response is the job. | decision, personal | V |

### 3.6 Ch. 6, Bayes's Rule

| Algorithm (originator) | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Laplace's rule of succession (Laplace 1774/1812) | After *w* successes in *n* similar tries, with nothing else to go on, estimate the next success at (w+1)/(n+2). 0 of 0 gives 50%; 3 of 3 gives 80%. | Exchangeable trials; no better prior. | Ignoring an available base rate; pooling unlike trials. | predictive, empirical | B (math standard) |
| Copernican principle (Gott 1969/1993) | With no other knowledge, expect something to last about as long again as it has so far. 50% range: a third to three times its age, more. This is Bayes's rule with an uninformative prior. | Your moment of observation is not special; nothing else known. | Using it when you know the prior (e.g., human lifespans); observing at a special moment. | predictive | V |
| Prior shape → prediction rule (Griffiths & Tenenbaum 2006) | **Normal** prior (lifespans): Average Rule, predict near the typical value, or a bit more if already past it. **Power-law** prior (box office, wealth): Multiplicative Rule, multiply what you have seen by a constant. **Erlang** prior (steady-rate waits): Additive Rule, expect about a constant amount more. | You can say which shape the quantity has. | Applying the multiplicative rule to Gaussian quantities, and vice versa. Note: Mozer et al. 2008 argue the group-level fit may come from people using a few remembered cases. | predictive, empirical, decision | V |
| Small-data reasoning; marshmallow-test reinterpretation (Kidd, Palmeri & Aslin 2013) | Whether waiting is rational depends on your prior that the promise will be kept. | — | Reading impatience as a trait without checking beliefs. | causal, personal | B |
| Protect your priors | News over-represents rare events, which distorts the prior that predictions rest on. | — | — | empirical, predictive | B |

### 3.7 Ch. 7, Overfitting

| Idea (originator) | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Overfitting | More factors fit the past better and can predict the future worse. Darwin's pros-and-cons list and Markowitz's 50/50 split are the examples. | Noisy data; few cases. | "More analysis is always better". | causal, predictive, decision | partly V |
| Idolatry of data / proxy metrics | Optimizing a measure can pull it away from the goal it stood for (teaching to the test, gamed incentives). | A measure stands in for a goal. | — | decision, normative, causal | B |
| Cross-validation | Check an explanation on cases not used to build it, or with a different measure. | Held-out cases exist. | — | causal, empirical, predictive | partly V |
| Regularization (e.g., Lasso, Tibshirani 1996); heuristics (Gigerenzer) | Penalize complexity; simple rules can be the better model. | — | Calling every simplification "regularization". | causal, predictive, decision | B |
| Early stopping | With high uncertainty and little data, stop refining sooner; sketch with a thick marker. | High uncertainty, limited data. | Stopping early when the data are good and stakes high. | decision, predictive | partly V |

### 3.8 Ch. 8, Relaxation

| Technique | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Constraint relaxation (e.g., spanning tree as a bound for traveling salesman) | Drop a constraint, solve the easier problem, then add it back. Example: "what would I do if money were no object?" | The problem is intractable or stuck. | Mistaking the relaxed answer for the real one. | decision, conceptual | V |
| Continuous relaxation | Allow fractional answers, then round. | Discrete choices. | Rounding without checking feasibility. | decision | B |
| Lagrangian relaxation | Turn hard constraints into costs: break a rule when the gain outweighs the price. Wedding seating and sports scheduling are the examples. | Constraints are softer than they look. | Pricing constraints that are moral or legal limits as "just costs". | decision | V |

### 3.9 Ch. 9, Randomness

| Technique (originator) | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Monte Carlo sampling (Ulam; Buffon's needle) | When exact analysis is hopeless, sample. A few random cases tell you a lot. | You can draw a fair sample. | Calling vivid anecdotes a "sample". | empirical, causal | B |
| Randomized algorithms (Miller–Rabin; Bloom filters) | Trade a small known error rate for large speed. | Error rate known and acceptable. | — | decision | B |
| Hill climbing, jitter, random restarts | When stuck at a local peak, make a random move or start over somewhere very different. | A rugged landscape. | — | decision, conceptual | B |
| Metropolis algorithm (Metropolis et al. 1953); simulated annealing (Kirkpatrick et al. 1983) | Sometimes accept a worse step; be most random early and cool down. | — | — | decision | V |

### 3.10 Ch. 10, Networking

| Protocol idea (originator) | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Acknowledgments; Two Generals | Certainty over an unreliable channel is impossible; build in confirmation. | — | — | decision | B |
| Exponential backoff (ALOHAnet 1971; TCP) | After each failure, wait longer before retrying (double the gap). Never close the door entirely: finite patience, infinite mercy. | Failures from congestion or unreliability; retrying is cheap. | Backing off from things that need a firm stop (harm, abuse). | decision, personal | V |
| AIMD, additive increase and multiplicative decrease (Jacobson 1988) | Ramp up steadily; on a sign of overload, cut back sharply. | Shared, finite capacity; quick feedback. | Using it with no feedback signal. | decision | V (background) / B (book) |
| Backchannels (Bavelas et al.) | Listener feedback improves the speaker's performance. | — | — | personal | B |
| Bufferbloat (Gettys); tail drop | Over-large queues add delay; it is better to drop or decline promptly than to queue forever. | — | — | decision, personal | B |

### 3.11 Ch. 11, Game Theory

| Idea (originator) | Human rule | Conditions | Misapplications | Claim types | Conf. |
|---|---|---|---|---|---|
| Recursion / level-k (Keynes's beauty contest) | Model others' reasoning one level beyond theirs, not infinitely. | — | Infinite regress. | decision, predictive | B |
| Nash equilibrium; intractability (Daskalakis, Goldberg & Papadimitriou 2006) | Equilibria exist, but finding one can be intractable, for people too. | — | — | predictive | B |
| Prisoner's dilemma; tragedy of the commons; price of anarchy (Roughgarden & Tardos 2002) | Measure how much worse selfish play is than coordinated play. Sometimes the loss is small (traffic), sometimes ruinous. | — | Assuming selfishness is always costly, or never. | normative, decision, predictive | B |
| Mechanism design; unlimited vacation as a race to the bottom; emotions as commitment (Frank 1988) | Change the game, not just your move: mandates, contracts and commitments. | You can shape the rules. | — | normative, decision | B |
| Information cascades (Bikhchandani, Hirshleifer & Welch 1992) | When public information (others' choices) outweighs private information, rational people herd. Be wary of acting only on what others did. | Sequential choices; actions visible, reasons not. | Dismissing all consensus as a cascade. | empirical, predictive, decision, normative | B |
| Vickrey (second-price) auction (Vickrey 1961); revelation principle | Prefer mechanisms where honesty is the best strategy. | — | — | normative, decision | B |

### 3.12 Conclusion, Computational Kindness

- **Three takeaways (B, partly V):**
  1. Some problems have optimal solutions; use them and stop agonizing.
  2. Where none exist, approximations, heuristics and randomness are rational.
  3. Judge a decision by its process, not its outcome. If you followed the best process available and it went badly, that was not a mistake.
  
  Reviews label the last idea "computational stoicism"; whether that phrase is in the book's text is unconfirmed.
- **Computational kindness (V):** frame problems to cut the computation you impose on others. Propose a specific time instead of "whenever suits you" (open-ended deference makes the other person guess your preferences), constrain options, and design systems that remove waiting-uncertainty.
- **App fit:** this is why the move library stays question-only and specific (one question, one quantity). It also argues for an optional "make it easy for them" variant in `care`, not a new move (see §5.2).

---

## 4. Tenets for the integration

1. **The person supplies every number and case.** Moves ask for quantities; they never offer them.
2. **A rule is spoken only after its assumptions are checked.** When an assumption fails, the app says which one and why the rule does not apply. That is a useful finding in itself.
3. **Rules inform, they do not decide.** The algorithmic check never changes `soundness` or a score. It is one advisory line.
4. **The model extracts; the client computes.** Arithmetic (look-phase length, Laplace estimate, schedule order) is done in pure, testable client code, as with the optimizer.
5. **No new dimensions.** Every move feeds the existing 7 keys.

## 5. Integration design

### 5.1 Decision-shape classifier

**Mechanism.** On turn 1, alongside `claim_type`, the coach returns `decision_shape: key | null`. It is set mainly for `decision` and `predictive` claims, and is optional for `personal`, `causal` and `normative`. As with the claim type, the client can make a first guess from cue words, the model's classification replaces it, and the person can edit the chip. The shape's `frames` join the move pool in `movesFor()`, after the claim type's priority moves and before the mode's moves. Frames still pass the existing claim-type filter. Prompt size is unchanged: the cap stays at `maxMovesInPrompt`.

| Key | Name | Detection cues (one line) | Frames (move ids) |
|---|---|---|---|
| `stopping` | Search: when to stop | Options appear one at a time and the question is commit now or keep looking ("settle", "hold out", "take this offer", apartment, hire, partner, sell) | look_then_leap, can_go_back, search_threshold, good_enough*, reversibility, value_of_information, process_vs_outcome |
| `explore_exploit` | Try new vs. stick with known | A known, decent option against untried ones ("stay or switch", "new vs. favourite", career change, "should I try") | time_horizon, untested_option, regret_min, value_of_information, opportunity_cost, local_peak |
| `ordering` | Ordering and scheduling | Many tasks, deadlines or priorities; "what first", backlog, "too many things due" | schedule_metric, switching_cost, relax_constraint, proxy_metric, opportunity_cost |
| `prediction` | Prediction and estimation | How long, how many, how likely; durations, totals, track records ("will last", "will succeed", "probably") | prior_shape, track_record, recency_check, base_rate, calibrate, holdout, cascade_check |
| `strategic` | Strategic, multi-party | The outcome depends on others' choices; negotiation, competition, pricing, bidding, norms, "everyone else" | second_order, change_the_game, cascade_check, steelman, universalize |
| `constrained` | Constrained or intractable | Too many combinations, conflicting requirements, a search for the "perfect" plan, "nothing fits" | relax_constraint, local_peak, proxy_metric, process_vs_outcome, pyramid |
| `retry` | Retry, persist, or back off | Repeated failure or an unreliable party; "keep trying", "give up", "how hard to push", scaling up or down | backoff, track_record, process_vs_outcome, reversibility, premortem |
| `overload` | Overload and caching | Overwhelmed, constant interruptions, clutter, "can't keep track", "always switching" | switching_cost, schedule_metric, recency_check, relax_constraint |

\* `good_enough` is not a separate move. It is the `when` variant of `look_then_leap` (see the move notes in §9).

**Client first-guess regex sketch** (the model's classification replaces it):

```
stopping:        /\b(keep looking|settle|hold out|take (the|this) (offer|job)|first one|how many more)\b/
explore_exploit: /\b(stick with|try (something|a) new|switch to|stay or (go|leave)|favou?rite)\b/
ordering:        /\b(prioriti[sz]e|deadline|first|backlog|to-?do|order of)\b/
prediction:      /\b(how long|will (last|take|succeed)|likely|chance|estimate|forecast)\b/
strategic:       /\b(they will|competitor|negotiat|bid|everyone else|if others)\b/
constrained:     /\b(perfect (plan|fit)|no way to|can't fit|constraint|trade-?off)\b/
retry:           /\b(try again|keep trying|give up|retry|flaky|doesn't reply)\b/
overload:        /\b(overwhelm|interrupt|clutter|too much|keep track|context switch)\b/
```

### 5.2 New moves (18) and extensions to existing moves

**Schema.** Each move is the exact `MOVES` tuple from `index.html`: `[id, name, by, source, template, feeds, types]`. `feeds` holds space-separated dimension keys; `types` holds space-separated claim-type keys, or `"all"`. Every template has 35 words or fewer (checked: 17–25 words), is one question (some in two parts, like the existing `ladder_of_inference`), and uses placeholders only for the person's own words. No template supplies a fact, number or example.

| id | Name | Ch. | Template | Feeds | Types |
|---|---|---|---|---|---|
| look_then_leap | Look, then leap | 1 | Roughly how many options could you realistically see in total, and how many have you seen so far? | clarity evidence | decision |
| can_go_back | Can you go back? | 1 | If you pass on this option now, could you come back to it later, and would it still be available? | assumptions consequences | decision |
| search_threshold | Set the bar | 1 | What is the least you would accept right now, and what does each extra round of looking cost you? | clarity consequences | decision |
| time_horizon | How long will it pay? | 2 | How long will you live with what you choose here, and does that leave time to try something new and still benefit? | consequences assumptions | decision personal |
| untested_option | The untested option | 2 | What is the best the option you know least about could turn out to be, and how cheaply could you try it first? | consequences testability | decision |
| recency_check | Typical or just recent? | 4 | Is this coming to mind because it is typical, or because you met it recently or vividly? | evidence assumptions | empirical predictive causal personal decision |
| schedule_metric | What are you minimizing? | 5 | What matters most here: that nothing is very late, that as few things as possible are late, or that the most value gets done soonest? | clarity consequences | decision |
| switching_cost | Cost of switching | 5 | How much of your time goes into switching between and keeping track of these tasks, rather than doing them? | assumptions consequences | decision personal |
| prior_shape | What shape is it? | 6 | Do cases like {X} cluster around a typical value, include a few enormous ones, or happen at a fairly steady rate? | evidence clarity | predictive empirical decision |
| track_record | Count the tries | 6 | How many times have you seen this tried, and in how many of those did {outcome} happen? | evidence | predictive empirical causal personal decision |
| holdout | Test on a new case | 7 | Would your explanation have predicted a case you did not use to build it? Which case could you check? | testability evidence | causal empirical predictive personal |
| proxy_metric | Measure or goal? | 7 | Is {measure} what you actually care about, or a stand-in for it? Where could the two come apart? | clarity assumptions | decision normative causal empirical |
| relax_constraint | Relax a constraint | 8 | Which constraint are you treating as fixed? If you dropped it, or paid a price to break it, what would you choose? | assumptions consequences | decision |
| local_peak | Local peak? | 9 | Did you get here by small improvements on your first idea? If you started again from a very different option, where might you end up? | otherside assumptions | decision causal conceptual |
| backoff | Back off, don't give up | 10 | When this failed before, how long did you wait before trying again, and at what point would you stop trying? | consequences testability | decision personal |
| cascade_check | Following the crowd? | 11 | How much of your view comes from what other people chose, rather than your own information? What did they actually know? | evidence assumptions | empirical predictive decision normative |
| change_the_game | Change the game | 11 | If everyone here acts in their own interest, where does that lead, and what rule or commitment would change what is in their interest? | consequences otherside | normative decision |
| process_vs_outcome | Process or outcome? | Concl. | If this turns out badly, would that show your reasoning was wrong, or only that you were unlucky given what you knew? | evidence testability | decision predictive personal |

**Dimension coverage of the 18:** consequences 9, assumptions 8, evidence 7, clarity 5, testability 4, otherside 2, logic 0. Reasoning (`logic`) gets no new move because the book is about decision quality, not argument structure; it is covered by `pyramid` and `warrant`.

**Not duplicated: extend these existing moves instead.** These are source-string additions only, so templates stay unchanged:

| Existing move | Overlap | Extension |
|---|---|---|
| `regret_min` | Ch. 2 cites Bezos's regret-minimization framework | Append "; Christian & Griffiths ch. 2". Keep it as the emotional one-off test. Cumulative "bandit regret" lives in `untested_option` and `time_horizon`. |
| `value_of_information` | Ch. 1–2: the value of looking or trying before committing | Append "; Christian & Griffiths ch. 1–2". Add it to the `stopping` and `explore_exploit` frames. |
| `base_rate` | Ch. 6 priors | Append "; Christian & Griffiths ch. 6 (priors)". `prior_shape` asks for the prior's *shape*, `base_rate` its *level*. |
| `calibrate` | Ch. 6 | Append "; Christian & Griffiths ch. 6". |
| `second_order` | Ch. 11 recursion (others respond) | Append "; Christian & Griffiths ch. 11 (level-k)". Use it as the `strategic` shape's first frame instead of adding a "what will they do?" move. |
| `reversibility` | Ch. 1 recall (can you go back?) | No change. `can_go_back` asks about *the options* (can I return to a passed one?), `reversibility` about *my choice* (can I undo it?). |
| `pyramid` | Ch. 7 regularization ("keep only the factors that matter") | Append "; Christian & Griffiths ch. 7 (fewer factors)". This is why no separate `fewer_factors` move. |
| `care` | Conclusion (computational kindness) | Optional variant question for the coach: "What would make this easiest for the others to answer?" Not a new move. |

**Considered and kept as variants:**
- `good_enough`: the satisficing case of look-then-leap; folded into `look_then_leap`'s `when`.
- `small_trial` (A/B testing): folded into `untested_option`.
- `sample_check` (Monte Carlo): a follow-up to `track_record`.
- `common_measure` (sorting, "a race not a fight"): a follow-up to `proxy_metric`.
- `feedback_loop` (ACK/AIMD): a follow-up to `backoff`.
- `burglar` quit rule: computed in the algorithmic check (§5.3), not asked.

**Wiring suggestion (for a later change, not made here):**
- `CLAIM_TYPES.decision.moves` stays as is. The shape frames carry the new moves.
- Add `look_then_leap`, `time_horizon` and `process_vs_outcome` to `MODES.Decide.moves`.
- Add `prior_shape` and `track_record` to `CLAIM_TYPES.predictive.moves` (it then has 10 moves, like `decision`).
- Bump the "(of 42)" comment to 60.

### 5.3 Algorithmic check (verdict, decision and prediction claims)

**Purpose.** Under the verdict's reasons, one optional line labelled *Algorithmic check* says, using only what the person said, what the relevant rule implies, or why it does not apply. It never changes `soundness`, scores or bands.

**Flow.**
1. `verdictPrompt()` asks the model for one more field, `algo`, or `null` when no rule applies:
   `{"rule": "<rule id>", "inputs": {...numbers the person stated...}, "assumptions": {"<name>": true|false|null}, "quote": "<person's words containing the numbers>"}`.
   The model may only copy numbers the person stated. A number in `inputs` that is missing from `quote` is dropped client-side (string check).
2. A pure client function `algorithmicCheck(algo)` (put it between the OPTIMIZER markers so `tests/` can load it) does the following:
   - It validates the inputs.
   - If any required assumption is `false`, it returns that rule's **not-applicable** sentence.
   - If a required assumption is `null` (unknown), it returns the **conditional** form ("If you cannot go back to earlier options, …").
   - Otherwise it computes and returns the **applies** sentence.
3. The UI shows at most one line. It is omitted when inputs are missing, so the app never invents numbers to fill a rule.

**What may appear.** Only the person's numbers and the rule's own constants (1/e ≈ 37%, (w+1)/(n+2), "about as long again", ×1/3 to ×3). No facts about the world: no typical lifespans, market rates or base rates the person did not give.

**Rules.**

| Rule id | Shape | Required inputs | Required assumptions | Computation | Applies (template) | Not applicable (assumption → sentence) |
|---|---|---|---|---|---|---|
| `look_then_leap` | stopping | `n_total` and `n_seen`, or `period` and `elapsed` (same unit) | `one_at_a_time`, `no_recall`, `rank_only`, `goal_best` | Count: exact optimal look count `k = argmax_r (r/n)·Σ_{i=r+1..n} 1/(i−1)` (n=3→1, 10→3, 20→7, 100→37). Time: `0.37 × period`. | Look: "You have seen {n_seen} of about {n_total}. Under the 37% rule you are still in the look phase: it would look at {k} before committing." Leap: "…you are past the look phase; the rule says take the next option better than all you have seen. Even then it finds the very best only about {p}% of the time." | `no_recall` false → "The 37% rule assumes you cannot go back; you said you can ("{quote}"), so it does not apply as stated, and being able to go back justifies looking longer." `rank_only` false → "You described an absolute standard; with one, a threshold rule (accept anything above your bar, lowering it as options run out) beats look-then-leap." `goal_best` false → "The rule maximizes the chance of the single best option; you said good enough would do, which favours committing earlier." `one_at_a_time` false → "Your options are all available at once, so this is a comparison, not a stopping problem." Rejection likely → "If an option can turn you down, the rule commits earlier." |
| `search_threshold` | stopping | `threshold` (their bar) and optionally `cost_per_round` | `stable_offers`, `no_recall` | none | "You set your bar at {threshold}. In the cost-of-search model you take the first option above it; options you already passed are not a reason to lower it." | `stable_offers` false → "Your options are changing over time, so a fixed bar can be wrong in either direction; revisit it as you learn." |
| `explore_horizon` | explore_exploit | `horizon` (their words) | `options_stable` | none | "You expect to live with this for {horizon}. The explore/exploit result: the longer you will benefit, the more trying the unknown option is worth; near the end, favour what you know works." | `options_stable` false → "Your options are changing, so some exploring stays worthwhile however long you have been at it." |
| `laplace` | prediction, retry | `successes` w, `tries` n | `similar_trials`, `no_better_prior` | `p = (w+1)/(n+2)`, shown rounded to 5% | "You have seen it work {w} of {n} times. With nothing else to go on, Laplace's rule puts the next one at about {p}%." | `no_better_prior` false → "You mentioned how often this works in general ({quote}); that base rate should weigh more than {n} tries of your own." `similar_trials` false → "Those tries differ in ways that matter, so counting them together overstates what they show." |
| `copernican` | prediction | `age` t (with unit) | `moment_not_special`, `no_better_prior` | `more = t`; 50% range `t/3` to `3t` | "It has lasted {t}. With no other knowledge, the Copernican principle expects about another {t}, with even odds of between {t/3} and {3t} more." | `no_better_prior` false → use `prior_rule`. `moment_not_special` false → "You are seeing it at a special moment (its start or end), which breaks the Copernican assumption." |
| `prior_rule` | prediction | `shape` (their answer to `prior_shape`: typical / heavy-tailed / steady-rate), `observed`, plus `typical` if normal | — | normal: predict near `typical`, or a little above `observed` if past it; power-law: `observed × c` (c not computed; say "a multiple of"); Erlang: `observed + constant` | "You said cases like this {shape-words}. That calls for the {Average / Multiplicative / Additive} rule: {rule sentence using only their numbers}." | `shape` unknown → omit. |
| `schedule` | ordering | tasks with any of `due`, `duration`, `weight`, plus `metric` (their answer to `schedule_metric`) | `independent_tasks` | EDD for max lateness; Moore (EDD, drop the longest when late) for number late; SPT or weighted SPT (`weight/duration`, descending) for total time | "By your own numbers, doing them in the order {A, B, C} {minimizes the latest finish / leaves the fewest late / gets the most value done soonest}." | `independent_tasks` false → "{B} has to wait for {A}, so a simple ordering rule does not settle it; start with what is blocking the important task." |
| `overfit` | prediction, constrained | `n_cases`, `n_factors` | — | flag if `n_factors ≥ n_cases` | "You named {n_factors} factors from {n_cases} cases. With that few cases, an account with fewer factors is more likely to predict the next one." | none |
| `backoff` | retry | `attempts`, and `pattern` (same gap / growing gap / stopped) | `failures_from_unreliability` | none | "You have tried {attempts} times at {pattern}. Exponential backoff would lengthen the gap after each failure rather than keep pace or stop outright." | `failures_from_unreliability` false → "If each attempt costs you or someone else harm, this is a stopping decision, not a retry schedule." |
| `cascade` | strategic, prediction | `evidence_is_others_choices` (true only if the person said so) | — | none | "Your main evidence is that others chose it ("{quote}"). If they too were following earlier choices, their choices carry less information than they seem to." | none |
| `quit_rounds` | retry | `p_success` per round (a percentage the person gave) | `one_failure_ends_it`, `independent_rounds` | `rounds ≈ p/(1−p)` | "With a {p}% chance each round and one failure ending it, the quitting rule says about {rounds} rounds." | either false → omit. |

**Selection.** Use the rule for the session's `decision_shape`. If several rules have inputs, prefer the one whose inputs came last in the conversation. Never show more than one.

**Wording rules.** Use plain second person. Each line has at most 40 words and names the rule ("Under the 37% rule…"). A not-applicable sentence counts as a success of the check, not a criticism of the person.

### 5.4 Note for DESIGN.md §12: the optimizer seen through this book

The pushback optimizer is itself a stopping rule: after each answer it decides whether one more question is worth more than a verdict.

- **Optimal stopping.** This is *not* a secretary problem. Nothing is lost by continuing: insights accumulate, so there is recall. Each state is scored on a cardinal scale, so there is full information. Each question has a cost. That makes it the cost-of-search, house-selling family, where the right rule is the one-step look-ahead: stop when the expected gain from one more question falls below its cost. `net = EG × momentum − cost < threshold` is exactly that rule. The 37% rule would be a misapplication here, so `minAnswers: 3` is a floor for the coach to gather evidence, not a "look phase". `lowStreakToStop: 2` guards against stopping on one noisy low reading.
- **Explore/exploit.** Choosing *which* dimension to push is a multi-armed bandit. `stallDecay` (p × 0.55^stalls) works like a soft win-stay, lose-shift. `unexaminedBoost` (×1.4 on unexamined priority dimensions) is optimism under uncertainty, in the spirit of UCB and Gittins: an untested arm is worth more than its zero record suggests. The Gittins result implies one possible refinement: exploration is worth less as the horizon shrinks. So `unexaminedBoost` could taper as answers approach `hardCap`, for example ×1.4 at the start falling to ×1.0 at the cap. This is optional, and it should be re-simulated before adoption.
- **Overfitting.** Two cautions apply.
  1. Pushing too long overfits the claim to the coach's rubric: the person learns to satisfy the seven tests rather than to think. Stopping early, with challenges closed and the diminishing-returns rule, is the regularizer.
  2. The optimizer's constants were tuned on a simulation. Treat that as training data, and validate them on held-out real (consented, anonymized) transcripts before retuning, or the constants will overfit the simulator.

---

## 6. Risks and mitigations

| Risk | Mitigation |
|---|---|
| False precision: quoting 37% when assumptions fail | Rules gated on assumptions; the not-applicable sentence is first-class (§5.3) |
| App supplies facts (typical lifespans, base rates) | Only the person's numbers plus rule constants; inputs are string-checked against the quote |
| LLM arithmetic errors | The model extracts; the client computes in tested pure functions |
| Prompt bloat (60 moves) | Shape frames share the existing `maxMovesInPrompt` cap |
| Rules feel cold on personal or relationship choices (dating, family) | For `personal` claims, show the check only if the person framed it as a search themselves; prefer `time_horizon` and `process_vs_outcome` over `look_then_leap` |
| Book-level flaws (Davis's critique of chs. 1, 4, 7; Mozer et al. on ch. 6) | Present rules as models with assumptions, never as prescriptions |

## 7. Caveats and corrections

- **Chapter titles:** the brief's list is correct. Full titles: 1 Optimal Stopping: When to Stop Looking · 2 Explore/Exploit: The Latest vs. the Greatest · 3 Sorting: Making Order · 4 Caching: Forget About It · 5 Scheduling: First Things First · 6 Bayes's Rule: Predicting the Future · 7 Overfitting: When to Think Less · 8 Relaxation: Let It Slide · 9 Randomness: When to Leave It to Chance · 10 Networking: How We Connect · 11 Game Theory: The Minds of Others · Conclusion: Computational Kindness.
- **The 37% has two meanings:** it is both the look fraction (1/e) and the success probability (1/e). For small pools both differ: the success probability is 50% for n=3, 40% for n=10, 37% for n=100 (computed, §5.3).
- **Unconfirmed numbers:** the variant figures (25% rejection, 61% recall, 58% full information) are as we recall them from the book. The 58% full-information success rate is a standard Gilbert & Mosteller result. Confirm all three against the text before showing them in the UI. The algorithmic check deliberately avoids them: it states only the direction ("commits earlier", "look longer").
- **Regret:** Bezos's "regret minimization" (an emotional, one-off test) and Lai & Robbins "regret" (cumulative shortfall over many choices) are different ideas. The book discusses both in ch. 2. Keep `regret_min` for the first.
- **"Computational stoicism"** appears in reviews; that it is the book's own phrase is unconfirmed.
- **Griffiths & Tenenbaum (2006)** show *group-average* predictions near Bayes-optimal; Mozer, Pashler & Homaei (2008) argue that a few remembered cases per person can produce the same fit. Do not tell users their intuitions are optimal.

## 8. Sources

Publisher, catalogue and table of contents:
- Macmillan book page (Henry Holt, ISBN 9781627790369): https://us.macmillan.com/books/9781627790369
- Penguin Random House Canada listing: https://penguinrandomhouse.ca/books/417462/algorithms-to-live-by-by-brian-christian-and-tom-griffiths
- Table-of-contents scans (chapter titles, subtitles, page numbers): https://obalkyknih.cz/file/toc/505115/pdf and https://obalkyknih.cz/file/toc/587179/pdf
- Wikipedia (publisher, date): https://en.wikipedia.org/wiki/Algorithms_to_Live_By
- LibraryThing (368 pp.): https://www.librarything.com/work/16986069

Author talks and interviews:
- Long Now seminar, Brian Christian, 20 June 2016 (37% rule, explore/exploit, computational kindness): https://longnow.org/talks/02016-christian/ ; Stewart Brand's summary: https://medium.com/the-long-now-foundation/solving-hard-decisions-1dabb1dbd14b
- 80,000 Hours podcast with Brian Christian: https://80000hours.org/podcast/episodes/brian-christian-algorithms-to-live-by/
- Berkeley alumni "5 Questions for Tom Griffiths": https://alumni.berkeley.edu/taxonomy/term/7241/all/feed

Primary papers:
- Griffiths & Tenenbaum (2006), "Optimal predictions in everyday cognition", *Psychological Science*: https://perception.jhu.edu/chaz/teaching/courses/tp/files/readings/3/Griffiths_Tenenbaum_2006_Psychological_Science_Optimal_predictions_in_everyday_cognition.pdf ; abstract: https://causeweb.org/cause/node/7019
- Mozer, Pashler & Homaei (2008), critique: https://home.cs.colorado.edu/~mozer/Research/Selected%20Publications/reprints/MozerPashlerHomaei2008.pdf
- Gott, Copernican duration predictions (and Caves's critique): https://arxiv.org/pdf/astro-ph/0001414 ; https://www.thp.uni-koeln.de/krug/teaching-Dateien/WS2011/Caves2000.pdf
- Sleator & Tarjan (1985), move-to-front and paging: https://cacm.acm.org/research/amortized-efficiency-of-list-update-and-paging-rules/
- Jacobson (1988), congestion avoidance (exponential backoff, AIMD): https://www.cs.princeton.edu/courses/archive/fall08/cos561/papers/jacobson88.pdf
- Russo (2019), Gittins index ≈ UCB for patient agents: https://arxiv.org/pdf/1904.04732
- Older adults explore less (threshold mechanism), PLOS Comp Bio 2025: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12742802/

Reviews and summaries:
- Ernest Davis, "Algorithms and Everyday Life" (review, *Artificial Intelligence* 239, 2016): https://cs.nyu.edu/~davise/papers/Griffiths.pdf
- Boing Boing review (computational kindness and stoicism): https://boingboing.net/2016/06/17/algorithms-to-live-by-what-co.html
- Shortform overview and chapter blogs (relaxation, scheduling): https://www.shortform.com/blog/?p=56354 ; https://www.shortform.com/blog/solve-complex-problems/ ; https://shortform.com/blog/?p=56362
- Scientific American on the secretary problem: https://scientificamerican.com/article/this-elegant-math-problem-could-help-you-make-the-best-choice-in-house
- Secretary problem (Wikipedia): https://en.wikipedia.org/wiki/Secretary_problem
- Optimal stopping lecture notes (house selling, parking): https://cs.gmu.edu/~sanmay/teaching/cs6804-spring13/optimal-stopping-slides-4pp.pdf ; https://sites.cs.ucsb.edu/~suri/ccs130a/OptStopping.pdf
- Caching lecture notes (Bélády, LRU): https://sites.cs.ucsb.edu/~suri/ccs130a/Caching.pdf
- Scheduling background (EDD/Jackson, Moore): https://web-static.stern.nyu.edu/om/faculty/pinedo/scheduling/shakhlevich/handout04.pdf
- Interrupt coalescing applied to people: https://hackernoon.com/how-knowing-computer-scheduling-algorithms-can-help-us-to-be-productive-f7765d949a5a
- Explore/exploit summary: https://medium.com/10x-curiosity/the-multi-armed-bandit-to-explore-or-exploit-88556cb67c1c
- Overfitting and human behavior (book-based): https://medium.com/@srjoglekar246/overfitting-and-human-behavior-5186df1e7d19
- Farnam Street on the Copernican principle: https://fs.blog/copernican-principle

---

## 9. Appendix: paste-ready JSON

Valid JSON, checked with `node`: 8 shapes; 18 moves with unique ids that do not collide with the 42 existing ids; every `feeds` key is in `DIMENSIONS`; every type is in `CLAIM_TYPES`; every frame resolves to a new or existing move; every template has 35 words or fewer.

Each `moves` entry is the `index.html` tuple `[id, name, by, source, template, feeds, types]`, so it can be appended to the `MOVES` array literal unchanged. `move_notes` carries `when`, the chapter and the conditions for docs and prompts. `existing_move_extensions` lists source-string appends for existing moves.

```json
{
  "decision_shapes": [
    {"key": "stopping", "name": "Search: when to stop", "cues": "Options appear one at a time and the question is whether to commit now or keep looking (settle, hold out, take this offer; apartment, hire, partner, sale).", "frames": ["look_then_leap", "can_go_back", "search_threshold", "reversibility", "value_of_information", "process_vs_outcome"], "rules": ["look_then_leap", "search_threshold"]},
    {"key": "explore_exploit", "name": "Try new vs. stick with known", "cues": "A known, decent option weighed against untried ones (stay or switch, new vs. favourite, career change, should I try).", "frames": ["time_horizon", "untested_option", "regret_min", "value_of_information", "opportunity_cost", "local_peak"], "rules": ["explore_horizon"]},
    {"key": "ordering", "name": "Ordering and scheduling", "cues": "Many tasks, deadlines or priorities; what to do first; a backlog.", "frames": ["schedule_metric", "switching_cost", "relax_constraint", "proxy_metric", "opportunity_cost"], "rules": ["schedule"]},
    {"key": "prediction", "name": "Prediction and estimation", "cues": "How long, how many, how likely; durations, totals, track records.", "frames": ["prior_shape", "track_record", "recency_check", "base_rate", "calibrate", "holdout", "cascade_check"], "rules": ["laplace", "copernican", "prior_rule", "overfit", "cascade"]},
    {"key": "strategic", "name": "Strategic, multi-party", "cues": "The outcome depends on what others choose: negotiation, competition, pricing, bidding, norms, everyone else.", "frames": ["second_order", "change_the_game", "cascade_check", "steelman", "universalize"], "rules": ["cascade"]},
    {"key": "constrained", "name": "Constrained or intractable", "cues": "Too many combinations, conflicting requirements, a search for the perfect plan, nothing fits.", "frames": ["relax_constraint", "local_peak", "proxy_metric", "process_vs_outcome", "pyramid"], "rules": ["overfit"]},
    {"key": "retry", "name": "Retry, persist, or back off", "cues": "Repeated failure or an unreliable party; keep trying or give up; how hard to push; scaling up or down.", "frames": ["backoff", "track_record", "process_vs_outcome", "reversibility", "premortem"], "rules": ["backoff", "laplace", "quit_rounds"]},
    {"key": "overload", "name": "Overload and caching", "cues": "Overwhelmed, constant interruptions, clutter, cannot keep track, always switching.", "frames": ["switching_cost", "schedule_metric", "recency_check", "relax_constraint"], "rules": ["schedule"]}
  ],
  "moves": [
    ["look_then_leap","Look, then leap","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 1 (Gilbert & Mosteller 1966; secretary problem)","Roughly how many options could you realistically see in total, and how many have you seen so far?","clarity evidence","decision"],
    ["can_go_back","Can you go back?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 1 (secretary problem with recall and rejection)","If you pass on this option now, could you come back to it later, and would it still be available?","assumptions consequences","decision"],
    ["search_threshold","Set the bar","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 1 (Gilbert & Mosteller 1966 full-information threshold; house-selling cost of search)","What is the least you would accept right now, and what does each extra round of looking cost you?","clarity consequences","decision"],
    ["time_horizon","How long will it pay?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 2 (Gittins 1979; Carstensen, socioemotional selectivity)","How long will you live with what you choose here, and does that leave time to try something new and still benefit?","consequences assumptions","decision personal"],
    ["untested_option","The untested option","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 2 (Lai & Robbins 1985; upper confidence bound; A/B testing)","What is the best the option you know least about could turn out to be, and how cheaply could you try it first?","consequences testability","decision"],
    ["recency_check","Typical or just recent?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 4 (Anderson & Schooler 1991; LRU caching)","Is this coming to mind because it is typical, or because you met it recently or vividly?","evidence assumptions","empirical predictive causal personal decision"],
    ["schedule_metric","What are you minimizing?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 5 (Jackson 1955 EDD; Moore 1968; Smith 1956 SPT)","What matters most here: that nothing is very late, that as few things as possible are late, or that the most value gets done soonest?","clarity consequences","decision"],
    ["switching_cost","Cost of switching","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 5 (Denning, thrashing; context switching; interrupt coalescing)","How much of your time goes into switching between and keeping track of these tasks, rather than doing them?","assumptions consequences","decision personal"],
    ["prior_shape","What shape is it?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 6 (Griffiths & Tenenbaum 2006; normal, power-law and Erlang priors)","Do cases like {X} cluster around a typical value, include a few enormous ones, or happen at a fairly steady rate?","evidence clarity","predictive empirical decision"],
    ["track_record","Count the tries","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 6 (Laplace, rule of succession)","How many times have you seen this tried, and in how many of those did {outcome} happen?","evidence","predictive empirical causal personal decision"],
    ["holdout","Test on a new case","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 7 (cross-validation)","Would your explanation have predicted a case you did not use to build it? Which case could you check?","testability evidence","causal empirical predictive personal"],
    ["proxy_metric","Measure or goal?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 7 (overfitting to a measure; 'idolatry of data')","Is {measure} what you actually care about, or a stand-in for it? Where could the two come apart?","clarity assumptions","decision normative causal empirical"],
    ["relax_constraint","Relax a constraint","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 8 (constraint and Lagrangian relaxation)","Which constraint are you treating as fixed? If you dropped it, or paid a price to break it, what would you choose?","assumptions consequences","decision"],
    ["local_peak","Local peak?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 9 (hill climbing, random restarts; Kirkpatrick et al. 1983 simulated annealing)","Did you get here by small improvements on your first idea? If you started again from a very different option, where might you end up?","otherside assumptions","decision causal conceptual"],
    ["backoff","Back off, don't give up","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 10 (exponential backoff: ALOHAnet, Jacobson 1988)","When this failed before, how long did you wait before trying again, and at what point would you stop trying?","consequences testability","decision personal"],
    ["cascade_check","Following the crowd?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 11 (Bikhchandani, Hirshleifer & Welch 1992, information cascades)","How much of your view comes from what other people chose, rather than your own information? What did they actually know?","evidence assumptions","empirical predictive decision normative"],
    ["change_the_game","Change the game","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, ch. 11 (mechanism design; Roughgarden & Tardos 2002, price of anarchy)","If everyone here acts in their own interest, where does that lead, and what rule or commitment would change what is in their interest?","consequences otherside","normative decision"],
    ["process_vs_outcome","Process or outcome?","Christian & Griffiths","Christian & Griffiths, Algorithms to Live By, Conclusion (judge process, not outcome)","If this turns out badly, would that show your reasoning was wrong, or only that you were unlucky given what you knew?","evidence testability","decision predictive personal"]
  ],
  "move_notes": {
    "look_then_leap": {"chapter": 1, "when": "A search where options come one at a time and the person must decide whether to commit. If they say good enough would do, ask what counts as good enough (satisficing variant).", "conditions": "Rule valid only with one-at-a-time options, no going back, rank-only comparison, known pool or period, and best-only goal."},
    "can_go_back": {"chapter": 1, "when": "A stopping decision where it is unclear whether passed options can be recovered.", "conditions": "Answer decides whether the 37% rule applies (no recall) or a longer look is justified (recall)."},
    "search_threshold": {"chapter": 1, "when": "The person can score options on an absolute scale, or waiting has a clear cost.", "conditions": "Threshold rules need a stable, roughly known range of offers."},
    "time_horizon": {"chapter": 2, "when": "Choosing between a known option and new ones.", "conditions": "Exploration is worth more the longer the payoff period."},
    "untested_option": {"chapter": 2, "when": "An unfamiliar option is being dismissed on little evidence.", "conditions": "Optimism under uncertainty; assumes options are stable and a cheap trial is possible."},
    "recency_check": {"chapter": 4, "when": "A judgment rests on what comes to mind easily.", "conditions": "Memory favours recent and frequent items, which may not be typical."},
    "schedule_metric": {"chapter": 5, "when": "Several tasks compete and the person has not said what 'best order' means.", "conditions": "EDD minimizes maximum lateness; Moore minimizes number late; SPT minimizes total completion time; weighted SPT ranks by importance per unit time."},
    "switching_cost": {"chapter": 5, "when": "The person is overloaded or constantly interrupted.", "conditions": "Context switches cost; past a point the system thrashes."},
    "prior_shape": {"chapter": 6, "when": "A prediction of a duration, total or magnitude.", "conditions": "Normal: average rule; power-law: multiplicative rule; Erlang: additive rule."},
    "track_record": {"chapter": 6, "when": "A prediction from personal experience of a repeated event.", "conditions": "Laplace's (w+1)/(n+2) holds for similar trials with no better prior."},
    "holdout": {"chapter": 7, "when": "An explanation built to fit the cases the person already knows.", "conditions": "Cross-validation: a good model predicts cases not used to build it."},
    "proxy_metric": {"chapter": 7, "when": "A number or indicator is standing in for the real goal.", "conditions": "Optimizing a proxy pulls it away from the goal."},
    "relax_constraint": {"chapter": 8, "when": "The person is stuck because no option meets every constraint.", "conditions": "Use the relaxed answer as a guide, not the answer; moral or legal limits are not mere costs."},
    "local_peak": {"chapter": 9, "when": "The plan grew by incremental tweaks from a first idea.", "conditions": "Random restarts and annealing escape local optima."},
    "backoff": {"chapter": 10, "when": "Repeated failure with an unreliable person or process.", "conditions": "Backoff suits failures from unreliability; harmful attempts call for stopping."},
    "cascade_check": {"chapter": 11, "when": "The main evidence is what others chose or believe.", "conditions": "Cascades form when actions are visible but reasons are not."},
    "change_the_game": {"chapter": 11, "when": "Individually sensible choices add up to a bad shared outcome.", "conditions": "Mechanism design changes incentives instead of exhorting players."},
    "process_vs_outcome": {"chapter": "Conclusion", "when": "A decision under uncertainty, or one being judged by how it turned out.", "conditions": "A good process can have a bad outcome; judge decisions by what was knowable."}
  },
  "existing_move_extensions": {
    "regret_min": "; Christian & Griffiths ch. 2 (cites Bezos)",
    "value_of_information": "; Christian & Griffiths ch. 1-2",
    "base_rate": "; Christian & Griffiths ch. 6 (priors)",
    "calibrate": "; Christian & Griffiths ch. 6",
    "second_order": "; Christian & Griffiths ch. 11 (level-k reasoning)",
    "pyramid": "; Christian & Griffiths ch. 7 (fewer factors)"
  },
  "verdict_algorithmic_check": {
    "applies_to_claim_types": ["decision", "predictive", "personal"],
    "personal_only_if": "the person framed the choice as a search, trial or schedule themselves",
    "model_output_field": {"algo": {"rule": "rule id or null", "inputs": "object of numbers the person stated", "assumptions": "object of name -> true | false | null", "quote": "the person's words containing the numbers"}},
    "principles": [
      "Use only numbers the person stated plus the rule's own constants; drop any input not found in the quote.",
      "The model extracts; a pure client function computes.",
      "If a required assumption is false, say which and why the rule does not apply; if unknown, use the conditional form.",
      "Show at most one line, at most 40 words; omit when inputs are missing.",
      "Never change soundness, scores or bands."
    ],
    "rules": [
      {"id": "look_then_leap", "shape": "stopping", "chapter": 1,
       "inputs": {"count": ["n_total", "n_seen"], "time": ["period", "elapsed"]},
       "assumptions": ["one_at_a_time", "no_recall", "rank_only", "goal_best"],
       "compute": "count: k = argmax over r of (r/n) * sum_{i=r+1..n} 1/(i-1), p = that maximum; time: cutoff = 0.37 * period",
       "say": {
         "look": "You have seen {n_seen} of about {n_total}. Under the 37% rule you are still in the look phase: it would look at {k} before committing.",
         "leap": "You have seen {n_seen} of about {n_total}, so under the 37% rule you are past the look phase: take the next option better than all so far. It finds the very best only about {p}% of the time.",
         "conditional": "If you cannot go back to options you pass, the 37% rule applies: with about {n_total} options it would look at {k} first."
       },
       "not_applicable": {
         "one_at_a_time": "Your options are all available at once, so this is a comparison, not a stopping problem; the 37% rule does not apply.",
         "no_recall": "The 37% rule assumes you cannot go back; you said you can (\"{quote}\"), so it does not apply as stated, and being able to go back justifies looking longer.",
         "rank_only": "You described an absolute standard; with one, a threshold rule (accept anything above your bar, lowering it as options run out) does better than look-then-leap.",
         "goal_best": "The 37% rule maximizes the chance of the single best option; you said good enough would do, which favours committing earlier."
       }},
      {"id": "search_threshold", "shape": "stopping", "chapter": 1,
       "inputs": {"required": ["threshold"], "optional": ["cost_per_round"]},
       "assumptions": ["stable_offers", "no_recall"],
       "compute": "none",
       "say": {"applies": "You set your bar at {threshold}. In the cost-of-search model you take the first option above it; options you already passed are not a reason to lower it."},
       "not_applicable": {"stable_offers": "Your options are changing over time, so a fixed bar can be wrong in either direction; revisit it as you learn."}},
      {"id": "explore_horizon", "shape": "explore_exploit", "chapter": 2,
       "inputs": {"required": ["horizon"]},
       "assumptions": ["options_stable"],
       "compute": "none",
       "say": {"applies": "You expect to live with this for {horizon}. By the explore/exploit result, the longer you will benefit, the more trying the unknown is worth; near the end, favour what you know works."},
       "not_applicable": {"options_stable": "Your options are changing, so some exploring stays worthwhile however long you have been at it."}},
      {"id": "laplace", "shape": "prediction", "chapter": 6,
       "inputs": {"required": ["successes", "tries"]},
       "assumptions": ["similar_trials", "no_better_prior"],
       "compute": "p = (successes + 1) / (tries + 2), rounded to the nearest 5%",
       "say": {"applies": "You have seen it work {successes} of {tries} times. With nothing else to go on, Laplace's rule puts the next one at about {p}%."},
       "not_applicable": {
         "no_better_prior": "You mentioned how often this works in general (\"{quote}\"); that base rate should weigh more than {tries} tries of your own.",
         "similar_trials": "Those tries differ in ways that matter, so counting them together overstates what they show."
       }},
      {"id": "copernican", "shape": "prediction", "chapter": 6,
       "inputs": {"required": ["age", "unit"]},
       "assumptions": ["moment_not_special", "no_better_prior"],
       "compute": "more = age; fifty_percent_range = [age / 3, age * 3]",
       "say": {"applies": "It has lasted {age} {unit}. With no other knowledge, the Copernican principle expects about another {age}, with even odds of between {age/3} and {age*3} {unit} more."},
       "not_applicable": {
         "moment_not_special": "You are seeing it at a special moment (its start or end), which breaks the Copernican assumption.",
         "no_better_prior": "You know how long things like this usually last, so use that instead of the Copernican rule (see prior_rule)."
       }},
      {"id": "prior_rule", "shape": "prediction", "chapter": 6,
       "inputs": {"required": ["shape", "observed"], "optional": ["typical"]},
       "assumptions": [],
       "compute": "shape=typical -> Average Rule (near typical, or a little above observed if already past it); shape=heavy_tailed -> Multiplicative Rule (a multiple of observed; multiplier not computed); shape=steady_rate -> Additive Rule (observed plus a roughly constant amount)",
       "say": {"applies": "You said cases like this {shape_words}. That calls for the {rule_name}: {rule_sentence}."},
       "not_applicable": {}},
      {"id": "schedule", "shape": "ordering", "chapter": 5,
       "inputs": {"required": ["tasks", "metric"], "task_fields": ["name", "due", "duration", "weight"]},
       "assumptions": ["independent_tasks"],
       "compute": "metric=max_lateness -> sort by due (EDD); metric=number_late -> Moore: add in EDD order, when a task would be late remove the longest scheduled so far; metric=total_time -> sort by duration (SPT); metric=value -> sort by weight/duration descending (weighted SPT). Use only fields the person gave; omit if a needed field is missing.",
       "say": {"applies": "By your own numbers, doing them in the order {order} {metric_phrase}."},
       "not_applicable": {"independent_tasks": "{blocked} has to wait for {blocker}, so a simple ordering rule does not settle it; start with what is blocking the important task."}},
      {"id": "overfit", "shape": "prediction", "chapter": 7,
       "inputs": {"required": ["n_cases", "n_factors"]},
       "assumptions": [],
       "compute": "flag if n_factors >= n_cases",
       "say": {"applies": "You named {n_factors} factors from {n_cases} cases. With that few cases, an account with fewer factors is more likely to predict the next one."},
       "not_applicable": {}},
      {"id": "backoff", "shape": "retry", "chapter": 10,
       "inputs": {"required": ["attempts", "pattern"]},
       "assumptions": ["failures_from_unreliability"],
       "compute": "none",
       "say": {"applies": "You have tried {attempts} times at {pattern}. Exponential backoff would lengthen the gap after each failure rather than keep pace or stop outright."},
       "not_applicable": {"failures_from_unreliability": "If each attempt costs you or someone else harm, this is a decision about stopping, not a retry schedule."}},
      {"id": "cascade", "shape": "strategic", "chapter": 11,
       "inputs": {"required": ["evidence_is_others_choices"]},
       "assumptions": [],
       "compute": "show only if evidence_is_others_choices is true and the person said so",
       "say": {"applies": "Your main evidence is that others chose it (\"{quote}\"). If they too were following earlier choices, their choices carry less information than they seem to."},
       "not_applicable": {}},
      {"id": "quit_rounds", "shape": "retry", "chapter": 1,
       "inputs": {"required": ["p_success"]},
       "assumptions": ["one_failure_ends_it", "independent_rounds"],
       "compute": "rounds = p / (1 - p), p as a fraction; omit if p >= 0.95",
       "say": {"applies": "With a {p_success}% chance each round and one failure ending it, the quitting rule suggests about {rounds} rounds."},
       "not_applicable": {"one_failure_ends_it": "omit", "independent_rounds": "omit"}}
    ],
    "selection": "Use the rule(s) for the session's decision_shape; if several have inputs, prefer the one whose inputs came last; show one.",
    "reference_values": {"look_count_exact": {"3": 1, "5": 2, "10": 3, "12": 4, "20": 7, "50": 18, "100": 37}, "success_probability": {"3": 0.5, "10": 0.399, "100": 0.371}}
  }
}
```
