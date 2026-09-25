// Removes the currently registered webhook (useful when switching back to
// local polling/testing, or decommissioning the bot).
//
// Usage: TELEGRAM_BOT_TOKEN=xxx node scripts/delete-webhook.js

import { deleteWebhook } from "../lib/telegram.js";

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.error("Missing TELEGRAM_BOT_TOKEN env var.");
  process.exit(1);
}

try {
  await deleteWebhook(token);
  console.log("Webhook deleted.");
} catch (err) {
  console.error("Failed to delete webhook:", err.message);
  process.exit(1);
}
