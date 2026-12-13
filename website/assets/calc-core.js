// Shared formulas for the calculators that run on the website. Both the page build (for the
// no-JS preview) and the browser import this file, so the numbers cannot drift between them.
// Estimates only. Tax and regulatory rules stay in the app, where the valid year is explicit.

export const monthlyRate = (annualPct) => Math.pow(1 + annualPct / 100, 1 / 12) - 1;

export function payment(amount, annualPct, years) {
  const n = Math.max(1, Math.round(years * 12));
  const r = annualPct / 100 / 12;
  if (amount <= 0 || n <= 0) return 0;
  return r === 0 ? amount / n : (amount * r) / (1 - Math.pow(1 + r, -n));
}

export function growth(initial, monthly, years, annualPct) {
  const r = monthlyRate(annualPct);
  const months = Math.max(0, Math.round(years * 12));
  let balance = initial;
  for (let m = 0; m < months; m++) balance = balance * (1 + r) + monthly;
  const deposited = initial + monthly * months;
  return { balance, deposited, earned: balance - deposited };
}

export function compute(id, v) {
  switch (id) {
    case "budget":
      return {
        primary: "savings",
        rows: { needs: v.net * 0.5, wants: v.net * 0.3, savings: v.net * 0.2 },
      };
    case "emergency": {
      const target = v.expenses * v.months;
      return {
        primary: "target",
        rows: {
          target,
          gap: Math.max(0, target - v.saved),
          covered: v.expenses > 0 ? v.saved / v.expenses : 0,
        },
      };
    }
    case "credit": {
      const r = v.rate / 100 / 12;
      if (v.payment <= v.balance * r)
        return { primary: "months", rows: { months: null, interest: null } };
      const months =
        r === 0
          ? Math.ceil(v.balance / v.payment)
          : Math.ceil(-Math.log(1 - (v.balance * r) / v.payment) / Math.log(1 + r));
      const interest = Math.max(0, v.payment * months - v.balance);
      return { primary: "months", rows: { months, interest } };
    }
    case "loan": {
      const monthly = payment(v.amount, v.rate, v.years);
      const total = monthly * Math.max(1, Math.round(v.years * 12));
      return {
        primary: "monthly",
        rows: { monthly, total, interest: total - v.amount },
      };
    }
    case "goal": {
      const n = Math.max(1, Math.round(v.months));
      const r = monthlyRate(v.ret);
      const gap = v.target - v.saved * Math.pow(1 + r, n);
      const monthly =
        gap <= 0 ? 0 : Math.abs(r) < 1e-12 ? gap / n : (gap * r) / (Math.pow(1 + r, n) - 1);
      return { primary: "monthly", rows: { monthly, deposited: monthly * n } };
    }
    case "inflation": {
      const f = Math.pow(1 + v.infl / 100, v.years);
      return {
        primary: "realValue",
        rows: { realValue: v.amount / f, needed: v.amount * f },
      };
    }
    case "growth":
    case "compound": {
      const g = growth(v.initial, v.monthly, v.years, v.ret);
      return { primary: "balance", rows: g };
    }
    case "mortgage": {
      const tracks = [
        [v.primeAmount, v.primeRate],
        [v.fixedAmount, v.fixedRate],
        [v.otherAmount, v.otherRate],
      ];
      let monthly = 0;
      let total = 0;
      for (const [amount, rate] of tracks) {
        const pay = payment(amount, rate, v.years);
        monthly += pay;
        total += pay * Math.max(1, Math.round(v.years * 12));
      }
      const principal = v.primeAmount + v.fixedAmount + v.otherAmount;
      return {
        primary: "monthly",
        rows: { monthly, total, interest: Math.max(0, total - principal) },
      };
    }
    case "leaseBuy": {
      const months = Math.max(1, Math.round(v.years * 12));
      const resale = v.price * (v.residual / 100);
      const interest = payment(v.price, v.rate, v.years) * months - v.price;
      const buy = v.price - resale + Math.max(0, interest);
      const lease = v.leaseUpfront + v.leaseMonthly * months;
      return {
        primary: "diff",
        rows: { buy, lease, diff: lease - buy },
        note: lease < buy ? "lease" : "buy",
      };
    }
    case "fire": {
      const target = (v.spend * 12) / (v.withdraw / 100);
      const r = monthlyRate(v.ret);
      let balance = v.saved;
      let months = 0;
      while (balance < target && months < 1200) {
        balance = balance * (1 + r) + v.monthly;
        months += 1;
      }
      return {
        primary: "target",
        rows: { target, years: months >= 1200 ? null : months / 12 },
      };
    }
    default:
      return { primary: null, rows: {} };
  }
}
