import test from "node:test";
import assert from "node:assert/strict";
import { calculateStressScenarios } from "./advanced-model.mjs";
import { onRequestPost } from "../api/advanced.js";

const profile = {
  savings: 300000, investments: 500000, loan: 400000,
  monthlyIncome: 150000, monthlyExpenses: 85000, monthlyContribution: 10000,
  savingsRate: 3, investmentRate: 8, loanRate: 8.5, loanTenure: 120,
  constructionMonthly: 0
};

test("advanced analysis returns baseline and downside scenarios without mutating input", () => {
  const input = { ...profile };
  const scenarios = calculateStressScenarios(input);
  assert.deepEqual(scenarios.map(({ id }) => id), ["baseline", "income-reduction", "combined-pressure"]);
  assert.equal(scenarios[0].months, 12);
  assert.ok(scenarios[1].projectedCash < scenarios[0].projectedCash);
  assert.ok(scenarios[2].projectedNetWorth < scenarios[0].projectedNetWorth);
  assert.deepEqual(input, profile);
});

test("advanced analysis reports funding gaps without presenting a net worth result", () => {
  const [baseline] = calculateStressScenarios({
    ...profile,
    savings: 0,
    monthlyIncome: 0,
    monthlyExpenses: 100000,
    monthlyContribution: 0
  });
  assert.ok(baseline.fundingGap > 0);
  assert.equal(baseline.projectedNetWorth, null);
});

test("advanced analysis rejects unsupported fields and invalid numeric values", () => {
  assert.throws(() => calculateStressScenarios({ ...profile, accountNumber: 123 }), /supported input list/);
  assert.throws(() => calculateStressScenarios({ ...profile, constructionBudget: 0 }), /supported input list/);
  assert.throws(() => calculateStressScenarios({ ...profile, loanTenure: 0 }), /loan tenure/);
  assert.throws(() => calculateStressScenarios({ ...profile, savings: 1.5 }), /whole-rupee/);
});

test("the server endpoint accepts the exact profile, returns scenarios, and disables caching", async () => {
  const request = new Request("https://example.test/api/advanced", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ approval: true, ...profile })
  });
  const response = await onRequestPost({ request });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(body.scenarios.length, 3);
});

test("the server endpoint rejects malformed JSON and unsupported content types", async () => {
  const malformed = new Request("https://example.test/api/advanced", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{"
  });
  const wrongType = new Request("https://example.test/api/advanced", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify(profile)
  });
  assert.equal((await onRequestPost({ request: malformed })).status, 400);
  assert.equal((await onRequestPost({ request: wrongType })).status, 415);
});

test("the server endpoint requires explicit approval before calculating", async () => {
  const request = new Request("https://example.test/api/advanced", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile)
  });
  assert.equal((await onRequestPost({ request })).status, 403);
});
