"use strict";

(() => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const toggle = document.getElementById("assistant-toggle");
  const panel = document.getElementById("assistant-panel");
  const close = document.getElementById("assistant-close");
  const microphone = document.getElementById("assistant-microphone");
  const status = document.getElementById("assistant-status");
  const transcriptField = document.getElementById("assistant-transcript");
  const form = document.getElementById("assistant-form");
  const error = document.getElementById("assistant-error");
  let activeRecognition = null;
  let unsupportedCommand = false;

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (!open && activeRecognition) activeRecognition.abort();
    if (open) close.focus();
    else toggle.focus();
  }
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  close.addEventListener("click", () => setOpen(false));

  if (!SpeechRecognition) {
    microphone.disabled = true;
    status.textContent = "Speech recognition is not available in this browser. You can fill the preview manually.";
  }

  const units = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
    ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
    seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
    fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90
  };
  const scales = { thousand: 1000, lakh: 100000, lakhs: 100000, crore: 10000000, crores: 10000000 };
  const numberWord = Object.keys(units).concat(["hundred", "thousand", "lakh", "lakhs", "crore", "crores", "and"]).join("|");
  const amountExpression = `(?:\\d[\\d,]*|(?:${numberWord})(?:[ -]+(?:${numberWord}))*)`;
  const beforeCurrency = new RegExp(`(${amountExpression})\\s*(?:rupees?|inr)\\b`, "gi");
  const afterCurrency = new RegExp(`(?:\\brupees?|\\binr|₹)\\s*(${amountExpression})\\b`, "gi");

  function parseAmount(text) {
    if (/^\d[\d,]*$/.test(text)) {
      if (!/^\d+$/.test(text) && !/^\d{1,3}(?:,\d{2})*(?:,\d{3})$/.test(text)) return null;
      const value = Number(text.replaceAll(",", ""));
      return Number.isSafeInteger(value) && value > 0 ? value : null;
    }
    let total = 0;
    let group = 0;
    let previousScale = Infinity;
    let lastUnit = null;
    for (const word of text.toLowerCase().split(/[ -]+/)) {
      if (word === "and") continue;
      if (Object.hasOwn(units, word)) {
        const value = units[word];
        if (lastUnit !== null && !(lastUnit >= 20 && lastUnit % 10 === 0 && value > 0 && value < 10)) return null;
        group += value;
        lastUnit = value;
      } else if (word === "hundred") {
        if (group < 1 || group > 9 || lastUnit === null) return null;
        group *= 100;
        lastUnit = null;
      } else {
        const scale = scales[word];
        if (!scale || group < 1 || scale >= previousScale) return null;
        total += group * scale;
        group = 0;
        lastUnit = null;
        previousScale = scale;
      }
    }
    const value = total + group;
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  function findAmount(transcript) {
    const candidates = [];
    for (const pattern of [beforeCurrency, afterCurrency]) {
      pattern.lastIndex = 0;
      for (const match of transcript.matchAll(pattern)) {
        const start = match.index;
        const end = start + match[0].length;
        if ((start > 0 && /[\d.,]/.test(transcript[start - 1])) ||
            (end < transcript.length && /[\d.]/.test(transcript[end]))) continue;
        const value = parseAmount(match[1]);
        if (value !== null) candidates.push({ value, start, end });
      }
    }
    return candidates.length === 1 ? candidates[0] : null;
  }

  function localDate(offset) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function suggestFields(transcript) {
    const amountInput = form.elements.namedItem("amount");
    const descriptionInput = form.elements.namedItem("description");
    const dateInput = form.elements.namedItem("date");
    const trackerInput = form.elements.namedItem("tracker");
    const isLoan = /\b(?:home loan|house loan|loan)\b/i.test(transcript);
    const isConstruction = /\bconstruction\b/i.test(transcript);
    if (isLoan !== isConstruction) trackerInput.value = isLoan ? "loan" : "construction";
    const amount = findAmount(transcript);
    if (amount && amount.value <= Number(amountInput.max)) {
      amountInput.value = String(amount.value);
    }
    if (amount) {
      const suffix = transcript.slice(amount.end).replace(/[.,\s]+$/, "")
        .replace(/\s+(?:today|yesterday|on\s+\d{4}-\d{2}-\d{2})$/i, "")
        .replace(/\s+(?:to|in|into)\s+(?:the\s+)?(?:house construction|construction|home loan|house loan|loan)(?:\s+tracker)?$/i, "");
      const description = suffix.match(/\bfor\s+(.+)$/i);
      if (description && description[1].trim().length <= descriptionInput.maxLength) {
        descriptionInput.value = description[1].trim();
      }
    }
    const today = /\btoday\b/i.test(transcript);
    const yesterday = /\byesterday\b/i.test(transcript);
    const dates = transcript.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
    if (Number(today) + Number(yesterday) + dates.length === 1) {
      dateInput.value = today ? localDate(0) : yesterday ? localDate(-1) : dates[0];
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    error.textContent = "";
    if (unsupportedCommand) {
      error.textContent = "This demo only adds entries. Record an add command to continue.";
      return;
    }
    const data = new FormData(form);
    const type = String(data.get("tracker"));
    const date = String(data.get("date"));
    const result = addTrackerEntry(type, {
      date,
      description: String(data.get("description")),
      amount: Number(data.get("amount"))
    });
    if (result) {
      error.textContent = result;
      return;
    }
    form.reset();
    transcriptField.value = "";
    status.textContent = (type === "loan" ? "Sample principal repayment added to Home loan." : "Sample expense added to House construction.") +
      (date < selectedStart ? " It is outside the selected range and is not shown in the list." : "");
  });

  microphone.addEventListener("click", () => {
    if (!SpeechRecognition || activeRecognition) return;
    const recognition = new SpeechRecognition();
    let completed = false;
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim();
      transcriptField.value = transcript;
      form.reset();
      error.textContent = "";
      unsupportedCommand = !/\b(?:add|record|log)\b/i.test(transcript) ||
        /\b(?:delete|remove|edit|change|update|cancel|never|do not|don't)\b/i.test(transcript);
      if (unsupportedCommand) {
        status.textContent = "Only adding entries is supported. Try an add command; nothing has changed.";
      } else {
        suggestFields(transcript);
        status.textContent = "Review and complete the preview. Nothing has been added yet.";
      }
      completed = true;
    };
    recognition.onerror = (event) => {
      const messages = {
        "not-allowed": "Microphone or speech permission was denied. Check browser permissions.",
        "service-not-allowed": "The browser's speech service is not permitted.",
        "audio-capture": "No microphone was available. Check your device.",
        "network": "The speech service could not be reached. Check your connection.",
        "no-speech": "No speech was detected. Try again or enter the fields manually.",
        "aborted": "Voice input was stopped."
      };
      status.textContent = messages[event.error] || `Speech recognition failed (${event.error}). Enter the fields manually.`;
      completed = true;
    };
    recognition.onend = () => {
      activeRecognition = null;
      microphone.disabled = false;
      if (!completed) status.textContent = "No transcription was returned. Try again or enter the fields manually.";
    };
    try {
      activeRecognition = recognition;
      microphone.disabled = true;
      status.textContent = "Listening for a fictional example...";
      recognition.start();
    } catch (startError) {
      activeRecognition = null;
      microphone.disabled = false;
      status.textContent = `Could not start speech recognition: ${startError.message}`;
    }
  });
})();
