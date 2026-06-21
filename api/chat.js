// api/chat.js
// Vercel Serverless Function. Единственное место, где используется API-ключ Gemini —
// он лежит в переменной окружения GEMINI_API_KEY и никогда не отправляется в браузер.

const { SCHOOL_DATA } = require("./school-data");
const { buildSystemPrompt } = require("./prompts");

// Если эта модель недоступна на вашем ключе — замените на "gemini-2.0-flash" или "gemini-3.5-flash"
const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const MAX_HISTORY = 10; // сколько последних сообщений отправляем модели (экономия токенов)
const MAX_MESSAGE_LENGTH = 2000; // защита от случайно огромных сообщений

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Метод не поддерживается" });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error:
        "API-ключ не настроен на сервере. Добавьте GEMINI_API_KEY в Settings → Environment Variables в Vercel.",
    });
    return;
  }

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: "Нет сообщений для отправки" });
    return;
  }

  // Берём только последние сообщения и режем длину каждого — дёшево и безопасно
  const trimmed = messages.slice(-MAX_HISTORY);
  const contents = trimmed
    .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content.slice(0, MAX_MESSAGE_LENGTH) }],
    }));

  if (contents.length === 0) {
    res.status(400).json({ error: "Сообщение пустое" });
    return;
  }

  const requestBody = {
    system_instruction: {
      parts: [{ text: buildSystemPrompt(SCHOOL_DATA) }],
    },
    contents,
    generationConfig: {
      maxOutputTokens: 500,
      temperature: 0.3,
    },
  };

  try {
    const geminiResponse = await fetch(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(requestBody),
    });

    if (!geminiResponse.ok) {
      const errText = await geminiResponse.text();
      console.error("Gemini API error:", geminiResponse.status, errText);
      res.status(502).json({ error: "Ошибка при обращении к AI. Попробуйте позже." });
      return;
    }

    const data = await geminiResponse.json();
    const candidate = data?.candidates?.[0];
    const reply =
      candidate?.content?.parts?.map((p) => p.text || "").join("").trim() ||
      (candidate?.finishReason === "SAFETY"
        ? "Я не могу ответить на этот вопрос. Спросите что-нибудь о курсах, ценах или записи в Codify 🙂"
        : "Извините, не получилось сформулировать ответ. Попробуйте переформулировать вопрос.");

    res.status(200).json({ reply });
  } catch (err) {
    console.error("Server error:", err);
    res.status(500).json({ error: "Внутренняя ошибка сервера. Попробуйте позже." });
  }
};
