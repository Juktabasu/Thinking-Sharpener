# Thinking Sharpener

**A Socratic thinking coach built on Claude. It asks, it never answers.**

State one idea, claim, or argument. Thinking Sharpener asks one question at a time and scores how well your reasoning holds up against six tests from the history of philosophy. You leave with a sharper claim, the assumptions it rests on, and the questions it still has to answer.

**[Try it live →](https://juktabasu.github.io/Thinking-Sharpener/)** (bring your own Anthropic API key; it stays in your browser)

![Thinking Sharpener start screen](docs/screenshot.png)

## Why I built it

Most AI tools hand you an answer. That works for facts and fails for judgment. When I'm weighing a strategy call, a pricing argument, or a career decision, the answer itself matters less than whether my reasoning would hold up under questions. Thinking Sharpener flips the usual pattern: the model is told never to answer, only to question, and to score the person's thinking rather than produce its own.

## How it works

| Step | What happens |
|---|---|
| 1. State a claim | e.g. *"Teams that write six-page memos make better decisions than teams that use slide decks."* |
| 2. Pick a mode | **Clarify** (make it precise) · **Strengthen** (find its best case) · **Test** (pressure-test it) · **Explore** (widen the view) · **Decide** (reach a call) |
| 3. Answer one question at a time | The coach moves through the Socratic arc: **Define → Examine → Refute → Admit → Rebuild** |
| 4. Talk it through | Type, or press the mic (or **Ctrl+M**) and explain your reasoning out loud; the words stream into the box as you speak. Optional **Read questions aloud** speaks each question. Free: it uses the browser's built-in speech services (Chrome, Edge, Safari). |
| 5. Watch the ledger | Live score out of 30, every version of your claim, and assumptions as they surface |
| 6. Wrap up | Scorecard with a one-line reason per test, open weaknesses, and questions to take away. Copy it or save it as Markdown. |

### The six tests (0–5 each, 30 total)

| Test | After | Question it asks of your thinking |
|---|---|---|
| Definition | Socrates | Are key terms defined so real cases fit and counterexamples are excluded? |
| Consistency | Aristotle | Does the claim avoid contradicting itself or your other stated beliefs? |
| Evidence | Hume | Is your confidence proportioned to the reasons you actually gave? |
| Falsifiability | Popper | Have you said what outcome would prove the claim wrong? |
| The other side | Mill | Can you state the strongest opposing view in a form its holders would accept? |
| Self-knowledge | Socrates & Confucius | Do you separate what you know from what you assume? |

Score bands: **Opinion** (1–9) → **Argument** (10–16) → **Examined claim** (17–23) → **Defensible position** (24–30).

## Built with AI

| | |
|---|---|
| **Models** | `claude-sonnet-5-5` (default), `claude-haiku-5-5` ("Faster replies") |
| **Architecture** | One static HTML file with no build step and no backend. Calls the Anthropic Messages API directly from the browser. |
| **State** | Session saved in `localStorage`, so you can close the tab and resume. |
| **Prompting** | Every turn returns strict JSON: stage, philosopher's move, question, six scores, current claim, new assumption. See [docs/DESIGN.md](docs/DESIGN.md) for the prompt design and the trade-offs. |
| **Built with** | Prototyped as a Claude artifact, then moved to this repo with Claude Code. |

## Run it yourself

```bash
git clone https://github.com/Juktabasu/Thinking-Sharpener.git
cd Thinking-Sharpener
python3 -m http.server 8000   # then open http://localhost:8000
```

Click **API key**, paste a key from [console.anthropic.com](https://console.anthropic.com), and start a session. Tuning lives in the `CONFIG` block at the top of the script: models, effort, and when to suggest wrapping up.

## Limits

- **Your key, your cost.** A session makes one API call per answer, plus one to score at the end. The coach suggests wrapping up after 10 answers.
- **The key sits in browser storage.** That's fine for personal use. A public deployment should put the key behind a server proxy (`CONFIG.proxyUrl`).
- **Voice needs Chrome, Edge or Safari.** Dictation uses the browser's Web Speech API, which sends audio to the browser maker (Google, Microsoft or Apple) for transcription. Firefox has no dictation yet; you can still type.
- **This is a practice tool, not advice.** Scores come from the model's judgment and can vary between runs.

## License

[MIT](LICENSE) © 2026 Jukta Basu Mallik
