"use strict";

const workspaceForm = document.getElementById("workspace-form");
const workspaceError = document.getElementById("workspace-error");
const workspaceSubmit = document.getElementById("workspace-submit");
const serverDisclosure = document.getElementById("server-disclosure");
const serverConsent = document.getElementById("server-consent");
const modeRadios = Array.from(workspaceForm.querySelectorAll('input[name="mode"]'));
const profileFields = [
  "savings", "investments", "loan", "monthlyIncome", "monthlyExpenses",
  "monthlyContribution", "savingsRate", "investmentRate", "loanRate",
  "loanTenure", "constructionBudget", "constructionSpent", "constructionMonthly"
];
const serverProfileFields = [
  "savings", "investments", "loan", "monthlyIncome", "monthlyExpenses",
  "monthlyContribution", "savingsRate", "investmentRate", "loanRate",
  "loanTenure", "constructionMonthly"
];
const scenarioMoney = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});

workspaceForm.reset();

function selectedMode() {
  return modeRadios.find((radio) => radio.checked)?.value || "";
}

function updateModeChoice() {
  const mode = selectedMode();
  const serverMode = mode === "server";
  serverDisclosure.hidden = !serverMode;
  if (!serverMode) serverConsent.checked = false;
  serverConsent.required = serverMode;
  workspaceSubmit.disabled = !mode;
  workspaceSubmit.textContent = serverMode ? "Approve and run advanced analysis" : "Start local session";
  workspaceError.textContent = "";
}

function readProfile() {
  const profile = {};
  for (const name of profileFields) {
    profile[name] = Number(workspaceForm.elements.namedItem(name).value);
  }
  return profile;
}

function formatScenarioValue(value) {
  return value === null ? "Unavailable after a funding gap" : scenarioMoney.format(value);
}

function renderScenarios(scenarios) {
  const container = document.getElementById("scenario-results");
  container.replaceChildren();
  for (const scenario of scenarios) {
    const card = document.createElement("article");
    card.className = "scenario-card";
    const title = document.createElement("h3");
    title.textContent = scenario.title;
    card.append(title);
    for (const [label, value] of [
      ["Cash after 12 months", scenario.projectedCash],
      ["Investments after 12 months", scenario.projectedInvestments],
      ["Loan remaining", scenario.projectedLoan],
      ["Net worth", scenario.projectedNetWorth],
      ["Maximum funding gap", scenario.fundingGap]
    ]) {
      const line = document.createElement("p");
      const labelNode = document.createElement("strong");
      labelNode.textContent = `${label}: `;
      line.append(labelNode, document.createTextNode(formatScenarioValue(value)));
      card.append(line);
    }
    container.append(card);
  }
  document.getElementById("server-analysis").hidden = false;
}

function openWorkspace(mode, profile, scenarios) {
  configureWorkspace(profile);
  workspaceForm.reset();
  document.getElementById("mode-gate").hidden = true;
  document.getElementById("app-mode-banner").hidden = false;
  document.getElementById("app-shell").hidden = false;
  document.getElementById("app-mode-label").textContent = mode === "local"
    ? "LOCAL MODE — profile stays in this browser session; refresh clears it."
    : "ADVANCED SERVER MODE — approved numeric profile processed for this session; app does not save it.";
  if (scenarios) renderScenarios(scenarios);
  document.getElementById("overview").focus({ preventScroll: true });
}

async function requestAdvancedAnalysis(profile) {
  const serverProfile = Object.fromEntries(serverProfileFields.map((field) => [field, profile[field]]));
  let response;
  try {
    response = await fetch("/api/advanced", {
      method: "POST",
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ approval: true, ...serverProfile })
    });
  } catch {
    workspaceError.textContent = "No response was received. The request may have reached the server; it was not retried. You can switch to local mode.";
    return null;
  }

  let result;
  try {
    result = await response.json();
  } catch {
    workspaceError.textContent = "The server returned an unreadable response. The request was not retried; you can switch to local mode.";
    return null;
  }
  if (!response.ok) {
    workspaceError.textContent = typeof result.error === "string"
      ? result.error
      : `Advanced analysis failed with status ${response.status}. You can switch to local mode.`;
    return null;
  }
  if (!Array.isArray(result.scenarios) || result.scenarios.length !== 3) {
    workspaceError.textContent = "The server response did not contain the expected scenarios. You can switch to local mode.";
    return null;
  }
  return result.scenarios;
}

modeRadios.forEach((radio) => radio.addEventListener("change", updateModeChoice));
workspaceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  workspaceError.textContent = "";
  if (!workspaceForm.reportValidity()) return;

  const mode = selectedMode();
  const profile = readProfile();
  if (mode === "local") {
    openWorkspace(mode, profile, null);
    return;
  }
  if (mode !== "server" || !serverConsent.checked) {
    workspaceError.textContent = "Choose a mode and approve server processing before continuing.";
    return;
  }

  workspaceSubmit.disabled = true;
  workspaceSubmit.textContent = "Running advanced analysis...";
  const scenarios = await requestAdvancedAnalysis(profile);
  if (scenarios) {
    openWorkspace(mode, profile, scenarios);
    return;
  }
  serverConsent.checked = false;
  workspaceSubmit.disabled = false;
  workspaceSubmit.textContent = "Approve and run advanced analysis";
});
