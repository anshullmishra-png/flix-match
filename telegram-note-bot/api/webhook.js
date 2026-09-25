import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sendMessage, sendChatAction } from "../lib/telegram.js";
import { generateDraft } from "../lib/gemini.js";

function loadVoiceInstructions() {
  try {
    return readFileSync(join(process.cwd(), "voice", "instructions.md"), "utf8");
  } catch {
    return "";
  }
}

export default async function handler(req, res) {
  // Simple health check so visiting the URL in a browser doesn't error out.
  if (req.method !== "POST") {
    res.status(200).json({ ok: true, service: "telegram-note-bot" });
    return;
  }

  const {
    TELEGRAM_BOT_TOKEN,
    TELEGRAM_WEBHOOK_SECRET,
    TELEGRAM_ALLOWED_CHAT_ID,
    GEMINI_API_KEY,
    GEMINI_MODEL,
  } = process.env;

  if (!TELEGRAM_BOT_TOKEN || !GEMINI_API_KEY) {
    console.error("Missing TELEGRAM_BOT_TOKEN or GEMINI_API_KEY env vars.");
    res.status(500).json({ ok: false, error: "Server misconfigured" });
    return;
  }

  // Verify the request actually came from Telegram, if a secret is configured.
  if (TELEGRAM_WEBHOOK_SECRET) {
    const headerSecret = req.headers["x-telegram-bot-api-secret-token"];
    if (headerSecret !== TELEGRAM_WEBHOOK_SECRET) {
      res.status(401).json({ ok: false, error: "Invalid secret token" });
      return;
    }
  }

  // Note: we do all the work below BEFORE responding to Telegram. Vercel can
  // freeze/terminate the function as soon as a response is sent, so any
  // "fire and forget" work after res.json() is not reliably completed.
  const update = req.body || {};
  const message = update.message;

  if (!message || typeof message.text !== "string" || !message.text.trim()) {
    // Not a plain text message (photo, sticker, edited message, etc.) — ignore.
    res.status(200).json({ ok: true });
    return;
  }

  const chatId = message.chat.id;
  const note = message.text.trim();

  if (TELEGRAM_ALLOWED_CHAT_ID && String(chatId) !== String(TELEGRAM_ALLOWED_CHAT_ID)) {
    console.warn(`Ignored message from unauthorized chat id: ${chatId}`);
    res.status(200).json({ ok: true });
    return;
  }

  if (note.startsWith("/start")) {
    await sendMessage(
      TELEGRAM_BOT_TOKEN,
      chatId,
      "Send me a note and I'll turn it into a draft post."
    ).catch((err) => console.error("Failed to send /start reply:", err));
    res.status(200).json({ ok: true });
    return;
  }

  try {
    await sendChatAction(TELEGRAM_BOT_TOKEN, chatId, "typing").catch(() => {});

    const voiceInstructions = loadVoiceInstructions();
    const draft = await generateDraft({
      note,
      voiceInstructions,
      apiKey: GEMINI_API_KEY,
      model: GEMINI_MODEL,
    });

    await sendMessage(TELEGRAM_BOT_TOKEN, chatId, draft);
  } catch (err) {
    console.error("Failed to generate/send draft:", err);
    await sendMessage(
      TELEGRAM_BOT_TOKEN,
      chatId,
      "Sorry, something went wrong turning that into a draft. Please try again in a moment."
    ).catch((sendErr) => console.error("Failed to send error message:", sendErr));
  }

  res.status(200).json({ ok: true });
}
