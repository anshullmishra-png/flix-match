# Telegram Note-to-Post Bot

Meera sends a raw note as a text message to a Telegram bot. The bot sends the
note to Gemini, along with instructions on how she writes, and replies in the
same chat with a ready-to-publish draft post.

Runs as a single Vercel serverless function — no server to manage, no
database, no dependencies.

## How it works

1. Telegram calls `POST /api/webhook` on every message sent to the bot.
2. [`api/webhook.js`](api/webhook.js) checks the request is genuinely from
   Telegram, reads [`voice/instructions.md`](voice/instructions.md), and
   sends it plus the note to Gemini.
3. Gemini's draft is sent back to the same chat via the Telegram Bot API.

## Setup

### 1. Create the Telegram bot

1. Message [@BotFather](https://t.me/BotFather) on Telegram.
2. Send `/newbot` and follow the prompts to name it.
3. Save the bot token it gives you — this is `TELEGRAM_BOT_TOKEN`.

### 2. Get a Gemini API key

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and create an
   API key — this is `GEMINI_API_KEY`.

### 3. Fill in Meera's voice

Edit [`voice/instructions.md`](voice/instructions.md) and replace the
placeholder with a real description of how she writes (tone, rhythm,
formatting habits, a few example posts, etc). The bot reads this file fresh
on every message, so it can be updated any time by editing and redeploying.

### 4. Deploy to Vercel

From inside this `telegram-note-bot/` folder:

```bash
npm install -g vercel   # if you don't already have it
vercel
```

Follow the prompts to link/create a Vercel project. Then in the Vercel
dashboard for that project, go to **Settings → Environment Variables** and
add:

| Variable | Required | Notes |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | yes | from BotFather |
| `GEMINI_API_KEY` | yes | from AI Studio |
| `TELEGRAM_WEBHOOK_SECRET` | recommended | any random string you make up, e.g. `openssl rand -hex 24` |
| `TELEGRAM_ALLOWED_CHAT_ID` | recommended | Meera's chat id — see below. Without this, anyone who finds the bot on Telegram can message it and get replies. |
| `GEMINI_MODEL` | no | defaults to `gemini-2.5-flash` |

Redeploy after adding env vars (`vercel --prod`), since they're only picked
up on new deployments.

### 5. Register the webhook

Telegram needs to be told to call your deployed URL. From this folder, with
the same env vars available locally:

```bash
TELEGRAM_BOT_TOKEN=xxx TELEGRAM_WEBHOOK_SECRET=yyy \
  node scripts/set-webhook.js https://your-project.vercel.app
```

Verify it took effect:

```bash
TELEGRAM_BOT_TOKEN=xxx node scripts/webhook-info.js
```

### 6. Find Meera's chat id (for `TELEGRAM_ALLOWED_CHAT_ID`)

1. Have Meera send any message to the bot (e.g. `/start`) once the webhook is
   live.
2. Run `TELEGRAM_BOT_TOKEN=xxx node scripts/webhook-info.js` — errors there
   won't show the chat id though. Easiest path: check your Vercel function
   logs (**Vercel dashboard → project → Logs**) right after she messages the
   bot; the incoming `message.chat.id` is in the logged update, or add
   `TELEGRAM_ALLOWED_CHAT_ID` after confirming it from the log of the first
   unrestricted message.
3. Set `TELEGRAM_ALLOWED_CHAT_ID` in Vercel to that value and redeploy.

### 7. Test it

Message the bot with a short, messy note. It should reply with a polished
draft in a few seconds.

## Local development

```bash
vercel dev
```

Then use a tool like [ngrok](https://ngrok.com) to expose it publicly and
point `set-webhook.js` at the ngrok URL, since Telegram needs a public HTTPS
endpoint (localhost won't work).

## Project structure

```
api/webhook.js       Telegram webhook handler (the entry point)
lib/telegram.js       Thin wrapper around the Telegram Bot API
lib/gemini.js          Thin wrapper around the Gemini API
voice/instructions.md   Meera's writing style — edit this, not the code
scripts/                One-off scripts for managing the webhook registration
```
