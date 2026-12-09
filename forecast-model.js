"use strict";

const ForecastModel = (() => {
  const maxInput = 100000000;
  const roundMoney = (value) => {
    const rounded = Math.round(value);
    if (!Number.isSafeInteger(rounded)) throw new RangeError("Forecast exceeds safe calculation limits.");
    return rounded;
  };
  const paise = (value) => roundMoney(value * 100);
  const rupees = (value) => value / 100;

  function monthDate(date, offset) {
    const [year, month, day] = date.split("-").map(Number);
    const first = new Date(Date.UTC(year, month - 1 + offset, 1));
    const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    first.setUTCDate(Math.min(day, lastDay));
    return first.toISOString().slice(0, 10);
  }

  function validate(values) {
    for (const name of ["savings", "investments", "loan", "constructionSpent", "budget",
      "income", "living", "contribution", "emi", "prepayment", "constructionMonthly"]) {
      if (!Number.isFinite(values[name]) || values[name] < 0 ||
          (["income", "living", "contribution", "emi", "prepayment", "constructionMonthly"].includes(name) && values[name] > maxInput)) {
        throw new RangeError(`Invalid ${name} for forecast.`);
      }
    }
    for (const name of ["savingsRate", "loanRate"]) {
      if (!Number.isFinite(values[name]) || values[name] < 0 || values[name] > 100) throw new RangeError(`Invalid ${name} for forecast.`);
    }
    if (!Number.isFinite(values.investmentRate) || values.investmentRate < -100 || values.investmentRate > 100) throw new RangeError("Invalid investmentRate for forecast.");
    if (!Number.isInteger(values.constructionMonths) || values.constructionMonths < 0 || values.constructionMonths > 240) throw new RangeError("Invalid constructionMonths for forecast.");
  }

  function monthlyEmi(principal, annualRate, months) {
    if (!Number.isFinite(principal) || principal < 0 || !Number.isFinite(annualRate) || annualRate < 0 || annualRate > 100 ||
        !Number.isInteger(months) || months < 1 || months > 600) throw new RangeError("Invalid EMI calculation inputs.");
    if (!principal) return 0;
    const rate = annualRate / 1200;
    return Math.ceil((rate ? principal * rate / (1 - Math.pow(1 + rate, -months)) : principal / months) * 100) / 100;
  }

  function loanStep(balance, annualRate, payment) {
    const interest = roundMoney(balance * annualRate / 1200);
    const owed = roundMoney(balance + interest);
    const paid = Math.min(owed, payment);
    return { balance: owed - paid, interest, paid };
  }

  function payoff(anchorDate, principal, annualRate, emi, prepayment, maxMonths = 600) {
    let balance = paise(principal);
    const payment = roundMoney(paise(emi) + paise(prepayment));
    let interest = 0;
    if (!balance) return { date: anchorDate, months: 0, interest: 0 };
    for (let month = 1; month <= maxMonths; month += 1) {
      const step = loanStep(balance, annualRate, payment);
      interest = roundMoney(interest + step.interest);
      balance = step.balance;
      if (balance === 0) return { date: monthDate(anchorDate, month), months: month, interest: rupees(interest) };
      if (step.paid <= step.interest) return null;
    }
    return null;
  }

  function simulate(values, months = 240) {
    validate(values);
    if (!Number.isInteger(months) || months < 0 || months > 240) throw new RangeError("Invalid forecast horizon.");
    let cash = paise(values.savings);
    let investments = paise(values.investments);
    let loan = paise(values.loan);
    let construction = paise(values.constructionSpent);
    let gap = 0;
    const income = paise(values.income);
    const living = paise(values.living);
    const contribution = paise(values.contribution);
    const payment = roundMoney(paise(values.emi) + paise(values.prepayment));
    const constructionMonthly = paise(values.constructionMonthly);
    const result = [];
    function point(date) {
      return { date, cash: rupees(cash), investments: rupees(investments), loan: rupees(loan),
        construction: rupees(construction), fundingGap: rupees(gap) };
    }
    result.push(point(values.anchorDate));
    for (let month = 1; month <= months; month += 1) {
      const cashInterest = cash > 0 ? roundMoney(cash * values.savingsRate / 1200) : 0;
      const investmentGrowth = roundMoney(investments * values.investmentRate / 1200);
      investments = roundMoney(investments + investmentGrowth + contribution);
      const loanPayment = loanStep(loan, values.loanRate, payment);
      loan = loanPayment.balance;
      const constructionPayment = month <= values.constructionMonths ? constructionMonthly : 0;
      construction = roundMoney(construction + constructionPayment);
      cash = roundMoney(cash + cashInterest + income - living - contribution - loanPayment.paid - constructionPayment);
      gap = Math.max(gap, -cash);
      result.push(point(monthDate(values.anchorDate, month)));
    }
    return result;
  }

  return { monthDate, monthlyEmi, payoff, simulate };
})();

if (typeof module !== "undefined" && module.exports) module.exports = ForecastModel;
