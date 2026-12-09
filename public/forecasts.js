"use strict";

const forecastAssumptions = {
  income: 250000, living: 100000, savingsRate: 3,
  contribution: 10000, investmentRate: 8,
  loanRate: 8.5, tenure: 120, emiMode: "auto", emi: 0, prepayment: 0,
  constructionMode: "trend", constructionMonthly: 0, constructionMonths: 12, constructionBudget: 3000000
};
let forecastPoints = null;
let forecastInputs = null;
let forecastError = "";
let forecastTrend = null;
let completionOptionsAnchor = "";
const forecastMoney = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

function updateCompletionOptions() {
  if (completionOptionsAnchor === today) return;
  const control = document.querySelector('#construction-forecast-form select[name="constructionMonths"]');
  const selected = control.value || String(forecastAssumptions.constructionMonths);
  control.replaceChildren();
  for (let month = 1; month <= 240; month += 1) {
    const option = document.createElement("option");
    option.value = String(month);
    option.textContent = `${formatDate(ForecastModel.monthDate(today, month))} (${month} months)`;
    control.append(option);
  }
  control.value = selected;
  completionOptionsAnchor = today;
}

function constructionTrend() {
  const firstDay = dayNumber(today) - 89;
  const entries = trackers.construction.entries.filter((entry) => dayNumber(entry.date) >= firstDay && entry.date <= today);
  if (new Set(entries.map((entry) => entry.date)).size < 2) return null;
  return Math.round(entryTotal(entries) / 3 * 100) / 100;
}

function refreshForecastModel() {
  updateCompletionOptions();
  forecastPoints = null;
  forecastInputs = null;
  forecastError = "";
  forecastTrend = constructionTrend();
  const savings = latestSnapshot(demo.savingsSnapshots, today);
  const investments = latestSnapshot(demo.investmentSnapshots, today);
  const loan = loanAt(today);
  if (!savings || !investments || loan === null || today < trackers.construction.startDate) {
    forecastError = "Starting savings, investment, loan and construction values must be available as of today.";
    return;
  }
  if (forecastAssumptions.constructionMode === "trend" && forecastTrend === null) {
    forecastError = "The last 90 days have fewer than two construction entry dates. Choose a manual monthly construction plan.";
    return;
  }
  try {
    const emi = forecastAssumptions.emiMode === "auto"
      ? ForecastModel.monthlyEmi(loan, forecastAssumptions.loanRate, forecastAssumptions.tenure)
      : forecastAssumptions.emi;
    const constructionMonthly = forecastAssumptions.constructionMode === "trend"
      ? forecastTrend : forecastAssumptions.constructionMonthly;
    forecastInputs = {
      ...forecastAssumptions, anchorDate: today, savings: sumComponents(savings.components),
      investments: sumComponents(investments.components), loan,
      constructionSpent: entryTotal(entriesThrough("construction", today)),
      budget: forecastAssumptions.constructionBudget, emi, constructionMonthly
    };
    forecastPoints = ForecastModel.simulate(forecastInputs);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    forecastInputs = null;
    forecastError = error.message;
  }
}

function forecastAt(date) {
  if (!forecastPoints || date < today) return null;
  return forecastPoints.filter((point) => point.date <= date).at(-1) || null;
}

function forecastConstructionInRange(start, end) {
  if (!forecastPoints) return 0;
  let total = 0;
  for (let index = 1; index < forecastPoints.length; index += 1) {
    const point = forecastPoints[index];
    if (point.date >= start && point.date <= end) total += point.construction - forecastPoints[index - 1].construction;
  }
  return total;
}

function forecastChartDates(start, end) {
  if (!forecastPoints) return [];
  const candidates = forecastPoints.filter((point) => point.date > today && point.date > start && point.date < end);
  if (!candidates.length) return [];
  const step = Math.max(1, Math.ceil(candidates.length / 4));
  return candidates.filter((_, index) => index % step === step - 1).map((point) => point.date);
}

function initializeForecasts() {
  const fields = {
    savings: ["income", "living", "savingsRate"],
    investments: ["contribution", "investmentRate"],
    loan: ["loanRate", "tenure", "emiMode", "emi", "prepayment"],
    construction: ["constructionMode", "constructionMonthly", "constructionMonths", "constructionBudget"]
  };
  for (const [section, names] of Object.entries(fields)) {
    const form = document.getElementById(`${section}-forecast-form`);
    const mode = section === "loan" ? form.elements.namedItem("emiMode")
      : section === "construction" ? form.elements.namedItem("constructionMode") : null;
    const manual = section === "loan" ? form.elements.namedItem("emi")
      : section === "construction" ? form.elements.namedItem("constructionMonthly") : null;
    if (mode) {
      mode.addEventListener("change", () => { manual.disabled = mode.value !== "manual"; });
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      for (const name of names) {
        const control = form.elements.namedItem(name);
        if (control.disabled) continue;
        forecastAssumptions[name] = control.type === "number" || name === "constructionMonths" ? Number(control.value) : control.value;
      }
      refreshTimelineView(false);
    });
  }
}

function observedForecastPoints(type) {
  if (type === "savings" || type === "investments") {
    const snapshots = type === "savings" ? demo.savingsSnapshots : demo.investmentSnapshots;
    return snapshots.filter((item) => item.date <= today).map((item) => ({ date: item.date, value: sumComponents(item.components) }));
  }
  const tracker = trackers[type];
  if (tracker.startDate > today) return [];
  let value = type === "loan" ? tracker.openingBalance : 0;
  const points = [{ date: tracker.startDate, value }];
  const entries = entriesThrough(type, today).slice().sort((a, b) => a.date.localeCompare(b.date));
  for (const entry of entries) {
    value += type === "loan" ? -entry.amount : entry.amount;
    points.push({ date: entry.date, value });
  }
  if (points.at(-1).date !== today) points.push({ date: today, value });
  return points;
}

function drawForecastChart(type) {
  const svg = document.getElementById(`${type}-forecast-chart`);
  svg.replaceChildren();
  const observed = observedForecastPoints(type);
  const graphEnd = selectedDate > ForecastModel.monthDate(today, 12) ? selectedDate : ForecastModel.monthDate(today, 12);
  const first = Math.min(dayNumber(selectedDate), dayNumber(today), observed.length ? dayNumber(observed[0].date) : dayNumber(today));
  const last = dayNumber(graphEnd);
  const field = { savings: "cash", investments: "investments", loan: "loan", construction: "construction" }[type];
  const projected = forecastPoints ? forecastPoints.filter((point) => point.date <= graphEnd)
    .map((point) => ({ date: point.date, value: point[field] })) : [];
  const values = observed.concat(projected).map((point) => point.value);
  const low = Math.min(0, ...values);
  const high = Math.max(1, ...values);
  const x = (date) => 50 + (dayNumber(date) - first) / Math.max(1, last - first) * 530;
  const y = (value) => 15 + (high - value) / (high - low) * 115;
  const node = (name, attributes) => {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
    svg.append(element);
    return element;
  };
  svg.setAttribute("viewBox", "0 0 600 165");
  svg.setAttribute("aria-label", `${type} chart. Solid green is recorded starting data; dashed purple is a monthly forecast. Selected date ${formatDate(selectedDate)}. ${forecastError || "Forecasts are assumptions, not actual values."}`);
  node("line", { x1: 50, x2: 580, y1: 130, y2: 130, class: "forecast-axis" });
  for (const [value, position] of [[high, 18], [low, 130]]) {
    const label = node("text", { x: 45, y: position, "text-anchor": "end", class: "forecast-axis-label" });
    label.textContent = Math.abs(value) >= 100000 ? `${(value / 100000).toFixed(1)}L` : Math.round(value).toLocaleString("en-IN");
  }
  if (observed.length > 1 && (type === "loan" || type === "construction")) {
    let path = `M ${x(observed[0].date)} ${y(observed[0].value)}`;
    observed.slice(1).forEach((point) => { path += ` H ${x(point.date)} V ${y(point.value)}`; });
    node("path", { d: path, class: "forecast-observed-line" });
  } else if (observed.length > 1) {
    node("polyline", { points: observed.map((point) => `${x(point.date)},${y(point.value)}`).join(" "), class: "forecast-observed-line" });
  }
  observed.forEach((point) => node("circle", { cx: x(point.date), cy: y(point.value), r: 3, class: "forecast-observed-dot" }));
  if (projected.length) {
    let path = `M ${x(projected[0].date)} ${y(projected[0].value)}`;
    projected.slice(1).forEach((point) => { path += ` H ${x(point.date)} V ${y(point.value)}`; });
    path += ` H ${x(graphEnd)}`;
    node("path", { d: path, class: "forecast-projection-line" });
  }
  if (dayNumber(selectedDate) >= first && dayNumber(selectedDate) <= last) {
    node("line", { x1: x(selectedDate), x2: x(selectedDate), y1: 10, y2: 135, class: "forecast-selected-line" });
  }
  const todayLabel = node("text", { x: x(today), y: 151, "text-anchor": "middle", class: "forecast-axis-label" });
  todayLabel.textContent = "Today";
  const endLabel = node("text", { x: 580, y: 151, "text-anchor": "end", class: "forecast-axis-label" });
  endLabel.textContent = formatDate(graphEnd);
}

function payoffLabel(result) {
  return result ? `${formatDate(result.date)} (${result.months} months; ${forecastMoney.format(result.interest)} interest)` :
    "No payoff within 600 months, or the payment does not cover monthly interest";
}

function renderForecasts() {
  const loanForm = document.getElementById("loan-forecast-form");
  const constructionForm = document.getElementById("construction-forecast-form");
  if (forecastAssumptions.emiMode === "auto" && loanForm.elements.namedItem("emiMode").value === "auto" && forecastInputs) {
    loanForm.elements.namedItem("emi").value = forecastInputs.emi.toFixed(2);
  }
  if (forecastAssumptions.constructionMode === "trend" && constructionForm.elements.namedItem("constructionMode").value === "trend") {
    constructionForm.elements.namedItem("constructionMonthly").value = forecastTrend === null ? "" : forecastTrend.toFixed(2);
  }
  const selected = selectedDate > today ? forecastAt(selectedDate) : null;
  let status = "Illustrative scenario only; assumptions reset on refresh. Apply changes to update all forecasts.";
  if (forecastError) status = `Forecast unavailable: ${forecastError} ${status}`;
  else if (selected && selected.fundingGap) status = `Funding gap up to ${money.format(selected.fundingGap)} by ${formatDate(selectedDate)}; no borrowing is modelled. Projected net worth and total assets are unavailable, and all other projections depend on unmodelled funding. ${status}`;
  else if (selected) status = `Future values are projections, not actual records; monthly flows are applied on each monthly anniversary of today. ${status}`;
  setText("forecast-global-status", status);

  const caption = {
    savings: "Observed snapshots only; connecting lines do not establish intermediate balances. The latest snapshot is carried forward to today if stale. Projected cash below zero represents a funding gap.",
    investments: "The profile contains one starting investment value; returns are assumptions, not an inferred historical trend.",
    loan: "Observed loan history records principal only and excludes historical interest. Future interest and payments are modelled monthly.",
    construction: "Observed totals are recorded expenses; future spending continues through the assumed completion month, even beyond budget."
  };
  for (const type of ["savings", "investments", "loan", "construction"]) {
    setText(`${type}-forecast-caption`, `${caption[type]} Purple marker: selected end date. ${forecastError ? "Projection unavailable." : "Dashed line: projected monthly steps."}`);
    drawForecastChart(type);
  }
  if (!forecastInputs) {
    for (const type of ["savings", "investments", "loan", "construction"]) setText(`${type}-forecast-summary`, `Forecast unavailable: ${forecastError}`);
    setText("loan-forecast-suggestion", "");
    return;
  }
  const point = selected || forecastPoints[12];
  const when = selected ? formatDate(selectedDate) : `12 months (${formatDate(point.date)})`;
  const gap = point.fundingGap ? ` Funding gap up to ${money.format(point.fundingGap)}; this scenario requires unmodelled funding.` : " No funding gap by this date.";
  setText("savings-forecast-summary", `At ${when}: ${point.cash < 0 ? `cash shortfall ${money.format(-point.cash)}` : `projected cash ${money.format(point.cash)}`}.${gap}`);
  setText("investments-forecast-summary", `At ${when}: projected investments ${money.format(point.investments)}.${gap}`);
  const { anchorDate, loan, loanRate, emi, prepayment, constructionMonthly, constructionMonths, budget } = forecastInputs;
  const baseline = ForecastModel.payoff(anchorDate, loan, loanRate, emi, 0);
  const current = ForecastModel.payoff(anchorDate, loan, loanRate, emi, prepayment);
  setText("loan-forecast-summary", `EMI ${forecastMoney.format(emi)} per month plus ${forecastMoney.format(prepayment)} extra. Projected closure: ${payoffLabel(current)}. At ${when}: ${money.format(point.loan)} outstanding.${gap} Closure assumes all payments can be funded.`);
  if (prepayment > 0) {
    setText("loan-forecast-suggestion", `Without the extra prepayment: ${payoffLabel(baseline)}. Compare only if affordable; check lender prepayment charges and terms.`);
  } else {
    const extra = Math.min(100000000, Math.ceil(emi * 0.1));
    const alternative = ForecastModel.payoff(anchorDate, loan, loanRate, emi, extra);
    setText("loan-forecast-suggestion", `Illustrative alternative: ${money.format(extra)} extra each month gives ${payoffLabel(alternative)}. This is not an affordability recommendation; check lender terms.`);
  }
  const completion = forecastPoints[constructionMonths];
  const difference = budget - completion.construction;
  const method = forecastAssumptions.constructionMode === "trend" ? "90-day total divided by three" : "manual plan";
  const constructionSummary = budget === 0
    ? `No construction budget set; projected spend is ${money.format(completion.construction)} through ${formatDate(completion.date)}.`
    : `${money.format(constructionMonthly)} per month (${method}) through ${formatDate(completion.date)}: projected ${money.format(completion.construction)}, ${difference < 0 ? `${money.format(-difference)} over` : `${money.format(difference)} under`} the ${money.format(budget)} budget.`;
  setText("construction-forecast-summary", `${constructionSummary} At ${when}: ${money.format(point.construction)} spent.${gap}`);
}
