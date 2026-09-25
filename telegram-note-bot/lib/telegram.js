const API_BASE = "https://api.telegram.org";

function apiUrl(token, method) {
  return `${API_BASE}/bot${token}/${method}`;
}

async function callTelegram(token, method, payload) {
  const res = await fetch(apiUrl(token, method), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram API error (${method}): ${data.description || res.status}`);
  }
  return data.result;
}

export async function sendMessage(token, chatId, text, options = {}) {
  return callTelegram(token, "sendMessage", {
    chat_id: chatId,
    text,
    ...options,
  });
}

export async function sendChatAction(token, chatId, action = "typing") {
  return callTelegram(token, "sendChatAction", {
    chat_id: chatId,
    action,
  });
}

export async function setWebhook(token, url, secretToken) {
  return callTelegram(token, "setWebhook", {
    url,
    secret_token: secretToken,
    allowed_updates: ["message"],
  });
}

export async function deleteWebhook(token) {
  return callTelegram(token, "deleteWebhook", {});
}

export async function getWebhookInfo(token) {
  return callTelegram(token, "getWebhookInfo", {});
}
