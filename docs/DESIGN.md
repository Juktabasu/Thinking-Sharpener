# Design notes

How Thinking Sharpener gets a language model to act as a Socratic coach rather than an answer engine, and the trade-offs behind each choice.

## 1. The core constraint: the model must not answer

LLMs are tuned to help, and for them "helping" usually means answering. A Socratic coach that slips in its own opinion is just a chatbot. The turn prompt therefore leads with hard rules:

- Never give an opinion, verdict, fact, example, or argument. Never rewrite the person's argument. Only ask.
- Exactly **one** question, **under 35 words**, with no compound questions.
- If the person asks the coach to decide for them, decline in a few words and hand the thinking back as a question.

The word cap and the one-question rule exist because models tend to stack several questions in one turn. That reads like an interrogation and lets the person pick the easiest question and skip the hard one.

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

## 3. Each question has a named source

Every turn returns a `move` and a `who`, for example *"Falsification · after Popper."* This does three things:

1. It forces the model to pick a deliberate technique instead of a generic follow-up.
2. It teaches the person the toolkit, so they can run these moves on themselves later.
3. It makes the coach's reasoning visible and open to challenge.

## 4. Scoring every turn, not only at the end

Six lenses are scored 0–5 on every turn, against the *current* state of the person's thinking. Three rules keep the scores honest:

- **0 means "not yet examined,"** which is different from **1, "absent or contradicted."** Without that split, a fresh claim looks like a failure.
- **Be strict:** an unexamined first claim usually scores 0–2.
- **Scores can go down** when an answer exposes a problem. A score that only rises becomes flattery.

## 5. Strict JSON, parsed defensively

Every reply is a single JSON object (stage, move, who, reflect, question, paths, assumption, claim_now, scores). The client:

- parses it directly, and if that fails, takes the outermost `{…}` span;
- clamps every score to 0–5 and checks `stage` against the known list;
- deduplicates assumptions case-insensitively;
- checks `stop_reason` before reading content, so a refusal or a truncated reply shows a retry button instead of breaking the page.

## 6. Keeping the person's ideas theirs

`claim_now` and the end-of-session summary must be built **only from words and ideas the person stated.** That rule keeps the tool honest: the improved claim at the end is the person's own work, not the model's.

## 7. Safety valve

If the person shares personal distress, the coach stops examining, acknowledges it kindly, and asks whether they have someone they trust to talk to. A thinking tool should not cross-examine someone who is struggling.

## 8. Deployment trade-offs

| Option | Chosen? | Why |
|---|---|---|
| Single static HTML file | ✅ | No build, no backend, free on GitHub Pages, and easy to read end to end. |
| Visitor's own API key in the browser | ✅ (default) | No server to run and no shared bill. The cost: the key sits in `localStorage`, so this suits personal use. |
| Server proxy (`CONFIG.proxyUrl`) | Supported | The right choice for a public deployment, since the key stays server-side. |
| Same file runs inside a Claude artifact | ✅ | When `window.claude` exists, it uses the artifact's built-in model access. That is how the prototype started. |

## 9. Voice

A Socratic examination is a long back-and-forth, and typing every answer is the bottleneck: people explain their rationale far more fully when they can say it. So both text boxes have a mic.

- **Why the Web Speech API.** It is built into Chrome, Edge and Safari, costs nothing for the owner or the visitor, and needs no key or server. Paid speech APIs would break the "one static file, no backend" design.
- **How it streams.** `continuous` and `interimResults` are on. Interim words show live in a muted line under the box; each finished phrase is inserted at the cursor (or where the person last typed or clicked), with spacing and a capital at sentence starts. Nothing the person typed is overwritten.
- **Long answers.** Browsers end recognition after a silence or about a minute. Unless the person pressed stop, the page restarts it straight away. It stops for good on permission or device errors (`not-allowed`, `service-not-allowed`, `audio-capture`, `network`), after four instant failures in a row, after 2 minutes of silence, and at a soft cap of 10 minutes. All of these are in `CONFIG`.
- **Sending.** Send or Enter while the mic is on stops it, keeps the words still in progress, then sends. Leaving the page or the view also stops it.
- **Read aloud.** An optional toggle (off by default, remembered in `localStorage`) speaks each new question with `speechSynthesis`. It never speaks while the mic is open, so the coach is not transcribed as the person.

**Limits.** Firefox has no Web Speech recognition, so the mic is shown disabled with a note. Chrome sends audio to Google, Edge to Microsoft and Safari to Apple; the start screen says so. Recognition has no punctuation in most languages, and the language follows the browser (`CONFIG.dictationLang` overrides it). Inside an embedded frame the microphone may need permission from the host page.

**Fallback plan.** Dictation goes through a small provider interface (`start`, `stop`, `abort`, with `onInterim` / `onFinal` / `onError` / `onEnd` callbacks). A second provider can record with `MediaRecorder` and post chunks to a server-side Whisper endpoint at `CONFIG.transcribeUrl` (empty for now, marked TODO in the code), without touching the rest of the page.

## What I'd do next

- **An eval set:** 20–30 claims with expected score ranges, to catch prompt regressions before shipping a change.
- **A server proxy** with rate limiting, so a public demo needs no key.
- **Session export as a shareable link,** so a person can show their reasoning to a colleague.
