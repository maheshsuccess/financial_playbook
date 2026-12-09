"use strict";

// Sample trackers are intentionally reset on every page load.
const trackers = {
  loan: {
    startDate: "2026-09-01",
    openingBalance: 700000,
    threshold: 600000,
    entries: [
      { date: "2026-10-25", description: "Principal payment", amount: 50000 },
      { date: "2026-11-25", description: "Principal payment", amount: 30000 }
    ]
  },
  construction: {
    startDate: "2026-09-01",
    budget: 3000000,
    threshold: 80,
    entries: [
      { date: "2026-09-10", description: "Foundation work", amount: 800000 },
      { date: "2026-10-15", description: "Materials", amount: 650000 },
      { date: "2026-11-12", description: "Labour", amount: 350000 }
    ]
  }
};

function entryTotal(entries) {
  return entries.reduce((total, entry) => total + entry.amount, 0);
}

function entriesThrough(type, date) {
  return trackers[type].entries.filter((entry) => entry.date <= date);
}

function entriesInRange(type) {
  return trackers[type].entries.filter((entry) => entry.date >= selectedStart && entry.date <= selectedDate);
}

function loanAt(date) {
  return date < trackers.loan.startDate ? null : trackers.loan.openingBalance - entryTotal(entriesThrough("loan", date));
}

function trackerActivity() {
  return ["loan", "construction"].flatMap((type) => trackers[type].entries.map((entry) => ({
    name: entry.description, description: "Sample tracker entry (not a bank transaction)",
    date: entry.date, category: type === "loan" ? "Loan" : "Construction",
    amount: -entry.amount, type: "spending", icon: type === "loan" ? "H" : "C"
  })));
}

function renderTrackerEntries(type) {
  const body = document.getElementById(`${type}-entries`);
  body.replaceChildren();
  let visible = 0;
  trackers[type].entries.forEach((entry, index) => {
    if (entry.date < selectedStart || entry.date > selectedDate) return;
    visible += 1;
    const row = document.createElement("tr");
    for (const value of [formatDate(entry.date), entry.description, money.format(entry.amount)]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.append(cell);
    }
    const actions = document.createElement("td");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-entry";
    remove.textContent = "Remove";
    remove.disabled = !isTodayView();
    remove.setAttribute("aria-label", `Remove ${entry.description}, ${entry.date}, ${money.format(entry.amount)}`);
    remove.addEventListener("click", () => {
      if (!isTodayView()) {
        setText(`${type}-error`, "Return to today to change tracker entries.");
        return;
      }
      trackers[type].entries.splice(index, 1);
      refreshTimelineView(true);
    });
    actions.append(remove);
    row.append(actions);
    body.append(row);
  });
  if (!visible) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 4;
    cell.textContent = "No entries in the selected range.";
    row.append(cell);
    body.append(row);
  }
}

function updateProgress(id, percentage) {
  const progress = document.getElementById(`${id}-progress`);
  const bounded = percentage === null ? 0 : Math.min(100, Math.max(0, percentage));
  if (percentage === null) progress.removeAttribute("aria-valuenow");
  else progress.setAttribute("aria-valuenow", bounded.toFixed(1));
  progress.setAttribute("aria-valuetext", percentage === null ? "Unavailable" : `${percentage.toFixed(1)}%`);
  progress.querySelector("span").style.width = `${bounded}%`;
  setText(`${id}-progress-label`, percentage === null ? "Unavailable" : `${percentage.toFixed(1)}%`);
}

function renderNotificationPreview(type) {
  const tracker = trackers[type];
  const triggered = document.getElementById(`${type}-alert`).classList.contains("is-triggered");
  const channels = Array.from(document.querySelectorAll(`[data-notification-type="${type}"]:checked`), (input) => input.value);
  setText(`${type}-notification-rule`, type === "loan"
    ? `Rule: outstanding is at or below ${money.format(tracker.threshold)}.`
    : `Rule: spending reaches ${tracker.threshold}% of the sample budget.`);
  const condition = today < tracker.startDate ? "Current condition unavailable." : triggered ? "Current condition met." : "Current condition not met.";
  const selection = channels.length ? `${channels.join(" and ")} selected for preview.` : "No preview channels selected.";
  setText(`${type}-notification-status`, `${condition} ${selection} No messages will be sent.`);
}

function renderTracker(type, evaluateAlerts) {
  const tracker = trackers[type];
  const future = selectedDate > today;
  const projection = future ? forecastAt(selectedDate) : null;
  const recordedTotal = selectedDate < tracker.startDate ? null : entryTotal(entriesThrough(type, future ? today : selectedDate));
  const total = future && type === "construction" ? (projection ? projection.construction : null) : recordedTotal;
  let periodTotal = total === null ? null : entryTotal(entriesInRange(type));
  if (future && type === "construction" && periodTotal !== null) periodTotal += forecastConstructionInRange(selectedStart, selectedDate);
  const liveTotal = today < tracker.startDate ? null : entryTotal(entriesThrough(type, today));
  const alert = document.getElementById(`${type}-alert`);
  let triggered;
  if (type === "loan") {
    const outstanding = future ? (projection ? projection.loan : null) : total === null ? null : tracker.openingBalance - total;
    setText("loan-outstanding", displayAmount(outstanding));
    setText("loan-repaid", displayAmount(total));
    setText("loan-period-repaid", displayAmount(periodTotal));
    updateProgress(type, total === null ? null : total / tracker.openingBalance * 100);
    triggered = liveTotal !== null && tracker.openingBalance - liveTotal <= tracker.threshold;
    alert.textContent = liveTotal === null ? "Current alert unavailable before the sample start date." : triggered
      ? `Current alert: outstanding is at or below ${money.format(tracker.threshold)}.`
      : `Current alert: outstanding is above ${money.format(tracker.threshold)}.`;
  } else {
    const budget = future && forecastInputs ? forecastInputs.budget : tracker.budget;
    const difference = total === null ? null : budget - total;
    const percentage = total === null ? null : total / budget * 100;
    setText("construction-spent", displayAmount(total));
    setText("construction-period-spent", displayAmount(periodTotal));
    setText("construction-remaining-label", difference !== null && difference < 0 ? "OVER BUDGET AT END" : "REMAINING AT END");
    setText("construction-remaining", displayAmount(difference === null ? null : Math.abs(difference)));
    updateProgress(type, percentage);
    triggered = liveTotal !== null && liveTotal * 100 >= tracker.budget * tracker.threshold;
    alert.textContent = liveTotal === null ? "Current alert unavailable before the sample start date." : triggered
      ? `Current alert: spending has reached the ${tracker.threshold}% budget threshold.`
      : `Current alert: spending is below the ${tracker.threshold}% budget threshold.`;
  }
  for (const id of type === "loan" ? ["loan-outstanding"] : ["construction-spent", "construction-period-spent", "construction-remaining"]) {
    document.getElementById(id).classList.toggle("is-projected", future);
  }
  alert.classList.toggle("is-triggered", triggered);
  if (evaluateAlerts) recordTrackerAlert(type, triggered);
  renderNotificationPreview(type);
  renderTrackerEntries(type);
}

function addTrackerEntry(type, entry) {
  const tracker = trackers[type];
  if (!tracker) return "Choose a tracker.";
  if (!isTodayView()) return "Return to today to add a tracker entry.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !Number.isFinite(dayNumber(entry.date)) ||
      dayDate(dayNumber(entry.date)) !== entry.date || entry.date < tracker.startDate || entry.date > today) {
    return `Choose a valid date from ${formatDate(tracker.startDate)} through today.`;
  }
  if (!entry.description.trim()) return "Enter a description that is not blank.";
  if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0) return "Enter a positive amount in whole rupees.";
  const total = entryTotal(tracker.entries);
  if (!Number.isSafeInteger(total + entry.amount)) return "The total is too large to calculate safely.";
  if (type === "loan" && entry.amount > tracker.openingBalance - total) {
    return "Principal repayment cannot exceed the outstanding balance.";
  }
  tracker.entries.push({ date: entry.date, description: entry.description.trim(), amount: entry.amount });
  refreshTimelineView(true);
  return "";
}

function refreshTimelineView(evaluateAlerts) {
  refreshForecastModel();
  const readOnly = !isTodayView();
  for (const type of ["loan", "construction"]) {
    for (const formName of ["entry", "threshold"]) {
      document.querySelectorAll(`#${type}-${formName}-form input, #${type}-${formName}-form button`).forEach((control) => { control.disabled = readOnly; });
    }
    const dateInput = document.querySelector(`#${type}-entry-form input[name="date"]`);
    dateInput.min = trackers[type].startDate;
    dateInput.max = today;
    document.querySelectorAll(`[data-notification-type="${type}"], [data-edit-rule="${type}"]`).forEach((control) => { control.disabled = readOnly; });
    renderTracker(type, evaluateAlerts);
  }
  document.querySelector('#assistant-form input[name="date"]').min = sampleStart;
  document.querySelector('#assistant-form input[name="date"]').max = today;
  document.querySelector('#assistant-form button[type="submit"]').disabled = readOnly;
  setText("assistant-timeline-note", readOnly ? "Historical and future views are read-only. Return to today to add an entry." : "You can add entries dated from the sample start through today.");
  refreshOverview();
  renderTransactions(transactionFilter);
  renderForecasts();
}

for (const type of ["loan", "construction"]) {
  document.querySelectorAll(`[data-notification-type="${type}"]`).forEach((input) => {
    input.addEventListener("change", () => renderNotificationPreview(type));
  });
  document.querySelector(`[data-edit-rule="${type}"]`).addEventListener("click", () => {
    document.getElementById("trackers").open = true;
    const threshold = document.getElementById(`${type}-threshold`);
    threshold.scrollIntoView({ behavior: "smooth", block: "center" });
    threshold.focus({ preventScroll: true });
  });
  const entryForm = document.getElementById(`${type}-entry-form`);
  const error = document.getElementById(`${type}-error`);
  entryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    error.textContent = "";
    const data = new FormData(entryForm);
    const result = addTrackerEntry(type, {
      date: String(data.get("date")),
      description: String(data.get("description")),
      amount: Number(data.get("amount"))
    });
    if (result) {
      error.textContent = result;
      return;
    }
    entryForm.reset();
  });
  document.getElementById(`${type}-threshold-form`).addEventListener("submit", (event) => {
    event.preventDefault();
    if (!isTodayView()) {
      error.textContent = "Return to today to change alert settings.";
      return;
    }
    const input = event.currentTarget.elements.namedItem("threshold");
    if (!input.checkValidity()) {
      error.textContent = "Enter a valid alert threshold.";
      return;
    }
    error.textContent = "";
    trackers[type].threshold = Number(input.value);
    refreshTimelineView(true);
  });
}
initializeForecasts();
initializeTimeline();
refreshTimelineView(true);
