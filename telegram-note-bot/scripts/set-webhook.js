// Registers your Vercel deployment URL as the Telegram bot's webhook.
//
// Usage:
//   TELEGRAM_BOT_TOKEN=xxx TELEGRAM_WEBHOOK_SECRET=yyy \
//     node scripts/set-webhook.js https://your-project.vercel.app
//
// (Or export the env vars first, then just run the script with the URL.)

import { setWebhook } from "../lib/telegram.js";

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const baseUrl = process.argv[2] || process.env.WEBHOOK_BASE_URL;

if (!token) {
  console.error("Missing TELEGRAM_BOT_TOKEN env var.");
  process.exit(1);
}

if (!baseUrl) {
  console.error(
    "Usage: node scripts/set-webhook.js https://your-project.vercel.app"
  );
  process.exit(1);
}

const url = `${baseUrl.replace(/\/+$/, "")}/api/webhook`;

try {
  const result = await setWebhook(token, url, secret);
  console.log("Webhook set:", result);
  console.log("URL:", url);
  if (!secret) {
    console.warn(
      "Warning: TELEGRAM_WEBHOOK_SECRET was not set. Anyone who finds your webhook URL could send fake updates. Consider setting one and re-running this script."
    );
  }
} catch (err) {
  console.error("Failed to set webhook:", err.message);
  process.exit(1);
}
