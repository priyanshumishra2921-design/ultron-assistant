const orbWrap = document.getElementById("orbWrap");
const voiceButton = document.getElementById("voiceButton");
const statusText = document.getElementById("statusText");
const conversation = document.getElementById("conversation");
const commandForm = document.getElementById("commandForm");
const commandInput = document.getElementById("commandInput");
const summaryDialog = document.getElementById("summaryDialog");
const summaryText = document.getElementById("summaryText");
const summaryButton = document.getElementById("summaryButton");
const notifyButton = document.getElementById("notifyButton");

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let listening = false;

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

function addMessage(text, sender = "ultron") {
  const message = document.createElement("article");
  message.className = `message ${sender}`;
  const label = document.createElement("span");
  label.className = "sender";
  label.textContent = sender === "user" ? "You" : "Ultron";
  const body = document.createElement("p");
  body.textContent = text;
  message.append(label, body);
  conversation.append(message);
  conversation.scrollTop = conversation.scrollHeight;
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1;
  speechSynthesis.speak(utterance);
}

function summarize(text) {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return "Add some text first.";
  const sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
  const scoreWords = ["urgent", "important", "deadline", "meeting", "tomorrow", "today", "must", "need", "action"];
  const ranked = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    let score = index === 0 ? 2 : 0;
    scoreWords.forEach(word => { if (lower.includes(word)) score += 2; });
    return { sentence, score };
  }).sort((a, b) => b.score - a.score);
  const count = Math.min(3, Math.max(1, Math.ceil(sentences.length / 3)));
  const summary = ranked.slice(0, count).map(item => item.sentence).join(" ");
  return `Summary: ${summary}`;
}

function setReminder(command) {
  const minuteMatch = command.match(/(\d+)\s*(?:minute|min|minutes|mins)\b/i);
  const secondMatch = command.match(/(\d+)\s*(?:second|seconds|secs)\b/i);
  const delay = minuteMatch ? Number(minuteMatch[1]) * 60000 : secondMatch ? Number(secondMatch[1]) * 1000 : 60000;
  const reminderText = command
    .replace(/^(?:set|create|add)\s+(?:a\s+)?reminder\s*(?:to|for|:)?\s*/i, "")
    .replace(/^remind\s+me\s+(?:to|that)?\s*/i, "")
    .replace(/\b(?:in\s+)?\d+\s*(?:minute|min|minutes|mins|second|seconds|secs)\b/i, "")
    .trim() || "Reminder";

  window.setTimeout(() => {
    const message = `Reminder: ${reminderText}`;
    addMessage(message);
    speak(message);
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Ultron reminder", { body: reminderText });
    }
  }, delay);

  const minutes = Math.round(delay / 60000);
  const seconds = Math.round(delay / 1000);
  return `Reminder set for ${minutes ? `${minutes} minute${minutes === 1 ? "" : "s"}` : `${seconds} seconds`}: ${reminderText}`;
}

function handleCommand(raw) {
  const command = raw.trim();
  if (!command) return;
  addMessage(command, "user");
  orbWrap.classList.add("thinking");
  statusText.textContent = "Processing...";

  window.setTimeout(() => {
    let reply;
    const lower = command.toLowerCase();
    if (/summarize|summarise/.test(lower) && command.length > 30) {
      const source = command.replace(/^summarize\s+(?:this\s+)?(?:text|email|message|voice note|meeting)\s*[:\-]?/i, "")
        .replace(/^summarise\s+(?:this\s+)?(?:text|email|message|voice note|meeting)\s*[:\-]?/i, "");
      reply = summarize(source || command);
    } else if (/^reminder|set (?:a )?reminder|remind me/.test(lower)) {
      reply = setReminder(command);
    } else if (/daily plan|today.*plan|plan.*today/.test(lower)) {
      reply = "Plan: 1) Review priorities. 2) Complete your most important task first. 3) Schedule focused work. 4) Leave time for movement and breaks.";
    } else if (/hello|hey ultron|hi/.test(lower)) {
      reply = "Hello. I am ready.";
    } else if (/help|what can you do/.test(lower)) {
      reply = "I can summarize pasted text, create timers and reminders, draft a daily plan, and listen for voice commands.";
    } else {
      reply = "I heard you. Paste text for a summary or say: set a reminder in 5 minutes to call Alex.";
    }
    addMessage(reply);
    speak(reply);
    orbWrap.classList.remove("thinking");
    statusText.textContent = 'Say "Hey Ultron" or tap to speak';
  }, 450);
}

commandForm.addEventListener("submit", event => {
  event.preventDefault();
  handleCommand(commandInput.value);
  commandInput.value = "";
});

summaryButton.addEventListener("click", () => {
  summaryDialog.showModal();
});

document.getElementById("runSummary").addEventListener("click", event => {
  event.preventDefault();
  const text = summaryText.value;
  if (!text.trim()) {
    summaryText.focus();
    return;
  }
  summaryDialog.close();
  handleCommand(`Summarize this text: ${text}`);
});

notifyButton.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    addMessage("Notifications are not supported in this browser.");
    return;
  }
  const permission = await Notification.requestPermission();
  addMessage(permission === "granted"
    ? "Notifications enabled."
    : "Notifications are still disabled. Reminders will appear inside Ultron while this page is open.");
});

function startListening() {
  if (!SpeechRecognition) {
    addMessage("Voice recognition is not supported in this browser. Type a command below.");
    statusText.textContent = "Voice recognition unavailable";
    return;
  }
  if (!recognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = navigator.language || "en-US";
    recognition.onstart = () => {
      listening = true;
      orbWrap.classList.add("listening");
      statusText.textContent = "Listening...";
    };
    recognition.onend = () => {
      listening = false;
      orbWrap.classList.remove("listening");
      if (orbWrap.classList.contains("thinking")) return;
      statusText.textContent = 'Say "Hey Ultron" or tap to speak';
    };
    recognition.onerror = event => {
      listening = false;
      orbWrap.classList.remove("listening");
      statusText.textContent = event.error === "not-allowed"
        ? "Microphone permission denied"
        : 'Tap the orb to try again';
    };
    recognition.onresult = event => {
      let transcript = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      statusText.textContent = transcript || "Listening...";
      if (event.results[event.results.length - 1].isFinal) {
        const cleaned = transcript.replace(/^hey\s+ultron[, ]*/i, "").trim();
        handleCommand(cleaned || transcript);
      }
    };
  }
  if (!listening) recognition.start();
}

voiceButton.addEventListener("click", startListening);
