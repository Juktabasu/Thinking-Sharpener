# Deploying the free proxy

This sets up the small server ("proxy") that lets anyone use Thinking Sharpener without their own API key, at no cost to you or them. The proxy runs on Cloudflare's free Workers plan. It sends the coaching prompts to Google Gemini's free tier, and it sends voice recordings to Cloudflare's free Whisper speech-to-text when a browser has no built-in dictation. Your Gemini key stays on Cloudflare as an encrypted secret and never reaches the browser.

The code is in [`worker/`](../worker). The background research is in [`research/VOICE_AND_BACKEND.md`](research/VOICE_AND_BACKEND.md).

Allow about 30 minutes the first time. You need a computer with a terminal.

---

## 1. Install Node.js

Install Node.js 20 or later from <https://nodejs.org> (the "LTS" button). To check that it worked, open a terminal and run:

```bash
node --version
```

It should print `v20…` or higher.

## 2. Get a Gemini API key and check your real limits

1. Go to <https://aistudio.google.com/apikey> and sign in with a Google account.
2. Choose **Create API key**. If it asks for a project, create a new one.
3. **Do not turn on billing for this project.** A project with billing turned on is on the paid tier and is charged for every call. Leave billing off and the key stays free.
4. Copy the key and keep it somewhere private for step 5. Never paste it into `index.html`, `wrangler.toml` or a chat.
5. **Check your real free limits.** In AI Studio, open the usage or rate-limit page for that project. Find the requests-per-day (RPD) figures for `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite`. Google sets these per project and changes them without notice. Recent readings were about 500 a day for each model, but trust what your own page shows.
   - If the combined figure differs from about 1,000, open `worker/wrangler.toml` and set `chat_global_per_day` (in the `LIMITS` line) to about 95% of the combined number. For example, if each model allows 250 a day, use `475`.
   - If either model name is missing from AI Studio (Google renames models from time to time), put the current free Flash-Lite model names in the `MODELS` line, in order of preference.

## 3. Create a Cloudflare account

Sign up at <https://dash.cloudflare.com/sign-up>. The **Free** plan is enough, and no card is needed. You do not need a domain name.

## 4. Install the proxy's tools and log in

In a terminal:

```bash
cd path/to/thinking-sharpener/worker
npm install
npx wrangler login
```

`npm install` downloads Cloudflare's deploy tool (Wrangler) into this folder. `wrangler login` opens a browser window; choose **Allow**.

## 5. Store the Gemini key as a secret

```bash
npx wrangler secret put GEMINI_API_KEY
```

Paste the key when it asks, then press Enter. Cloudflare stores it encrypted, and nobody can read it back, including you. The first time, Wrangler may ask whether to create the Worker; answer yes. To change the key later, run the same command again.

## 6. Deploy

```bash
npx wrangler deploy
```

The first deploy may ask you to choose a `workers.dev` subdomain; pick any name. At the end it prints the proxy's address, for example:

```
https://thinking-sharpener-proxy.your-name.workers.dev
```

Copy that address. Below it is called `<url>`.

**Check that it is alive:** open `<url>/health` in a browser. You should see something like:

```json
{"ok":true,"models":["gemini-3.5-flash-lite","gemini-3.1-flash-lite"],"stt":true,"stt_model":"@cf/openai/whisper-large-v3-turbo","turnstile":false,"gemini_key_set":true}
```

If `gemini_key_set` is `false`, repeat step 5 and then deploy again.

**Optional test of a real call** (replace `<url>`):

```bash
curl -s -X POST "<url>/chat" \
  -H "Origin: https://juktabasu.github.io" -H "content-type: application/json" \
  -d '{"prompt":"[thinking-sharpener/v2]\nReply with only this JSON object: {\"ok\":true}","fast":true,"maxTokens":300}'
```

Expected: `{"text":"{\"ok\":true}","model":"gemini-3.5-flash-lite"}`. Without the `Origin` line you get a `bad_origin` error, which is correct.

## 7. Point the app at the proxy

In `index.html`, in the `CONFIG` block near the top of the script, set:

```js
proxyUrl: "<url>/chat",
transcribeUrl: "<url>/transcribe",
```

For example `proxyUrl: "https://thinking-sharpener-proxy.your-name.workers.dev/chat"`. Commit and push to GitHub Pages. Visitors will no longer be asked for a key.

## 8. Tell users about privacy (required before launch)

On Gemini's **free tier, Google may use what users type to improve its products, and human reviewers may read it.** (In the EEA, Switzerland and the UK the paid-tier data terms apply instead.) Gemini's terms also require users to be **18 or older**. The app's privacy note must say this plainly, for example:

> Your messages are processed by Google Gemini's free tier. Google may use them to improve its products, and human reviewers may read them. Don't include personal or sensitive information. For ages 18 and over.

If you use the voice fallback, recordings from browsers without built-in dictation go to Cloudflare Workers AI for transcription. Cloudflare does not train on them. The proxy itself stores no prompts, transcripts or audio, and it does not log them.

## 9. Watch usage

- **Live log:** in the `worker` folder run `npx wrangler tail`. Each request shows one line with the route, status, model and timing. Prompt text is never logged. Lines with `"upstream":429` mean Gemini's quota is running out.
- **Cloudflare dashboard:** Workers & Pages → `thinking-sharpener-proxy` → **Metrics** and **Logs** show requests per day and errors. **AI** → Workers AI shows how much of the free daily speech-to-text allowance (10,000 "neurons", about 200 minutes of audio) is used.
- **Google AI Studio:** the usage page shows calls per model per day. Check it weekly at first.

What the limits do (all in the `LIMITS` line of `wrangler.toml`; days reset at midnight Pacific):

| Limit | Default | What users see when it trips |
|---|---|---|
| Coaching calls per person (IP address) per minute | 6 | "You're going fast. Wait a minute." |
| Coaching calls per person per day | 60 (about 5 sessions) | "You've reached today's limit…" |
| Coaching calls for everyone per day | 950 | "The free allowance for today is used up…" |
| Speech-to-text clips per person per day | 20 | the same kind of message |
| Speech-to-text clips for everyone per day | 300 | the same kind of message |
| Longest prompt | 60,000 characters | an error |
| Largest audio clip | 10 MB (about 5 minutes) | an error |

After changing `wrangler.toml`, run `npx wrangler deploy` again.

Cloudflare's free plan never bills you: if a free allowance runs out, requests fail until the next day. The same is true of Gemini as long as billing stays **off** on the AI Studio project.

## 10. Optional: turn on the Turnstile bot check

Do this only if `wrangler tail` shows abuse, such as one source using up the daily allowance. It also needs a small change in `index.html`.

1. In the Cloudflare dashboard, open **Turnstile** → **Add widget**. Hostname: `juktabasu.github.io` (add `localhost` for testing). Mode: **Managed** or **Invisible**. Copy the **site key** (public) and the **secret key**.
2. In the `worker` folder:
   ```bash
   npx wrangler secret put TURNSTILE_SECRET      # paste the secret key
   ```
   From now on, `/chat` and `/transcribe` refuse requests without a valid session (`401 challenge_required`).
3. In `index.html` (a developer task): load `https://challenges.cloudflare.com/turnstile/v0/api.js`, render the widget with the site key, send its token to `POST <url>/session` as `{"token":"…"}`, and add the returned `session` value to every later request as the header `X-Session: <session>`. A session lasts 2 hours.

To turn it off again: `npx wrangler secret delete TURNSTILE_SECRET`.

## 11. Optional: app-store builds

If you wrap the app with Capacitor, add `capacitor://localhost,https://localhost` to `ALLOWED_ORIGINS` in `wrangler.toml` and deploy again. Set the store age rating to 18+ to match Gemini's terms.

---

## For developers

- Run the tests (no install needed): `cd worker && node --test`.
- Run the proxy locally: copy `worker/.dev.vars.example` to `worker/.dev.vars`, put a key in it, then `npm run dev`. It serves on `http://localhost:8787`, and `localhost` pages are allowed by default. Remove the `localhost` entries from `ALLOWED_ORIGINS` if you don't want them in production.
- The client contract (paths, request and response bodies, error codes) is described at the top of `worker/src/index.js`.
