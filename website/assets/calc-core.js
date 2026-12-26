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
  const months = Number.isFinite(years) ? Math.min(1200, Math.max(0, Math.round(years * 12))) : 0;
  let balance = initial;
  for (let m = 0; m < months; m++) balance = balance * (1 + r) + monthly;
  const deposited = initial + monthly * months;
  return { balance, deposited, earned: balance - deposited };
}

const TAX_BRACKETS = [
  [7_010, 0.1],
  [10_060, 0.14],
  [19_000, 0.2],
  [25_100, 0.31],
  [46_690, 0.35],
  [60_130, 0.47],
  [Infinity, 0.5],
];
const CREDIT_POINT_MONTHLY = 242;
const NI = { reducedUpTo: 7_703, ceiling: 51_910, reduced: 0.0427, full: 0.1217 };

function bracketTax(income) {
  let tax = 0;
  let from = 0;
  for (const [upTo, rate] of TAX_BRACKETS) {
    if (income <= from) break;
    tax += (Math.min(income, upTo) - from) * rate;
    from = upTo;
  }
  return tax;
}

function bituachLeumi(income) {
  const base = Math.min(Math.max(income, 0), NI.ceiling);
  const low = Math.min(base, NI.reducedUpTo);
  return low * NI.reduced + (base - low) * NI.full;
}

function netSalary(v) {
  const gross = v.gross;
  const pension = gross * (v.pension / 100);
  const study = gross * (v.study / 100);
  const credits = v.points * CREDIT_POINT_MONTHLY;
  const pensionCredit = 0.35 * Math.min(pension, 0.07 * Math.min(gross, 9_700));
  const incomeTax = Math.max(0, bracketTax(gross) - credits - pensionCredit);
  const bituach = bituachLeumi(gross);
  return {
    net: gross - incomeTax - bituach - pension - study,
    incomeTax,
    bituach,
    pension,
    study,
    credits,
  };
}

function payoff(d1, r1, m1, d2, r2, m2, budget) {
  let a = d1;
  let b = d2;
  let months = 0;
  let interest = 0;
  const highFirst = r1 >= r2;
  while ((a > 0.5 || b > 0.5) && months < 600) {
    const ia = a * (r1 / 100 / 12);
    const ib = b * (r2 / 100 / 12);
    interest += ia + ib;
    const minA = Math.min(a + ia, m1);
    const minB = Math.min(b + ib, m2);
    if (budget < minA + minB)
      return { months: null, interest: null, order: highFirst ? "1 → 2" : "2 → 1" };
    let left = Math.max(0, budget - minA - minB);
    let nextA = Math.max(0, a + ia - minA);
    let nextB = Math.max(0, b + ib - minB);
    if (highFirst) {
      const extra = Math.min(left, nextA);
      nextA -= extra;
      left -= extra;
      nextB = Math.max(0, nextB - left);
    } else {
      const extra = Math.min(left, nextB);
      nextB -= extra;
      left -= extra;
      nextA = Math.max(0, nextA - left);
    }
    a = nextA;
    b = nextB;
    months += 1;
  }
  return {
    months: a <= 0.5 && b <= 0.5 ? months : null,
    interest,
    order: highFirst ? "1 → 2" : "2 → 1",
  };
}

function remainingMortgage(amount, annualPct, years, afterYears) {
  const pay = payment(amount, annualPct, years);
  const r = annualPct / 100 / 12;
  let balance = amount;
  const n = Math.max(0, Math.min(1200, Math.round(years * 12), Math.round(afterYears * 12)));
  for (let m = 0; m < n; m++) balance = balance * (1 + r) - pay;
  return Math.max(0, balance);
}

function projectBalance(balance, monthlyDeposit, years, grossReturn, feeDepositPct, feeBalancePct) {
  const monthly = Math.pow(1 + grossReturn - feeBalancePct / 100, 1 / 12) - 1;
  let b = balance;
  const months = Number.isFinite(years) ? Math.min(1200, Math.max(0, Math.round(years * 12))) : 0;
  for (let m = 0; m < months; m++)
    b = b * (1 + monthly) + monthlyDeposit * (1 - feeDepositPct / 100);
  return b;
}

export function compute(id, v, lang = "he") {
  const locale = ["he", "en", "ru", "fr"].includes(lang) ? lang : "he";
  const he = locale === "he";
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
    case "net": {
      const out = netSalary(v);
      return {
        primary: "net",
        rows: {
          net: out.net,
          incomeTax: out.incomeTax,
          bituach: out.bituach,
          pension: out.pension,
          study: out.study,
        },
      };
    }
    case "creditPoints": {
      const tax = Math.max(0, bracketTax(v.gross) - v.points * CREDIT_POINT_MONTHLY);
      return {
        primary: "refund",
        rows: {
          refund: v.withheld - tax,
          tax,
          credits: v.points * CREDIT_POINT_MONTHLY,
        },
      };
    }
    case "rights": {
      const fmt = (n) => new Intl.NumberFormat(he ? "he-IL" : "en-US").format(Math.round(n));
      const candidates = [];
      const missing = [];
      const note = he ? "בדיקה ראשונית, לא קביעה" : "pre-check only, not a determination";
      if (v.children > 0) {
        candidates.push({
          rank: 1,
          title: he ? "קצבת ילדים" : "Child allowance",
          action: he ? "בדקו שהקצבה החודשית מגיעה ותעודות הלידה קיימות." : "Check that the monthly allowance arrives and birth certificates are on file.",
          estimate: `${fmt(v.children * 150)}–${fmt(v.children * 200)} ₪ ${he ? "לחודש" : "per month"}`,
        });
      }
      if (v.age >= 62) {
        candidates.push({
          rank: 2,
          title: he ? "קצבת זקנה" : "Old-age pension",
          action: he ? "בדקו את תקופת הביטוח מול ביטוח לאומי." : "Check the contribution period with the National Insurance Institute.",
          estimate: he ? "לא ניתן להעריך מהנתונים" : "Cannot estimate from these facts",
        });
      } else if (!v.age) {
        missing.push(he ? "גיל" : "age");
      }
      if (v.income > 0 && v.income <= 6500) {
        candidates.push({
          rank: 1,
          title: he ? "הבטחת הכנסה" : "Income support",
          action: he ? "בדקו זכאות והכנסות נוספות בבית." : "Check eligibility and other household income.",
          estimate: `0–4,000 ₪ ${he ? "לחודש" : "per month"}`,
        });
      } else if (v.income > 0 && v.income < 12000) {
        candidates.push({
          rank: 3,
          title: he ? "מענק עבודה" : "Work grant",
          action: he ? "בדקו זכאות לפי הכנסה ומצב משפחתי." : "Check eligibility by income and family status.",
          estimate: he ? "לא ניתן להעריך מהנתונים" : "Cannot estimate from these facts",
        });
      }
      if (v.reserve > 0) {
        candidates.push({
          rank: 1,
          title: he ? "תגמולי מילואים" : "Reserve duty pay",
          action: he ? "השוו ימי מילואים לתשלום בפועל והגישו דיווח." : "Compare reserve days with the amount paid and report the days.",
          estimate: `${fmt(v.reserve * 250)}–${fmt(v.reserve * 1200)} ₪`,
        });
      } else {
        missing.push(he ? "ימי מילואים" : "reserve days");
      }
      if (v.rent > 0 && v.income <= 14000) {
        candidates.push({
          rank: 2,
          title: he ? "סיוע בשכר דירה" : "Rent assistance",
          action: he ? "בדקו זכאות לפי יישוב והכנסה." : "Check eligibility by locality and income.",
          estimate: `0–${fmt(v.rent * 0.3)} ₪ ${he ? "לחודש" : "per month"}`,
        });
      }
      if (v.arnona > 0) {
        candidates.push({
          rank: 3,
          title: he ? "הנחה בארנונה" : "Arnona discount",
          action: he ? "בדקו הנחות ברשות המקומית." : "Check discounts at the municipality.",
          estimate: `${fmt(v.arnona * 0.05)}–${fmt(v.arnona * 0.3)} ₪ ${he ? "לחודש" : "per month"}`,
        });
      } else {
        missing.push(he ? "ארנונה" : "arnona");
      }
      if (v.taxPoints > 0) {
        candidates.push({
          rank: 2,
          title: he ? "נקודות זיכוי והחזר מס" : "Credit points and tax refund",
          action: he ? "בדקו תלושי שכר וטופס 106." : "Check payslips and Form 106.",
          estimate: `${fmt(v.taxPoints * 242 * 12)} ₪ ${he ? "לשנה" : "per year"}`,
        });
      } else {
        missing.push(he ? "נקודות זיכוי" : "credit points");
      }
      if (v.donations >= 180) {
        candidates.push({
          rank: 4,
          title: he ? "תרומות לפי סעיף 46" : "Section 46 donations",
          action: he ? "שמרו קבלות והגישו בדוח השנתי." : "Keep receipts and report them in the annual return.",
          estimate: he ? "לא ניתן להעריך מהנתונים" : "Cannot estimate from these facts",
        });
      }
      candidates.sort((a, b) => a.rank - b.rank);
      const top = candidates[0];
      const missingText =
        [...new Set(missing)].slice(0, 4).join(", ") || (he ? "אין פער מידע לבדיקה" : "No missing facts for this pre-check");
      return {
        primary: "right",
        rows: {
          right: top ? top.title : he ? "לא נמצאה זכות בולטת" : "No obvious right",
          action: top
            ? `${top.action} (${note})`
            : he
              ? "הזינו הכנסה, ילדים, גיל ורכיבי הוצאה כדי לבדוק (בדיקה ראשונית, לא קביעה)."
              : "Enter income, children, age and cost components to run the pre-check (not a determination).",
          estimate: top ? top.estimate : he ? "לא ניתן להעריך" : "Cannot estimate",
          missing: missingText,
        },
      };
    }
    case "bankFees":
      return {
        primary: "saving",
        rows: { saving: Math.max(0, (v.paid - v.basic) * 12), paid: v.paid * 12 },
      };
    case "insurance": {
      const stateCovered = [he ? "סל הבריאות נספר ראשון" : "Statutory health basket counted first"];
      if (v.hmoSupplemental) stateCovered.push(he ? "ביטוח משלים של קופת החולים" : "HMO supplemental cover");
      if (v.employerDisability) stateCovered.push(he ? "כיסוי נכות של המעסיק" : "Employer disability cover");
      if (v.pensionLife) stateCovered.push(he ? "כיסוי חיים בפנסיה" : "Pension life cover");
      const gaps = [];
      if (v.dependants > 0 && !v.pensionLife) gaps.push(he ? "ביטוח חיים" : "Term life");
      if (v.income > 0 && !v.employerDisability) gaps.push(he ? "אובדן כושר עבודה" : "Disability income");
      if (v.home) gaps.push(he ? "ביטוח מבנה" : "Home structure");
      if (v.car) gaps.push(he ? "ביטוח חובה לרכב" : "Compulsory car cover");
      return {
        primary: "saving",
        rows: {
          saving: v.duplicates * v.premium * 12,
          action:
            v.duplicates > 0
              ? he
                ? "בדקו אם שני הכיסויים נדרשים; בקשו מסלול אחד."
                : "Check whether both covers are needed; ask for one."
              : he
                ? "אין כפילות שזוהתה; הכיסוי הציבורי נספר לפני כל פער."
                : "No duplicate detected; public cover was counted before any gap.",
          stateCovered: stateCovered.join(" · "),
          gaps: gaps.length
            ? gaps.join(", ")
            : he
              ? "אין פער שזוהה מהנתונים"
              : "No gap identified from these facts",
        },
      };
    }
    case "lostMoney":
      return {
        primary: "where",
        rows: {
          where: he
            ? v.funds + v.policies + v.study > 0
              ? "מסלקה פנסיונית, קופות גמל וקרנות השתלמות"
              : "אין סימן לקופה נשכחת"
            : v.funds + v.policies + v.study > 0
              ? "Pension clearing house, provident and study funds"
              : "No sign of a forgotten fund",
          action: he
            ? "בדקו דוח מסלקה ודרשו דיווח עדכני."
            : "Check the clearing-house report and ask for a current statement.",
        },
      };
    case "debt": {
      const out = payoff(v.balance1, v.rate1, v.min1, v.balance2, v.rate2, v.min2, v.budget);
      return {
        primary: "months",
        rows: {
          months: out.months,
          interest: out.interest,
          order: out.order,
        },
      };
    }
    case "credit": {
      const r = v.rate / 100 / 12;
      if (v.balance <= 0) return { primary: "months", rows: { months: 0, interest: 0 } };
      if (v.payment <= v.balance * r)
        return { primary: "months", rows: { months: null, interest: null } };
      let balance = v.balance;
      let interest = 0;
      let months = 0;
      while (balance > 0.005 && months < 1200) {
        const i = balance * r;
        interest += i;
        balance = balance + i - v.payment;
        months += 1;
      }
      return { primary: "months", rows: { months, interest: Math.max(0, interest) } };
    }
    case "loan": {
      const monthly = payment(v.amount, v.rate, v.years);
      const total = monthly * Math.max(1, Math.round(v.years * 12));
      return { primary: "monthly", rows: { monthly, total, interest: total - v.amount } };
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
      return { primary: "realValue", rows: { realValue: v.amount / f, needed: v.amount * f } };
    }
    case "growth":
    case "compound": {
      const g = growth(v.initial, v.monthly, v.years, v.ret);
      return { primary: "balance", rows: g };
    }
    case "fees": {
      const grossReturn = v.ret / 100;
      const withFees = projectBalance(
        v.balance,
        v.monthly,
        v.years,
        grossReturn,
        v.feeDeposit,
        v.feeBalance,
      );
      const withoutFees = projectBalance(v.balance, v.monthly, v.years, grossReturn, 0, 0);
      return {
        primary: "cost",
        rows: {
          withFees,
          withoutFees,
          cost: withoutFees - withFees,
        },
      };
    }
    case "deposits": {
      const gross = v.salary;
      const marginal = TAX_BRACKETS.find(([upTo]) => gross < upTo)?.[1] ?? 0.5;
      const pensionCap = 0.07 * Math.min(gross, 9_700) * 12;
      const studyCap = 0.1 * Math.min(gross, 15_712) * 12;
      const benefit =
        0.35 * Math.min(v.pension * 12, pensionCap) +
        marginal * 0.75 * Math.min(v.study * 12, studyCap);
      return {
        primary: "benefit",
        rows: { benefit, ceiling: pensionCap + studyCap },
      };
    }
    case "lossOffset": {
      const before = Math.max(0, v.gains) * 0.25;
      const after = Math.max(0, v.gains - v.losses) * 0.25;
      return {
        primary: "saved",
        rows: { saved: before - after, taxAfter: after, carry: Math.max(0, v.losses - v.gains) },
      };
    }
    case "track": {
      const risk = Math.max(0, Math.min(2, Math.round(v.risk)));
      const labels =
        locale === "fr"
          ? {
              bonds: "Obligations",
              general: "Général",
              ageBased: "Selon l’âge",
              stocks: "Actions",
              sp500: "S&P 500",
              self: "Gestion libre",
            }
          : locale === "ru"
            ? {
                bonds: "Облигации",
                general: "Общий",
                ageBased: "По возрасту",
                stocks: "Акции",
                sp500: "S&P 500",
                self: "Самостоятельно",
              }
            : he
              ? {
                  bonds: "אג״ח",
                  general: "כללי",
                  ageBased: "לפי גיל",
                  stocks: "מנייתי",
                  sp500: "מדד S&P 500",
                  self: "ניהול עצמי",
                }
              : {
                  bonds: "Bonds",
                  general: "General",
                  ageBased: "Age-based",
                  stocks: "Equity",
                  sp500: "S&P 500",
                  self: "Self-managed",
                };
      const order =
        v.horizon < 3
          ? ["bonds", "general"]
          : v.horizon < 8 || risk === 0
            ? ["general", "ageBased", "bonds"]
            : risk === 2
              ? v.horizon >= 15
                ? ["sp500", "stocks", "ageBased"]
                : ["stocks", "sp500", "ageBased"]
              : ["ageBased", "sp500", "general"];
      if (v.balance >= 200_000 && risk > 0 && v.horizon >= 10) order.push("self");
      return {
        primary: "first",
        rows: { first: labels[order[0]], second: labels[order[1]] },
      };
    }
    case "clearingHouse": {
      const total = v.pension + v.study;
      return {
        primary: "total",
        rows: {
          total,
          action: he
            ? v.policies > 2
              ? "בדקו כפילות כיסויים בדוח."
              : "בדקו יתרות, דמי ניהול וכיסויים."
            : v.policies > 2
              ? "Check duplicate cover in the report."
              : "Check balances, fees and cover.",
        },
      };
    }
    case "gemel": {
      const g = growth(0, v.monthly, v.years, v.ret - v.fee);
      const p = growth(0, v.monthly, v.years, v.ret - 0.15);
      const portfolio = p.balance - Math.max(0, p.earned) * 0.25;
      return {
        primary: "gemel",
        rows: { gemel: g.balance, portfolio, diff: g.balance - portfolio },
      };
    }
    case "broker": {
      const a = growth(0, v.monthly, v.years, v.ret - v.feeA).balance;
      const b = growth(0, v.monthly, v.years, v.ret - v.feeB).balance;
      return { primary: "diff", rows: { a, b, diff: b - a } };
    }
    case "switch": {
      const now = growth(v.balance, 0, v.years, v.ret - v.feeNow).balance;
      const next = growth(v.balance, 0, v.years, v.ret - v.feeNew).balance;
      return { primary: "saving", rows: { now, next, saving: next - now } };
    }
    case "rental": {
      const loan = Math.max(0, v.price - v.equity);
      const pay = payment(loan, v.rate, v.years);
      const cash = v.rent - v.costs - pay;
      return {
        primary: "cash",
        rows: {
          yield: v.price > 0 ? (v.rent * 12) / v.price : 0,
          cash,
          cashOnCash: v.equity > 0 ? (cash * 12) / v.equity : 0,
        },
      };
    }
    case "moneyMarket": {
      const gross = v.amount * (v.rate / 100);
      const tax = gross * (v.tax / 100);
      return {
        primary: "net",
        rows: {
          gross,
          net: gross - tax,
          netPct: v.amount > 0 ? ((gross - tax) / v.amount) * 100 : 0,
        },
      };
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
    case "rentBuy": {
      const loan = Math.max(0, v.price - v.down);
      const pay = payment(loan, v.rate, v.years);
      const remaining = remainingMortgage(loan, v.rate, v.years, v.horizon);
      const buy = v.price * Math.pow(1 + v.appreciation / 100, v.horizon) - remaining;
      const monthlyGap = Math.max(0, pay + (v.price * 0.01) / 12 - v.rent);
      const rent =
        v.down * Math.pow(1 + v.invest / 100, v.horizon) +
        growth(0, monthlyGap, v.horizon, v.invest).balance;
      return { primary: "diff", rows: { buy, rent, diff: buy - rent } };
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
    case "severance": {
      const exempt = Math.min(v.amount, 13_750 * v.service, 1.5 * v.salary * v.service);
      const tax = Math.max(0, v.amount - exempt) * (v.tax / 100);
      const net = v.amount - tax;
      const factor = Math.pow(1 + v.ret / 100, v.years);
      const keep = v.amount * factor;
      const take = net + (net * factor - net) * 0.75;
      return {
        primary: "keep",
        rows: { exempt, tax, keep, take },
      };
    }
    case "renovation": {
      const total = v.base * (1 + v.buffer / 100);
      const loan = Math.max(0, total - v.savings);
      const monthly = payment(loan, v.rate, v.years);
      return {
        primary: "total",
        rows: {
          total,
          loan,
          monthly,
          interest: Math.max(0, monthly * Math.max(1, Math.round(v.years * 12)) - loan),
        },
      };
    }
    case "car": {
      const depreciation = v.price * (1 - v.resale / 100);
      const energy = (v.km * v.years * v.consumption * v.fuel) / 100;
      const fixed = (v.insurance + v.maintenance + v.license) * v.years;
      const total = depreciation + energy + fixed;
      return {
        primary: "total",
        rows: {
          total,
          perYear: total / Math.max(0.01, v.years),
          perKm: v.km * v.years > 0 ? total / (v.km * v.years) : 0,
        },
      };
    }
    case "discountedHome": {
      const market = v.market * Math.pow(1 + v.appreciation / 100, v.wait);
      const discounted = v.discounted + v.rent * 12 * v.wait;
      return {
        primary: "benefit",
        rows: { benefit: market - discounted, discounted, market },
      };
    }
    case "reserve": {
      const lostWages = v.salary > 0 ? (v.salary / Math.max(1, v.workDays || 22)) * v.days : 0;
      const gross = v.days * v.daily;
      const gap = Math.max(0, lostWages - gross);
      const missing = Math.max(0, lostWages - gross - (v.employerPaid || 0));
      return {
        primary: "gross",
        rows: { gross, lostWages, gap, missing },
      };
    }
    case "pensionFees": {
      const months = Math.max(0, Math.round(v.years * 12));
      const project = (fee) => {
        const netR = monthlyRate(Math.max(-50, v.ret - fee));
        let bal = v.balance;
        let fees = 0;
        for (let m = 0; m < months; m++) {
          const charged = bal * (fee / 100) / 12;
          fees += charged;
          bal = (bal - charged) * (1 + netR) + v.monthly;
        }
        return { bal, fees };
      };
      const current = project(v.feeNow);
      const candidate = project(v.feeNew);
      return {
        primary: "gap",
        rows: {
          gap: candidate.bal - current.bal,
          current: current.bal,
          candidate: candidate.bal,
          feeDifference: current.fees - candidate.fees,
          years: v.years,
        },
      };
    }
    case "twoHouseholds": {
      const total = Math.max(0, v.incomeA) + Math.max(0, v.incomeB);
      const shareA = total > 0 ? Math.max(0, v.incomeA) / total : 0.5;
      const shareB = 1 - shareA;
      const splitA = v.shared * shareA;
      const splitB = v.shared * shareB;
      const childShareA = v.childCosts * shareA;
      const childShareB = v.childCosts * shareB;
      const costA = v.costsA + splitA + childShareA;
      const costB = v.costsB + splitB + childShareB;
      return {
        primary: "homeA",
        rows: {
          homeA: v.incomeA - costA,
          homeB: v.incomeB - costB,
          splitA,
          splitB,
          childShareA,
          childShareB,
          monthsCushionA: costA > 0 ? v.cushionA / costA : 0,
          monthsCushionB: costB > 0 ? v.cushionB / costB : 0,
        },
      };
    }
    case "careCost": {
      const monthlyHours = (v.hours * 52) / 12;
      const cost = monthlyHours * v.rate + v.extra;
      const net = cost - v.allowance;
      return {
        primary: "net",
        rows: {
          cost,
          allowance: v.allowance,
          net,
          covered: net > 0 ? v.savings / net : 0,
        },
      };
    }
    case "pensionerCalendar": {
      const monthly = v.pension + v.allowance + v.rent + v.other;
      return {
        primary: "monthly",
        rows: {
          monthly,
          annual: monthly * 12 + v.once,
          annualNet: (monthly - v.expenses) * 12 + v.once,
          monthlyAfterExpenses: monthly - v.expenses,
        },
      };
    }
    case "vacation": {
      const monthly = Math.max(0, (v.cost - v.saved) / Math.max(1, v.months));
      return { primary: "monthly", rows: { monthly, total: v.cost } };
    }
    case "annuity": {
      const annuity = v.factor > 0 ? v.balance / v.factor : 0;
      const lumpNet = v.balance * (1 - v.tax / 100);
      const months = Math.max(0, Math.round((v.until - v.age) * 12));
      const r = monthlyRate(v.ret);
      const lump =
        months > 0
          ? r === 0
            ? lumpNet / months
            : (lumpNet * r) / (1 - Math.pow(1 + r, -months))
          : 0;
      return {
        primary: "annuity",
        rows: {
          annuity,
          lump,
          breakEven: annuity > 0 ? v.age + lumpNet / annuity / 12 : null,
        },
      };
    }
    case "fire": {
      const target = v.withdraw > 0 ? (v.spend * 12) / (v.withdraw / 100) : 0;
      const r = monthlyRate(v.ret);
      let balance = v.saved;
      let months = 0;
      while (balance < target && months < 1200) {
        balance = balance * (1 + r) + v.monthly;
        months += 1;
      }
      return { primary: "target", rows: { target, years: months >= 1200 ? null : months / 12 } };
    }
    default:
      return { primary: null, rows: {} };
  }
}
