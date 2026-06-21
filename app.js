// app.js — логика чат-виджета. Никаких API-ключей здесь нет:
// все запросы идут на собственный эндпоинт /api/chat, который уже на сервере
// обращается к Gemini.

(() => {
  const STORAGE_KEY = "codify_chat_history_v1";
  const MAX_STORED_MESSAGES = 30; // сколько сообщений храним в localStorage
  const MAX_HISTORY_TO_SEND = 10; // сколько последних сообщений отправляем в API
  const FALLBACK_PHONE = "+996 500 431 430";

  const WELCOME_MESSAGE =
    "Привет! Я Кодик 🤖 — бот школы Codify. Спросите меня про курсы, цены, расписание или запись на бесплатный пробный урок.";

  const QUICK_BUTTONS = [
    { label: "📅 Расписание", message: "Какое расписание занятий?" },
    { label: "💰 Цены", message: "Сколько стоят курсы?" },
    { label: "📍 Адрес", message: "Где находятся ваши филиалы?" },
    { label: "✏️ Записаться", message: "Как записаться на пробный урок?" },
  ];

  // ---- DOM ----
  const bubble = document.getElementById("chat-bubble");
  const panel = document.getElementById("chat-panel");
  const closeBtn = document.getElementById("chat-close");
  const messagesEl = document.getElementById("chat-messages");
  const quickButtonsEl = document.getElementById("quick-buttons");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("chat-input");
  const sendBtn = document.getElementById("chat-send");
  const navCta = document.getElementById("nav-cta");
  const heroCta = document.getElementById("hero-cta");

  // ---- State ----
  let messages = loadHistory();
  let isLoading = false;
  let typingEl = null;

  // ---- Init ----
  function init() {
    if (messages.length === 0) {
      messages.push({ role: "assistant", content: WELCOME_MESSAGE });
      saveHistory();
    }
    renderAllMessages();
    renderQuickButtons();

    bubble.addEventListener("click", toggleWidget);
    closeBtn.addEventListener("click", closeWidget);
    navCta.addEventListener("click", openWidget);
    heroCta.addEventListener("click", openWidget);
    form.addEventListener("submit", handleSubmit);
  }

  // ---- Widget open/close ----
  function toggleWidget() {
    if (panel.hidden) openWidget();
    else closeWidget();
  }
  function openWidget() {
    panel.hidden = false;
    bubble.classList.add("is-open");
    bubble.setAttribute("aria-expanded", "true");
    scrollToBottom();
    setTimeout(() => input.focus(), 150);
  }
  function closeWidget() {
    panel.hidden = true;
    bubble.classList.remove("is-open");
    bubble.setAttribute("aria-expanded", "false");
  }

  // ---- Rendering ----
  function renderAllMessages() {
    messagesEl.innerHTML = "";
    messages.forEach((m) => appendMessageBubble(m.role, m.content));
    scrollToBottom();
  }

  function appendMessageBubble(role, content, isError = false) {
    const bubbleEl = document.createElement("div");
    bubbleEl.className =
      "msg " + (role === "user" ? "msg-user" : "msg-bot") + (isError ? " msg-error" : "");
    bubbleEl.textContent = content;
    messagesEl.appendChild(bubbleEl);
    return bubbleEl;
  }

  function renderQuickButtons() {
    quickButtonsEl.innerHTML = "";
    QUICK_BUTTONS.forEach((qb) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-btn";
      btn.textContent = qb.label;
      btn.addEventListener("click", () => sendMessage(qb.message));
      quickButtonsEl.appendChild(btn);
    });
  }

  function hideQuickButtons() {
    quickButtonsEl.innerHTML = "";
  }

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function showTyping() {
    typingEl = document.createElement("div");
    typingEl.className = "typing-dots";
    typingEl.innerHTML = "<span></span><span></span><span></span>";
    messagesEl.appendChild(typingEl);
    scrollToBottom();
  }
  function hideTyping() {
    if (typingEl) {
      typingEl.remove();
      typingEl = null;
    }
  }

  // ---- Loading state ----
  function setLoading(state) {
    isLoading = state;
    sendBtn.disabled = state;
    input.disabled = state;
  }

  // ---- Storage ----
  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  function saveHistory() {
    try {
      const toStore = messages.slice(-MAX_STORED_MESSAGES);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // localStorage недоступен (приватный режим и т.п.) — просто не сохраняем
    }
  }

  // ---- Sending ----
  function handleSubmit(e) {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || isLoading) return;
    input.value = "";
    sendMessage(text);
  }

  async function sendMessage(text) {
    if (isLoading) return;
    hideQuickButtons();

    messages.push({ role: "user", content: text });
    appendMessageBubble("user", text);
    saveHistory();
    scrollToBottom();

    setLoading(true);
    showTyping();

    try {
      const history = messages.slice(-MAX_HISTORY_TO_SEND).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });

      const data = await response.json().catch(() => ({}));

      hideTyping();

      if (!response.ok) {
        const errText =
          (data && data.error) ||
          `Ошибка соединения. Попробуйте позже или свяжитесь с менеджером: ${FALLBACK_PHONE}.`;
        appendMessageBubble("assistant", errText, true);
        setLoading(false);
        return;
      }

      const reply = data.reply || "Извините, не получилось ответить. Попробуйте ещё раз.";
      messages.push({ role: "assistant", content: reply });
      appendMessageBubble("assistant", reply);
      saveHistory();
    } catch (err) {
      hideTyping();
      appendMessageBubble(
        "assistant",
        `Не получилось связаться с сервером. Проверьте интернет-соединение или свяжитесь с менеджером: ${FALLBACK_PHONE}.`,
        true
      );
    } finally {
      setLoading(false);
      scrollToBottom();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
