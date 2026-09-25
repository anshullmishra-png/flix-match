const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-flash-lite-latest";

const TASK_PROMPT = `You are helping turn a short, informal note into a ready-to-publish draft post.

You will be given:
1. Voice instructions describing how the author writes.
2. A raw note she just sent, which may be messy, unpunctuated, or stream-of-consciousness.

Rewrite the note as a polished draft post that sounds like it was written by her, following the voice instructions as closely as possible. Keep her original ideas, opinions, and facts intact — do not add claims she didn't make. Do not invent statistics, quotes, or details that weren't in the note.

Reply with ONLY the finished draft post text. No preamble, no explanation, no markdown code fences, no "Here's your draft" — just the post itself, ready to copy and paste.`;

export async function generateDraft({ note, voiceInstructions, apiKey, model }) {
  const modelName = model || DEFAULT_MODEL;
  const url = `${API_BASE}/${modelName}:generateContent?key=${apiKey}`;

  const systemInstructionText = voiceInstructions?.trim()
    ? `${TASK_PROMPT}\n\n--- VOICE INSTRUCTIONS ---\n${voiceInstructions.trim()}`
    : TASK_PROMPT;

  const body = {
    systemInstruction: {
      parts: [{ text: systemInstructionText }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: note }],
      },
    ],
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (!res.ok) {
    const message = data?.error?.message || res.statusText;
    throw new Error(`Gemini API error: ${message}`);
  }

  const draft = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();

  if (!draft) {
    const finishReason = data?.candidates?.[0]?.finishReason;
    throw new Error(`Gemini returned no draft text (finishReason: ${finishReason || "unknown"})`);
  }

  return draft;
}
