"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const model = require("./public/forecast-model.js");

const base = {
  anchorDate: "2026-01-31", savings: 1000, investments: 100, loan: 300,
  constructionSpent: 100, budget: 1000, income: 100, living: 40,
  contribution: 50, emi: 100, prepayment: 0, constructionMonthly: 80,
  constructionMonths: 2, savingsRate: 0, loanRate: 0, investmentRate: 0
};

test("monthly dates retain the anchor day when shorter months intervene", () => {
  assert.equal(model.monthDate("2026-01-31", 1), "2026-02-28");
  assert.equal(model.monthDate("2026-01-31", 2), "2026-03-31");
  assert.equal(model.monthDate("2028-01-31", 1), "2028-02-29");
});

test("EMI and prepayment calculate payoff and cap the final payment", () => {
  assert.equal(model.monthlyEmi(1200, 0, 12), 100);
  assert.deepEqual(model.payoff("2026-01-31", 1200, 0, 100, 100), {
    date: "2026-07-31", months: 6, interest: 0
  });
  assert.equal(model.payoff("2026-01-31", 1000, 12, 10, 0), null);
});

test("integrated monthly flows debit cash once and stop at completion or payoff", () => {
  const points = model.simulate(base, 4);
  assert.deepEqual(points[1], { date: "2026-02-28", cash: 830, investments: 150, loan: 200, construction: 180, fundingGap: 0 });
  assert.deepEqual(points[3], { date: "2026-04-30", cash: 570, investments: 250, loan: 0, construction: 260, fundingGap: 0 });
  assert.equal(points[4].cash, 580);
});

test("funding gap remains flagged even after later cash inflows", () => {
  const points = model.simulate({ ...base, savings: 50, loan: 0, income: 100, living: 0,
    contribution: 0, constructionMonthly: 200, constructionMonths: 1 }, 2);
  assert.equal(points[1].cash, -50);
  assert.equal(points[1].fundingGap, 50);
  assert.equal(points[2].cash, 50);
  assert.equal(points[2].fundingGap, 50);
});

test("interest is applied monthly and unsafe scenarios fail explicitly", () => {
  const points = model.simulate({ ...base, loanRate: 12, investmentRate: 12 }, 1);
  assert.equal(points[1].loan, 203);
  assert.equal(points[1].investments, 151);
  assert.throws(() => model.simulate({ ...base, investments: 100000000, contribution: 100000000, investmentRate: 100 }), /safe calculation limits/);
});
