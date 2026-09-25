// Prints Telegram's current webhook status for this bot — useful for
// confirming registration worked, or debugging delivery errors.
//
// Usage: TELEGRAM_BOT_TOKEN=xxx node scripts/webhook-info.js

import { getWebhookInfo } from "../lib/telegram.js";

const token = process.env.TELEGRAM_BOT_TOKEN;

if (!token) {
  console.error("Missing TELEGRAM_BOT_TOKEN env var.");
  process.exit(1);
}

try {
  const info = await getWebhookInfo(token);
  console.log(JSON.stringify(info, null, 2));
} catch (err) {
  console.error("Failed to fetch webhook info:", err.message);
  process.exit(1);
}
