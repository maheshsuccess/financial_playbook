"use strict";

const demo = {
  savingsSnapshots: [],
  investmentSnapshots: [],
  transactions: []
};

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});
const setText = (id, value) => { document.getElementById(id).textContent = value; };
const sumComponents = (components) => components.reduce((total, item) => total + item.value, 0);
let sampleStart = "2026-09-01";
const formatDate = (date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
const dayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
const dayDate = (day) => new Date(day * 86400000).toISOString().slice(0, 10);
let transactionFilter = "all";
function latestSnapshot(snapshots, date) {
  return snapshots.filter((snapshot) => snapshot.date <= date).at(-1) || null;
}

function renderComponents(id, components, total) {
  const list = document.getElementById(id);
  list.replaceChildren();
  if (!components) {
    list.textContent = "No snapshot is available for this date.";
    return;
  }
  components.forEach(({ label, value }) => {
    const item = document.createElement("div");
    item.className = "component-item";
    const heading = document.createElement("div");
    heading.className = "component-heading";
    const name = document.createElement("strong");
    name.textContent = label;
    const amount = document.createElement("span");
    amount.textContent = `${money.format(value)} / ${total ? (value / total * 100).toFixed(1) : "0.0"}%`;
    heading.append(name, amount);
    const track = document.createElement("div");
    track.className = "component-track";
    track.setAttribute("aria-hidden", "true");
    const fill = document.createElement("span");
    fill.style.width = `${total ? value / total * 100 : 0}%`;
    track.append(fill);
    item.append(heading, track);
    list.append(item);
  });
}

const notificationItems = [];
const thresholdStates = { loan: false, construction: false };
const notificationToggle = document.getElementById("notification-toggle");
const notificationPanel = document.getElementById("notification-panel");
const notificationList = document.getElementById("notification-list");
const markNotificationsRead = document.getElementById("notification-mark-read");

function renderNotifications() {
  const unread = notificationItems.filter((item) => !item.read).length;
  setText("notification-count", String(unread));
  setText("notification-announcement", `${unread} unread notifications.`);
  notificationToggle.setAttribute("aria-label", `Notifications, ${unread} unread`);
  markNotificationsRead.disabled = unread === 0;
  notificationList.replaceChildren();
  if (!notificationItems.length) {
    const empty = document.createElement("li");
    empty.className = "notification-empty";
    empty.textContent = "No notifications yet.";
    notificationList.append(empty);
    return;
  }
  notificationItems.slice().reverse().forEach((item) => {
    const row = document.createElement("li");
    row.className = "notification-item";
    const message = document.createElement("span");
    message.textContent = item.message;
    const state = document.createElement("strong");
    state.textContent = item.read ? "Read" : "Unread";
    row.append(message, state);
    notificationList.append(row);
  });
}

function recordTrackerAlert(type, triggered) {
  if (triggered && !thresholdStates[type]) {
    const name = type === "loan" ? "Home loan" : "House construction";
    notificationItems.push({ message: `${name}: alert threshold reached.`, read: false });
    renderNotifications();
  }
  thresholdStates[type] = triggered;
}

function setNotificationPanel(open) {
  notificationPanel.hidden = !open;
  notificationToggle.setAttribute("aria-expanded", String(open));
}
notificationToggle.addEventListener("click", () => setNotificationPanel(notificationPanel.hidden));
markNotificationsRead.addEventListener("click", () => {
  notificationItems.forEach((item) => { item.read = true; });
  renderNotifications();
});
document.getElementById("notification-settings-link").addEventListener("click", () => setNotificationPanel(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !notificationPanel.hidden) {
    setNotificationPanel(false);
    notificationToggle.focus();
  }
});
renderNotifications();

function overviewAt(date) {
  const actualDate = date > today ? today : date;
  const savings = latestSnapshot(demo.savingsSnapshots, actualDate);
  const investments = latestSnapshot(demo.investmentSnapshots, actualDate);
  if (date > today) {
    const projection = forecastAt(date);
    const savingsTotal = projection && projection.cash >= 0 ? projection.cash : null;
    const investmentsTotal = projection ? projection.investments : null;
    const loan = projection ? projection.loan : null;
    const assets = projection && !projection.fundingGap ? savingsTotal + investmentsTotal : null;
    return { savings, investments, loan, savingsTotal, investmentsTotal, assets,
      netWorth: assets !== null ? assets - loan : null, projection };
  }
  const loan = loanAt(date);
  const savingsTotal = savings ? sumComponents(savings.components) : null;
  const investmentsTotal = investments ? sumComponents(investments.components) : null;
  const assets = savingsTotal !== null && investmentsTotal !== null ? savingsTotal + investmentsTotal : null;
  return { savings, investments, loan, savingsTotal, investmentsTotal, assets,
    netWorth: assets !== null && loan !== null ? assets - loan : null };
}
const displayAmount = (value) => value === null ? "Unavailable" : money.format(value);
function snapshotNote(snapshot, date) {
  if (!snapshot) return "No snapshot available for this date";
  return `Snapshot ${formatDate(snapshot.date)}${snapshot.date < date ? " (latest available; may be stale)" : ""}`;
}
function refreshOverview() {
  const data = overviewAt(selectedDate);
  const future = selectedDate > today;
  const { savingsTotal, investmentsTotal, assets, loan, netWorth } = data;
  const openingBalance = loan === null ? null : trackers.loan.openingBalance;
  const repaid = loan === null ? null : entryTotal(entriesThrough("loan", future ? today : selectedDate));
  setText("savings-value", displayAmount(savingsTotal));
  setText("investments-value", displayAmount(investmentsTotal));
  setText("savings-detail-total", displayAmount(savingsTotal));
  setText("investments-detail-total", displayAmount(investmentsTotal));
  setText("savings-date-note", future ? "Projected total; starting " + snapshotNote(data.savings, today) : snapshotNote(data.savings, selectedDate));
  setText("investment-date-note", future ? "Projected total; starting " + snapshotNote(data.investments, today) : snapshotNote(data.investments, selectedDate));
  setText("net-worth-note", future ? "Projected assets minus loans / scenario" : "Assets minus loans / current profile");
  setText("loans-date-note", future ? "Projected loan balance / scenario" : "Current loan balance");
  renderComponents("savings-components", future ? null : data.savings && data.savings.components, savingsTotal);
  renderComponents("investments-components", future ? null : data.investments && data.investments.components, investmentsTotal);
  if (future) {
    setText("savings-components", "Account-level allocation is not projected.");
    setText("investments-components", "Investment-level allocation is not projected.");
  }
  for (const id of ["savings-value", "investments-value", "net-worth", "loans-value", "savings-detail-total",
    "investments-detail-total", "loan-detail-outstanding", "assets-total", "liabilities-total", "net-calculation-total"]) {
    document.getElementById(id).classList.toggle("is-projected", future);
  }
  document.getElementById("savings-share").style.width = `${assets ? savingsTotal / assets * 100 : 0}%`;
  document.getElementById("investment-share").style.width = `${assets ? investmentsTotal / assets * 100 : 0}%`;
  document.querySelector(".allocation-bar").setAttribute("aria-label", assets === null
    ? "Asset allocation unavailable because starting data or funding is insufficient"
    : "Savings and investments as a share of assets");
  setText("assets-total", displayAmount(assets));
  setText("net-worth", displayAmount(netWorth));
  setText("liabilities-total", displayAmount(loan));
  setText("net-calculation-total", displayAmount(netWorth));
  setText("loans-value", displayAmount(loan));
  setText("loan-detail-opening", displayAmount(openingBalance));
  setText("loan-detail-repaid", displayAmount(repaid));
  setText("loan-detail-outstanding", displayAmount(loan));
  const percentage = repaid === null ? null : repaid / openingBalance * 100;
  const progress = document.getElementById("loan-detail-progress");
  if (percentage === null) progress.removeAttribute("aria-valuenow");
  else progress.setAttribute("aria-valuenow", percentage.toFixed(1));
  progress.setAttribute("aria-valuetext", percentage === null ? "Unavailable" : `${percentage.toFixed(1)}%`);
  progress.querySelector("span").style.width = `${percentage || 0}%`;
  setText("loan-detail-progress-label", percentage === null ? "Unavailable" : `${percentage.toFixed(1)}%`);

  const breakdown = [
    { label: "Savings", value: savingsTotal, color: "mint" },
    { label: "Investments", value: investmentsTotal, color: "purple" },
    { label: "Loans owed", value: loan, color: "peach", liability: true }
  ];
  const list = document.getElementById("breakdown-list");
  list.replaceChildren();
  breakdown.forEach(({ label, value, color, liability }) => {
    const row = document.createElement("div");
    row.className = "breakdown-row";
    const name = document.createElement("span");
    const dot = document.createElement("i");
    dot.className = `breakdown-dot ${color}`;
    name.append(dot, document.createTextNode(label));
    const amount = document.createElement("strong");
    amount.textContent = `${liability && value !== null && value ? "-" : ""}${displayAmount(value)}`;
    row.append(name, amount);
    list.append(row);
  });
  renderWealthChart();
}

function showDetail(name) {
  const selected = document.getElementById(`detail-${name}`);
  if (!selected || !selected.classList.contains("overview-detail")) return;
  document.querySelectorAll(".overview-detail").forEach((detail) => { detail.hidden = detail !== selected; });
  document.querySelectorAll(".summary-card[data-detail]").forEach((card) => {
    const active = card.dataset.detail === name;
    card.classList.toggle("selected", active);
    card.setAttribute("aria-expanded", String(active));
  });
}

document.querySelectorAll("[data-detail]").forEach((link) => {
  link.addEventListener("click", () => showDetail(link.dataset.detail));
});
document.querySelectorAll(".detail-close").forEach((button) => {
  button.addEventListener("click", () => {
    button.closest(".overview-detail").hidden = true;
    document.querySelectorAll(".summary-card[data-detail]").forEach((card) => {
      card.classList.remove("selected");
      card.setAttribute("aria-expanded", "false");
    });
  });
});
function openHashTarget() {
  if (location.hash.startsWith("#detail-")) showDetail(location.hash.slice("#detail-".length));
  if (location.hash === "#trackers") document.getElementById("trackers").open = true;
}
document.querySelectorAll('a[href="#trackers"]').forEach((link) => {
  link.addEventListener("click", () => { document.getElementById("trackers").open = true; });
});
window.addEventListener("hashchange", openHashTarget);
openHashTarget();

function renderWealthChart() {
  const recordedDates = [...demo.savingsSnapshots, ...demo.investmentSnapshots].map((snapshot) => snapshot.date);
  const dates = [...new Set([selectedStart, ...[...recordedDates, today].filter((date) => date > selectedStart && date < selectedDate),
    ...(selectedDate > today ? forecastChartDates(selectedStart, selectedDate) : [])])].sort();
  if (!dates.includes(selectedDate)) dates.push(selectedDate);
  const points = dates.map((date) => ({ date, value: overviewAt(date).netWorth }));
  const max = Math.max(100000, Math.ceil(Math.max(0, ...points.map((point) => point.value || 0)) / 400000) * 400000);
  document.querySelectorAll("#chart-grid span").forEach((label, index) => {
    const value = max * (4 - index) / 4;
    label.textContent = value ? `${value / 100000}L` : "0";
  });
  const bars = document.getElementById("chart-bars");
  bars.replaceChildren();
  points.forEach(({ date, value }) => {
    const column = document.createElement("div");
    column.className = "bar-column";
    const bar = document.createElement("div");
    bar.className = value === null ? "bar bar-unavailable" : date > today ? "bar bar-forecast" : "bar";
    bar.style.height = value === null ? "4px" : `${Math.max(0, value) / max * 100}%`;
    bar.title = `${formatDate(date)}: ${displayAmount(value)}`;
    const label = document.createElement("span");
    label.textContent = formatDate(date).replace(/ 2026$/, "");
    column.append(bar, label);
    bars.append(column);
  });
  const current = points[points.length - 1].value;
  setText("chart-latest", displayAmount(current));
  document.getElementById("net-worth-chart").setAttribute("aria-label", `Net worth: ${points.map(({ date, value }) => `${formatDate(date)} ${displayAmount(value)}${date > today ? " projected" : ""}`).join("; ")}. Missing investment history and scenarios with a funding gap are unavailable.`);
}

function renderTransactions(filter) {
  const rows = document.getElementById("transaction-rows");
  rows.replaceChildren();
  const transactions = demo.transactions.concat(trackerActivity())
    .filter((transaction) => transaction.date >= selectedStart && transaction.date <= selectedDate && (filter === "all" || transaction.type === filter))
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!transactions.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 4;
    cell.textContent = "No activity in this range and filter.";
    row.append(cell);
    rows.append(row);
  }
  transactions.forEach((transaction) => {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    const nameWrap = document.createElement("div");
    nameWrap.className = "transaction-name";
    const icon = document.createElement("span");
    icon.className = `transaction-icon ${transaction.type}`;
    icon.textContent = transaction.icon;
    const nameText = document.createElement("span");
    const name = document.createElement("strong");
    name.textContent = transaction.name;
    const description = document.createElement("small");
    description.textContent = transaction.description;
    nameText.append(name, description);
    nameWrap.append(icon, nameText);
    nameCell.append(nameWrap);
    const dateCell = document.createElement("td");
    dateCell.textContent = formatDate(transaction.date);
    const categoryCell = document.createElement("td");
    const category = document.createElement("span");
    category.className = "category";
    category.textContent = transaction.category;
    categoryCell.append(category);
    const amountCell = document.createElement("td");
    amountCell.className = transaction.amount > 0 ? "amount positive" : "amount";
    amountCell.textContent = `${transaction.amount > 0 ? "+" : "-"}${money.format(Math.abs(transaction.amount))}`;
    row.append(nameCell, dateCell, categoryCell, amountCell);
    rows.append(row);
  });
}

function configureWorkspace(profile) {
  const start = today;
  sampleStart = start;
  demo.savingsSnapshots = [{ date: start, components: [{ label: "Savings", value: profile.savings }] }];
  demo.investmentSnapshots = [{ date: start, components: [{ label: "Investments", value: profile.investments }] }];
  demo.transactions = [];

  trackers.loan.startDate = start;
  trackers.loan.openingBalance = profile.loan;
  trackers.loan.threshold = Math.floor(profile.loan * 0.85);
  trackers.loan.entries = [];
  trackers.construction.startDate = start;
  trackers.construction.budget = profile.constructionBudget;
  trackers.construction.threshold = 80;
  trackers.construction.entries = profile.constructionSpent > 0
    ? [{ date: start, description: "Opening amount already spent", amount: profile.constructionSpent }]
    : [];

  Object.assign(forecastAssumptions, {
    income: profile.monthlyIncome,
    living: profile.monthlyExpenses,
    savingsRate: profile.savingsRate,
    contribution: profile.monthlyContribution,
    investmentRate: profile.investmentRate,
    loanRate: profile.loanRate,
    tenure: profile.loanTenure,
    emiMode: "auto",
    emi: 0,
    prepayment: 0,
    constructionMode: "manual",
    constructionMonthly: profile.constructionMonthly,
    constructionMonths: 12,
    constructionBudget: profile.constructionBudget
  });

  document.querySelectorAll(".forecast-form input, .forecast-form select").forEach((control) => {
    if (Object.prototype.hasOwnProperty.call(forecastAssumptions, control.name)) {
      control.value = String(forecastAssumptions[control.name]);
    }
  });
  document.querySelector('#construction-forecast-form select[name="constructionMode"]')
    .dispatchEvent(new Event("change", { bubbles: true }));
  document.getElementById("loan-threshold").max = String(Math.max(0, trackers.loan.openingBalance));
  document.querySelector('#loan-entry-form input[name="amount"]').max = String(Math.max(1, trackers.loan.openingBalance));
  document.getElementById("loan-threshold").value = String(trackers.loan.threshold);
  document.getElementById("construction-threshold").value = String(trackers.construction.threshold);
  document.querySelector('#construction-forecast-form input[name="constructionBudget"]').min = "0";
  document.querySelector('#construction-forecast-form input[name="constructionBudget"]').value = String(profile.constructionBudget);
  document.querySelector('#construction-forecast-form input[name="constructionMonthly"]').value = String(profile.constructionMonthly);

  notificationItems.splice(0);
  thresholdStates.loan = false;
  thresholdStates.construction = false;
  selectedStart = start;
  selectedDate = start;
  viewStart = dayNumber(start);
  viewEnd = dayNumber(ForecastModel.monthDate(start, 3)) + 1;
  renderTimelineSelection();
  refreshTimelineView(true);
}

document.querySelectorAll(".filter").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach((filterButton) => {
      const selected = filterButton === button;
      filterButton.classList.toggle("active", selected);
      filterButton.setAttribute("aria-pressed", String(selected));
    });
    transactionFilter = button.dataset.filter;
    renderTransactions(transactionFilter);
  });
});

