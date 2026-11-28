# Thinking Sharpener

**A Socratic thinking coach built on Claude. It asks rather than answers, and knows when to stop.**

State one idea, claim, or argument. Thinking Sharpener asks one question at a time and scores how well your reasoning holds up on seven tests drawn from philosophy, science, ethics and decision-making. When more questions would add little, it stops and gives a verdict on how sound your reasoning is. You leave with a sharper claim, the assumptions it rests on, and the questions it still has to answer.

**[Try it live →](https://juktabasu.github.io/Thinking-Sharpener/)** (bring your own Anthropic API key; it stays in your browser)

![Thinking Sharpener start screen](docs/screenshot.png)

## Why I built it

Most AI tools hand you an answer. That works for facts and fails for judgment. When I'm weighing a strategy call, a pricing argument, or a career decision, the answer itself matters less than whether my reasoning would hold up under questions. Thinking Sharpener flips the usual pattern: the model is told never to answer, only to question, and to score the person's thinking rather than produce its own.

## How it works

| Step | What happens |
|---|---|
| 1. State a claim | e.g. *"Teams that write six-page memos make better decisions than teams that use slide decks."* |
| 2. Pick a mode | **Clarify** (make it precise) · **Strengthen** (find its best case) · **Test** (pressure-test it) · **Explore** (widen the view) · **Decide** (reach a call) |
| 3. Answer one question at a time | The coach moves through the Socratic arc: **Define → Examine → Refute → Admit → Rebuild**. Each question is a named move from a 60-move library, e.g. *Pre-mortem · after Gary Klein*, chosen to fit your claim type (factual, causal, prediction, ethical, decision, conceptual, personal). |
| 4. Talk it through | Type, or press the mic (or **Ctrl+M**) and explain your reasoning out loud; the words stream into the box as you speak. Optional **Read questions aloud** speaks each question. Free: it uses the browser's built-in speech services (Chrome, Edge, Safari). |
| 5. Watch the ledger | Live score out of 35, the claim type, the **value of pushing further**, open and settled challenges, every version of your claim, and assumptions as they surface |
| 6. Get a verdict | When further questions have low value (or you press **Give me a verdict**), the coach judges the soundness of your reasoning as you argued it: sound, sound with caveats, not yet sound, or unsound, with the tests passed and failed, the conditions it holds under, and its strongest version in your words. **Push further anyway** resumes questioning. |
| 7. Wrap up | Verdict plus a scorecard with a one-line reason per test, the challenges examined, open weaknesses, and questions to take away. Copy it or save it as Markdown. |

### The seven tests (0–5 each, 35 total)

| Test | Draws on | Question it asks of your thinking |
|---|---|---|
| Clarity | Socrates · Confucius · Peirce & James · Toulmin | Are your terms, scope and strength pinned down so others could tell what counts for or against it? |
| Reasoning | Aristotle · Toulmin · Nyāya · Minto · Hume | Do your reasons lead to the claim through an explicit link, free of contradiction and fallacy? |
| Evidence & calibration | Hume · Kahneman & Tversky · Tetlock · Bradford Hill · Sagan | Is your confidence proportioned to the evidence, anchored on base rates where they apply? |
| Testability | Popper · Peirce · Platt · CFAR crux · Rawls | Have you said what observation, outcome or case would change your mind? |
| The other side | Mill · Rapoport & Dennett · Caplan · Hegel · Nāgārjuna | Can you state the strongest opposing view so its holders would accept it, and answer it? |
| Assumptions | Confucius · Argyris · Chesterton · Kahneman · Stanovich | Have you surfaced the load-bearing assumptions, including your own stake? |
| Consequences | Bentham & Mill · Kant · Rawls & Scanlon · Aristotle · Klein · Bezos | Have you traced what follows, for whom, beyond step one, in the worst case, and against alternatives? |

Score bands: **Opinion** (1–11) → **Argument** (12–19) → **Examined claim** (20–27) → **Defensible position** (28–35). Ethical claims must be tested under at least two ethical frameworks (outcomes, duty and rights, fairness, character and care) before Consequences can score above 3. The research behind the tests, moves and claim types is in [docs/research/THINKING_FRAMEWORKS.md](docs/research/THINKING_FRAMEWORKS.md).

### Decision frames from *Algorithms to Live By*

Decisions and predictions also get a **decision shape** from Brian Christian & Tom Griffiths' *Algorithms to Live By* (2016): optimal stopping, explore/exploit, scheduling, prediction (Bayes), game theory, relaxation, retry/back off, or overload. The ledger shows it ("Decision shape: Explore / exploit · ch. 2") and you can change it. Each shape adds the book's frames to the coach's questions, such as *Look, then leap · after Christian & Griffiths, ch. 1*, and these always ask for your numbers, never supply them. At the verdict, an **algorithmic check** applies the matching rule (the 37% rule, Laplace's rule, earliest-due-date scheduling and others) to the numbers you typed. The model only copies your numbers and the words they came from. The page checks those words against what you actually wrote, discards anything it can't find, does the arithmetic itself, and says plainly when a rule's assumptions don't fit your situation. The design and sources are in [docs/research/ALGORITHMS_TO_LIVE_BY.md](docs/research/ALGORITHMS_TO_LIVE_BY.md).

### When it stops pushing back

- **Challenge ledger.** Every question raises a named challenge. A challenge gets one follow-up at most, then it is settled or parked. A settled challenge is not raised again unless you add something new. The page enforces these rules itself, not just the prompt.
- **Pushback optimizer.** After each answer, a small deterministic function, `pushbackValue()`, weighs the expected gain of one more question against its cost: net = Σ weight × headroom × chance × recent momentum − cost. Weights depend on your claim type and mode. Chance falls each time a push on a test changes nothing. Cost rises with fatigue and session length.
- **Verdict.** The coach gives a verdict after two low readings in a row, when every priority test is at 4+ with nothing open, at 14 answers, or when you ask. It never gives one before 3 answers unless you ask. The ledger shows the value and the reasons behind it. See [docs/DESIGN.md](docs/DESIGN.md) §11–14 for the formula, the constants and a simulation.

## Built with AI

| | |
|---|---|
| **Models** | `claude-sonnet-5-5` (default), `claude-haiku-5-5` ("Faster replies") |
| **Architecture** | One static HTML file with no build step and no backend. Calls the Anthropic Messages API directly from the browser. |
| **State** | Session saved in `localStorage`, so you can close the tab and resume. |
| **Prompting** | Every turn returns compact, flat JSON: claim type, stage, move id, question, the challenge raised and status updates, seven scores, current claim, new assumption. Verdict and summary are separate calls. Each prompt lists only the 10–16 moves that fit the claim (and its decision shape), so it stays small enough for a free model. See [docs/DESIGN.md](docs/DESIGN.md). |
| **Tests** | `node --test tests/*.test.mjs` runs the optimizer, challenge-ledger, decision-shape and algorithmic-check unit tests against the code in `index.html`. |
| **Built with** | Prototyped as a Claude artifact, then moved to this repo with Claude Code. |

## Run it yourself

```bash
git clone https://github.com/Juktabasu/Thinking-Sharpener.git
cd Thinking-Sharpener
python3 -m http.server 8000   # then open http://localhost:8000
```

Click **API key**, paste a key from [console.anthropic.com](https://console.anthropic.com), and start a session. Tuning lives in the `CONFIG` block at the top of the script: models, effort, when to suggest wrapping up, and `CONFIG.optimizer` for when to stop questioning.

## Limits

- **Your key, your cost.** A session makes one API call per answer, one per verdict, and one or two at wrap-up. In simulated sessions the verdict came after 5–7 answers; there is a hard stop at 14.
- **The key sits in browser storage.** That's fine for personal use. A public deployment should put the key behind a server proxy (`CONFIG.proxyUrl`).
- **Voice needs Chrome, Edge or Safari.** Dictation uses the browser's Web Speech API, which sends audio to the browser maker (Google, Microsoft or Apple) for transcription. Firefox has no dictation yet; you can still type.
- **This is a practice tool, not advice.** Scores come from the model's judgment and can vary between runs.

## License

[MIT](LICENSE) © 2026 Jukta Basu Mallik
