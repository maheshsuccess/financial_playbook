const profileFields = [
  "savings", "investments", "loan", "monthlyIncome", "monthlyExpenses",
  "monthlyContribution", "savingsRate", "investmentRate", "loanRate",
  "loanTenure", "constructionMonthly"
];
const amountFields = [
  "savings", "investments", "loan", "monthlyIncome", "monthlyExpenses",
  "monthlyContribution", "constructionMonthly"
];
const maxBalance = 1_000_000_000;
const maxMonthly = 100_000_000;

export function validateProfile(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new RangeError("Expected a numeric profile object.");
  }
  const keys = Object.keys(value);
  if (keys.length !== profileFields.length || profileFields.some((field) => !Object.hasOwn(value, field))) {
    throw new RangeError("Profile fields do not match the supported input list.");
  }
  for (const field of amountFields) {
    const maximum = ["savings", "investments", "loan"].includes(field)
      ? maxBalance : maxMonthly;
    if (!Number.isSafeInteger(value[field]) || value[field] < 0 || value[field] > maximum) {
      throw new RangeError(`Enter a whole-rupee value within the limit for ${field}.`);
    }
  }
  for (const field of ["savingsRate", "loanRate"]) {
    if (!Number.isFinite(value[field]) || value[field] < 0 || value[field] > 100) {
      throw new RangeError(`Enter a rate from 0 to 100 for ${field}.`);
    }
  }
  if (!Number.isFinite(value.investmentRate) || value.investmentRate < -100 || value.investmentRate > 100) {
    throw new RangeError("Enter an investment rate from -100 to 100.");
  }
  if (!Number.isInteger(value.loanTenure) || value.loanTenure < 1 || value.loanTenure > 600) {
    throw new RangeError("Enter a remaining loan tenure from 1 to 600 months.");
  }
  return value;
}

function monthlyEmi(principal, annualRate, months) {
  if (principal === 0) return 0;
  const rate = annualRate / 1200;
  return Math.ceil((rate ? principal * rate / (1 - (1 + rate) ** -months) : principal / months) * 100) / 100;
}

function runScenario(profile, incomeFactor, expenseFactor, investmentRateAdjustment) {
  let cash = profile.savings;
  let investments = profile.investments;
  let loan = profile.loan;
  let fundingGap = 0;
  const emi = monthlyEmi(loan, profile.loanRate, profile.loanTenure);
  const investmentRate = Math.max(-100, profile.investmentRate + investmentRateAdjustment);

  for (let month = 0; month < 12; month += 1) {
    const cashInterest = cash > 0 ? Math.round(cash * profile.savingsRate / 1200) : 0;
    const investmentGrowth = Math.round(investments * investmentRate / 1200);
    investments = Math.round(investments + investmentGrowth + profile.monthlyContribution);
    const interest = Math.round(loan * profile.loanRate / 1200);
    const paid = Math.min(loan + interest, emi);
    loan = Math.max(0, loan + interest - paid);
    cash = Math.round(cash + cashInterest + profile.monthlyIncome * incomeFactor -
      profile.monthlyExpenses * expenseFactor - profile.monthlyContribution - paid -
      profile.constructionMonthly);
    fundingGap = Math.max(fundingGap, -cash);
  }

  return {
    months: 12,
    projectedCash: cash,
    projectedInvestments: investments,
    projectedLoan: loan,
    projectedNetWorth: fundingGap > 0 ? null : cash + investments - loan,
    fundingGap
  };
}

export function calculateStressScenarios(input) {
  const profile = validateProfile(input);
  return [
    { id: "baseline", title: "Baseline", ...runScenario(profile, 1, 1, 0) },
    { id: "income-reduction", title: "Income 20% lower", ...runScenario(profile, 0.8, 1, 0) },
    { id: "combined-pressure", title: "Combined pressure", ...runScenario(profile, 0.8, 1.15, -4) }
  ];
}
