var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
define("src/lib/calculators/types", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
});
// Shared by server and client: no server-only imports here.
define("src/lib/dates", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.toLocalISODate = toLocalISODate;
    exports.utcDay = utcDay;
    exports.isCalendarDate = isCalendarDate;
    exports.dayNumber = dayNumber;
    exports.daysBetween = daysBetween;
    exports.addDays = addDays;
    exports.monthDate = monthDate;
    exports.addMonths = addMonths;
    exports.monthKey = monthKey;
    exports.israelToday = israelToday;
    exports.israelDay = israelDay;
    exports.israelNoon = israelNoon;
    /**
     * Format a Date as YYYY-MM-DD in *local* time.
     * Using `toISOString().slice(0, 10)` rolls the date back to UTC midnight,
     * which can shift it by a day in timezones east of UTC (e.g., Asia/Jerusalem).
     */
    function toLocalISODate(d) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
    }
    /** UTC calendar day of an instant. For dates built with Date.UTC; for "today" use israelToday(). */
    function utcDay(d) {
        const iso = d.toISOString();
        return iso.slice(0, 10);
    }
    // Calendar arithmetic on YYYY-MM-DD strings, done in UTC so the host timezone never shifts a day.
    const pad = (n) => String(n).padStart(2, "0");
    /** True only for a real calendar day in YYYY-MM-DD form, so 2026-02-30 is rejected. */
    function isCalendarDate(value) {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
        const [year, month, day] = value.split("-").map(Number);
        const instant = new Date(Date.UTC(year, month - 1, day));
        return (instant.getUTCFullYear() === year &&
            instant.getUTCMonth() === month - 1 &&
            instant.getUTCDate() === day);
    }
    function parts(date) {
        const [y, m, d] = date.slice(0, 10).split("-").map(Number);
        return [y, m, d];
    }
    /** Day number since the epoch, for day differences. */
    function dayNumber(date) {
        const [y, m, d] = parts(date);
        return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
    }
    function daysBetween(from, to) {
        return dayNumber(to) - dayNumber(from);
    }
    function addDays(date, days) {
        const [y, m, d] = parts(date);
        return utcDay(new Date(Date.UTC(y, m - 1, d + days)));
    }
    /** Same day of month, clamped to a real day in the target month. */
    function monthDate(year, month1, day) {
        const shifted = Number.isFinite(month1) ? Math.trunc(month1) - 1 : 0;
        const y = year + Math.floor(shifted / 12);
        const m1 = (((shifted % 12) + 12) % 12) + 1;
        const last = new Date(Date.UTC(y, m1, 0)).getUTCDate();
        const safeDay = Number.isFinite(day) ? Math.trunc(day) : 1;
        return `${y}-${pad(m1)}-${pad(Math.max(1, Math.min(safeDay, last)))}`;
    }
    function addMonths(date, months) {
        const [y, m, d] = parts(date);
        const idx = y * 12 + (m - 1) + months;
        return monthDate(Math.floor(idx / 12), (idx % 12) + 1, d);
    }
    /** YYYY-MM of `date` shifted by whole months. */
    function monthKey(date, shift = 0) {
        const [y, m] = parts(date);
        const idx = y * 12 + (m - 1) + shift;
        return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
    }
    const israelFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" });
    /** Today's date in Israel, whatever time zone the host runs in. */
    function israelToday(now = new Date()) {
        return israelFormat.format(now);
    }
    /** Israeli calendar day of a date or instant. Scrapers send UTC instants (Israeli midnight reads as 21:00/22:00Z the day before); transactions are stored as the day this returns. */
    function israelDay(value) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(value))
            return value;
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? value.slice(0, 10) : israelFormat.format(d);
    }
    /**
     * Israel's calendar day as a host-local Date at noon, for code that does local-calendar arithmetic
     * (getMonth, toLocalISODate). `new Date()` there answers the host's day, which in Docker is UTC.
     */
    function israelNoon(now = new Date()) {
        const [y, m, d] = israelToday(now).split("-").map(Number);
        return new Date(y, m - 1, d, 12);
    }
});
define("packages/core/src/il", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.IL = void 0;
    /**
     * Israeli figures the app relies on, in one dated place. Update every January.
     * Sources: Israel Tax Authority, Capital Market Authority, Bank of Israel (research notes, Nov 2026).
     */
    const BANK_OF_ISRAEL_RATE = 3.25;
    const PRIME_SPREAD = 1.5;
    exports.IL = {
        year: 2026,
        /** When the figures above were last checked against their sources. */
        checkedOn: "2026-11",
        /** Monthly salary ceiling for tax-exempt study fund deposits (salaried). 2026, frozen. https://www.mygemel.net/blog/?p=3453 */
        studyFundSalaryCeiling: 15_712,
        /** A study fund is free to withdraw, tax-free, six years after the first deposit (three at retirement age). Income Tax Ordinance §3(e1). https://www.kolzchut.org.il/he/קרן_השתלמות */
        studyFundLiquidYears: 6,
        /** Study-fund liquidity rule, with its own source and checked date. */
        studyFundLiquidity: {
            years: 6,
            source: "https://www.kolzchut.org.il/he/%D7%A7%D7%A8%D7%9F_%D7%94%D7%A9%D7%AA%D7%9C%D7%9E%D7%95%D7%AA",
            checkedOn: "2026-12-06",
        },
        /**
         * Savings for every child: the state deposits ₪58 a month from 1 Jan 2026 and a parent may
         * match it from the child allowance; the account is released at 18 and 21.
         * https://www.btl.gov.il/benefits/children/HisahoLayeled/Pages/default.aspx
         */
        childSavings: {
            year: 2026,
            stateMonthly: 58,
            parentMatchMonthly: 58,
            releaseAges: [18, 21],
            checkedOn: "2026-12-06",
            source: "https://www.btl.gov.il/benefits/children/HisahoLayeled/Pages/default.aspx",
        },
        /** Value of one tax credit point, per month. 2026, frozen (₪2,904/year). https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה */
        creditPointMonthly: 242,
        /** Tax on real capital gains for an individual (Ordinance §91); 30% for a substantial shareholder. */
        capitalGainsTax: 0.25,
        /** Additional 3% surtax on annual income above ₪721,560 (2026). Apply once, after the base tax. */
        surtax: { thresholdAnnual: 721_560, rate: 0.03 },
        /** The 10% flat track on gross residential rent (Income Tax Ordinance §122). */
        rentalFlatRate: 0.1,
        /** Legal caps on pension fees, % from deposits / % of balance. */
        pensionFeeCap: { deposit: 6, balance: 0.5 },
        /** Years back a tax refund can be claimed (form 135). */
        taxRefundYears: 6,
        bankOfIsraelRate: BANK_OF_ISRAEL_RATE,
        /** Prime = Bank of Israel rate + 1.5, derived so a rate update cannot drift. */
        primeRate: BANK_OF_ISRAEL_RATE + PRIME_SPREAD,
        /** Typical prime-track mortgage rate (prime − 0.5), Nov 2026. A reference for comparison, not an offer. */
        typicalMortgageRate: 4.25,
        /**
         * Monthly income-tax brackets [upTo, rate] for 2026: indexation stays frozen, but the 2026 budget
         * widened the 20% bracket to ₪19,000 and the 31% bracket to ₪25,100. Top 50% includes the 3% surtax.
         * Sources (checked Nov 2026): simplecalc.co.il/guides/tax-brackets, mechushav.co.il/guide-madregot-mas.html.
         */
        taxBracketsMonthly: [
            [7_010, 0.1],
            [10_060, 0.14],
            [19_000, 0.2],
            [25_100, 0.31],
            [46_690, 0.35],
            [60_130, 0.47],
            [Infinity, 0.5],
        ],
        /** Credit points for a resident: 2.25 (man), 2.75 (woman). Income Tax Ordinance §34, §36. */
        creditPoints: { man: 2.25, woman: 2.75 },
        /**
         * Extra credit points, 2026. Children [birth year, turning 1–2, 3, 4–5, 6–17, 18] per child, mother vs father:
         * https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה_להורה_לילד_עד_גיל_5 and .../נקודות_זיכוי_ממס_הכנסה_להורים_לילדים_בגיל_12-6
         * The mother's 2 points on the 6–17 bucket include ages 13–17 (since 2024), verified 2026-12-04.
         * Degree (one year after finishing): BA 1, MA 0.5. Discharge (36 months): full service 2, short 1.
         * Single parent +1. New immigrant by year since aliyah (8.5 points over 54 months): 1, 3, 2.5, 1.5, 0.5.
         * Degree, discharge and immigrant figures: kolzchut.org.il and protocol.co.il/income-tax-credit-points (secondary, Nov 2026).
         */
        creditPointRules: {
            childWoman: [2.5, 4.5, 3.5, 2.5, 2, 0.5],
            childMan: [2.5, 4.5, 3.5, 2.5, 1, 0],
            degree: { ba: 1, ma: 0.5 },
            service: { full: 2, short: 1 },
            aliyahByYear: [1, 3, 2.5, 1.5, 0.5],
            singleParent: 1,
            /** Divorced/separated parent raising or supporting children: one point, never more than one. */
            divorcedParent: 1,
            /** "One parent" (the other parent died or is unknown): one point plus both child-point columns. */
            soleParent: 1,
            /** Remarried person (or their spouse) paying support to a former spouse: one point. */
            exSpouseSupport: 1,
            /** A child with a disability: 2 points, under section 45. */
            disabledChild: 2,
            /** Father in shared custody where the support/raising condition is met. */
            sharedCustody: 1,
            /** Section 44 alternative: 35% of institutional payments above 12.5% of taxable income. */
            institutionCreditRate: 0.35,
            institutionIncomeShare: 0.125,
            year: 2026,
            checkedOn: "2026-12-06",
            sources: {
                divorcedParent: "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%9C%D7%94%D7%95%D7%A8%D7%94_%D7%92%D7%A8%D7%95%D7%A9_%D7%90%D7%95_%D7%A4%D7%A8%D7%95%D7%93_%D7%A2%D7%91%D7%95%D7%A8_%D7%92%D7%99%D7%93%D7%95%D7%9C_%D7%99%D7%9C%D7%93%D7%99%D7%95",
                soleParent: "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%9C%22%D7%94%D7%95%D7%A8%D7%94_%D7%90%D7%97%D7%93%22_%D7%A2%D7%91%D7%95%D7%A8_%D7%92%D7%99%D7%93%D7%95%D7%9C_%D7%99%D7%9C%D7%93%D7%99%D7%95",
                exSpouseSupport: "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%91%D7%92%D7%99%D7%9F_%D7%AA%D7%A9%D7%9C%D7%95%D7%9D_%D7%9E%D7%96%D7%95%D7%A0%D7%95%D7%AA_%D7%9C%D7%91%D7%9F_%D7%96%D7%95%D7%92_%D7%9C%D7%A9%D7%A2%D7%91%D7%A8",
                disabledChild: "https://www.gov.il/he/service/itc-request-for-tax-credits-disabled-relative",
                sharedCustody: "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%9C%D7%94%D7%95%D7%A8%D7%94_%D7%92%D7%A8%D7%95%D7%A9_%D7%90%D7%95_%D7%A4%D7%A8%D7%95%D7%93_%D7%A2%D7%91%D7%95%D7%A8_%D7%92%D7%99%D7%93%D7%95%D7%9C_%D7%99%D7%9C%D7%93%D7%99%D7%95",
                institutionRelative: "https://www.gov.il/he/service/itc116",
            },
        },
        /** Donations (§46): 35% credit above ₪207/year, up to 30% of taxable income. 2026. https://www.kolzchut.org.il/he/זיכוי_ממס_הכנסה_בשל_תרומה_(סעיף_46) */
        donationCredit: { rate: 0.35, min: 207, maxShareOfIncome: 0.3 },
        /** Private life-insurance premiums (§45א): 25% credit. Premium caps not modelled. */
        lifeInsuranceCreditRate: 0.25,
        /**
         * Self-employed, 2026 (https://www.mygemel.net/blog/?p=3453, secondary; frozen since 2025):
         * pension 16.5% of qualifying income up to ₪232,800/yr (first 5.5% → 35% credit, next 11% → deduction);
         * study fund deduction 4.5% of income up to ₪293,397/yr; deposits up to ₪20,566/yr keep gains tax-free.
         */
        selfEmployedDeposits: {
            pensionIncomeCap: 232_800,
            pensionCreditPct: 0.055,
            pensionDeductPct: 0.11,
            studyIncomeCap: 293_397,
            studyDeductPct: 0.045,
            studyGainsFreeCap: 20_566,
        },
        /**
         * 2026 deposit ceilings for the tracker. Every amount is for one person and one tax year.
         * The Tax Authority's January 2026 deductions booklet and its study-fund guide are the
         * primary sources; the investment-provident ceiling is set by the Gemel supervision law.
         */
        depositCeilings: {
            year: 2026,
            checkedOn: "2026-12-06",
            /** Investment provident fund (קופת גמל להשקעה), all accounts per person. */
            investmentProvidentAnnual: 83_641,
            /** Salaried study fund: the salary from which deposits stay tax-exempt. */
            studyFundEmployeeSalaryMonthly: 15_712,
            /** Self-employed study fund: tax-free deposit for capital-gains purposes. */
            studyFundSelfEmployedAnnual: 20_566,
            sources: {
                investmentProvident: "https://www.gov.il/BlobFolder/guide/economic-plan/he/EconomicPlan_EconomicPlan_2026_budget-2026-changes-file-12.pdf",
                studyFundEmployee: "https://www.gov.il/BlobFolder/generalpage/income-tax-monthly-deductions-booklet/he/generalInformation_income-tax-monthly-deductions-booklet_monthly-deductions-booklet-2026.pdf",
                studyFundSelfEmployed: "https://www.gov.il/he/pages/study-fund-guide",
            },
        },
        /** Credit for employee pension deposits: 35% of up to 7% of salary, salary capped (ITA, 2025 figure). */
        pensionCredit: { rate: 0.35, ofSalary: 0.07, salaryCeiling: 9_700 },
        /**
         * Bituach Leumi + health tax, 2026. From 2026 the reduced-rate band is indexed to the CPI from
         * ₪7,522 (not 60% of the average wage): ₪7,703. Ceiling ₪51,910. Self-employed reduced NI rose
         * from 2.87% to 4.47% on 1 Jan 2025, so NI + health is 7.70% (full band stays 18%).
         * Verified 2026-12-04: https://www.btl.gov.il/Insurance/Rates/pages/לעצמאים.aspx
         * and https://www.btl.gov.il/insurance/national%20insurance/type_list/self_employed/pages/hishov.dmey.bituach.aspx
         */
        bituach: {
            reducedUpTo: 7_703,
            ceiling: 51_910,
            /** [reduced, full] — national insurance + health tax combined. */
            employee: [0.0104 + 0.0323, 0.07 + 0.0517],
            selfEmployed: [0.0447 + 0.0323, 0.1283 + 0.0517],
        },
        /** Mandatory pension for the self-employed (Pension Law §6B, 2017): 4.45% up to half the avg wage, 12.55% up to the full avg wage. Avg wage 2026: ₪13,769 (btl.gov.il). */
        selfEmployedPension: { averageWage: 13_769, lowRate: 0.0445, highRate: 0.1255 },
        /** VAT 18% since 1 Jan 2025 (was 17%). Bimonthly report due by the 15th of the following month. */
        vat: { rate: 0.18, dueDay: 15 },
        /**
         * Purchase tax (מס רכישה) for a single home, [upTo, marginal rate]. Brackets frozen 16.01.2024–15.01.2028
         * (not indexed). Checked Nov 2026 against secondary sources, not the ITA page itself:
         * bizportal.co.il/realestates/news/article/20038028, bscpa.co.il (מס רכישה 2026). Editable in the calculator.
         */
        purchaseTaxSingleHome: [
            [1_978_745, 0],
            [2_347_040, 0.035],
            [6_055_070, 0.05],
            [20_183_565, 0.08],
            [Infinity, 0.1],
        ],
        /**
         * Amendment 190 (תיקון 190): from age 60, with a "qualifying pension" (קצבה מזכה) above the minimum,
         * a provident fund for investment can pay a tax-free annuity; a lump sum pays 15% on the real gain.
         * Minimum ₪5,306/month for 2026 per pensuni.com/?p=2795 and gilisaar.co.il (citing the Jan 2026 ITA table);
         * not checked against the ITA directly. National Insurance old-age pension does not count.
         */
        amendment190: { minAge: 60, minQualifyingPension: 5_306, lumpRealGainTax: 0.15 },
        /**
         * Bank fee tracks every bank must offer, ₪/month, 2026. Basic: up to 10 direct actions + 1 teller action, price capped at ₪10
         * by the Bank of Israel. Extended: up to 50 direct + 10 teller, not capped; ₪20–30 at the big banks, 25 is a midpoint.
         * From 1 Jul 2027 both are replaced by one "account management" fee (BoI circular 2851, up to ₪10 for 100 actions).
         * Sources (checked Nov 2026): supermarker.themarker.com/Account/BankFeesReform2027.aspx (BoI data Q4 2025), boi.org.il.
         */
        bankFeeTracks: {
            basic: { price: 10, direct: 10, teller: 1 },
            extended: { price: 25, direct: 50, teller: 10 },
        },
        /** Legal retirement age (men; women rise gradually from 62 to 65). Old-age Bituach Leumi and most pension annuities start here. */
        pensionAge: 67,
        /**
         * Tax-exempt severance per year of service (Income Tax Ordinance §9(7a)); exempt = min(this × years, 1.5 × last salary × years).
         * ₪13,750 for 2026 (indexation frozen), per bizportal.co.il and moreinvest.co.il "תקרות וסכומים 2026"; not checked against the ITA directly.
         */
        severanceExemptPerYear: 13_750,
    };
});
define("src/lib/il-defaults", ["require", "exports", "packages/core/src/il"], function (require, exports, il_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.IL = void 0;
    Object.defineProperty(exports, "IL", { enumerable: true, get: function () { return il_1.IL; } });
});
/** Shared guards for numbers that come from people, files and stored rows. */
define("src/lib/finite", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.positiveOrZero = exports.finiteOrZero = void 0;
    exports.finiteNumber = finiteNumber;
    /** Strict parsing: real numbers or non-empty numeric strings only. Booleans and blanks are null. */
    function finiteNumber(value) {
        if (typeof value === "number")
            return Number.isFinite(value) ? value : null;
        if (typeof value === "string" && value.trim() !== "") {
            const parsed = Number(value);
            return Number.isFinite(parsed) ? parsed : null;
        }
        return null;
    }
    /** NaN, infinities and missing values become 0. */
    const finiteOrZero = (value) => Number.isFinite(value) ? value : 0;
    exports.finiteOrZero = finiteOrZero;
    /** Same as finiteOrZero, and negative values become 0 too. */
    const positiveOrZero = (value) => Math.max(0, (0, exports.finiteOrZero)(value));
    exports.positiveOrZero = positiveOrZero;
});
/** Balance after `years` with monthly deposits, given yearly gross return and fees in percent. */
define("src/lib/project-balance", ["require", "exports", "src/lib/finite"], function (require, exports, finite_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.projectBalance = projectBalance;
    function projectBalance(balance, monthlyDeposit, years, grossReturn, feeDepositPct, feeBalancePct) {
        const rate = Math.max(-1, (0, finite_1.finiteOrZero)(grossReturn) - (0, finite_1.finiteOrZero)(feeBalancePct) / 100);
        const monthly = Math.pow(1 + rate, 1 / 12) - 1;
        const depositFee = Math.min(100, Math.max(0, (0, finite_1.finiteOrZero)(feeDepositPct)));
        const deposit = Math.max(0, (0, finite_1.finiteOrZero)(monthlyDeposit)) * (1 - depositFee / 100);
        let b = Math.max(0, (0, finite_1.finiteOrZero)(balance));
        // Capped at 100 years: a typed 1e9 years would otherwise loop billions of times and freeze the page.
        const months = Number.isFinite(years) ? Math.min(1200, Math.max(0, Math.round(years * 12))) : 0;
        for (let m = 0; m < months; m++)
            b = b * (1 + monthly) + deposit;
        return b;
    }
});
define("src/lib/kids", ["require", "exports", "src/lib/dates", "src/lib/il-defaults", "src/lib/project-balance"], function (require, exports, dates_1, il_defaults_1, project_balance_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.KID_TRACKS = exports.STATE_MONTHLY_PER_CHILD = void 0;
    exports.childSummary = childSummary;
    exports.childCostByHome = childCostByHome;
    exports.kidProjection = kidProjection;
    exports.parseKids = parseKids;
    function sumRows(rows, month) {
        const year = month.slice(0, 4);
        let m = 0;
        let y = 0;
        for (const r of rows) {
            if (!r.date.startsWith(year))
                continue;
            y -= r.amount;
            if (r.date.startsWith(month))
                m -= r.amount;
        }
        return { month: m, year: y };
    }
    /** Spent this month (`month` = YYYY-MM) and this year, plus the year's top 3 categories. Refunds reduce totals. */
    function childSummary(rows, month) {
        const { month: m, year: y } = sumRows(rows, month);
        const yearKey = month.slice(0, 4);
        const cats = new Map();
        for (const r of rows) {
            if (!r.date.startsWith(yearKey))
                continue;
            cats.set(r.category, (cats.get(r.category) ?? 0) - r.amount);
        }
        const top = [...cats]
            .map(([category, total]) => ({ category, total }))
            .filter((c) => c.total > 0)
            .sort((a, b) => b.total - a.total)
            .slice(0, 3);
        return { month: m, year: y, top };
    }
    /** Splits a child's costs into this household and the other home, keeping each source visible. */
    function childCostByHome(rows, month) {
        const own = sumRows(rows.filter((r) => (r.home ?? "own") === "own"), month);
        const other = sumRows(rows.filter((r) => r.home === "other"), month);
        return {
            own,
            other,
            total: { month: own.month + other.month, year: own.year + other.year },
            hasOther: rows.some((r) => r.home === "other"),
        };
    }
    // ---- Investments for a child ----
    /** The state's monthly deposit per child (savings for every child); the parent may add the same again. */
    exports.STATE_MONTHLY_PER_CHILD = il_defaults_1.IL.childSavings.stateMonthly;
    exports.KID_TRACKS = ["low", "medium", "high", "halacha", "bank"];
    /**
     * Value at 18 and 21. State account: deposits until 18, then growth only.
     * Parent money (holdings + extra monthly) keeps its deposits to 21. No fees, no taxes, no bonuses.
     */
    function kidProjection(p, holdings, age) {
        const r = p.returnPct / 100;
        const to18 = Math.max(0, 18 - age), to21 = Math.max(0, 21 - age);
        const stateMonthly = exports.STATE_MONTHLY_PER_CHILD * (p.doubling ? 2 : 1);
        const state18 = (0, project_balance_1.projectBalance)(p.stateValue, stateMonthly, to18, r, 0, 0);
        const state21 = (0, project_balance_1.projectBalance)(state18, 0, to21 - to18, r, 0, 0);
        const parent18 = (0, project_balance_1.projectBalance)(holdings, p.extraMonthly, to18, r, 0, 0);
        const parent21 = (0, project_balance_1.projectBalance)(holdings, p.extraMonthly, to21, r, 0, 0);
        return {
            state18,
            state21,
            parent18,
            parent21,
            at18: state18 + parent18,
            at21: state21 + parent21,
        };
    }
    const numeric = (v) => typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
    const num = (v, max) => {
        const n = numeric(v);
        return Number.isFinite(n) && n >= 0 && n <= max ? n : 0;
    };
    function parseOtherHomeCosts(raw) {
        return (Array.isArray(raw) ? raw : [])
            .filter((c) => !!c &&
            typeof c === "object" &&
            (0, dates_1.isCalendarDate)(c.date) &&
            Number.isFinite(numeric(c.amount)) &&
            numeric(c.amount) >= 0)
            .slice(0, 100)
            .map((c) => ({
            date: String(c.date),
            amount: Math.min(1e8, numeric(c.amount)),
            category: typeof c.category === "string" && c.category.trim() ? c.category.trim().slice(0, 80) : null,
        }));
    }
    /** Validate kid plans from the client or storage. */
    function parseKids(raw) {
        return (Array.isArray(raw) ? raw : [])
            .filter((k) => !!k && typeof k === "object" && typeof k.memberId === "string" && !!k.memberId)
            .slice(0, 20)
            .map((k) => ({
            memberId: String(k.memberId).slice(0, 40),
            stateValue: num(k.stateValue, 1e8),
            track: exports.KID_TRACKS.includes(k.track) ? k.track : "medium",
            doubling: k.doubling === true,
            extraMonthly: num(k.extraMonthly, 1e6),
            returnPct: k.returnPct == null || !Number.isFinite(numeric(k.returnPct))
                ? 4
                : Math.min(15, Math.max(0, numeric(k.returnPct))),
            assetIds: (Array.isArray(k.assetIds) ? k.assetIds : [])
                .filter((n) => Number.isSafeInteger(n) && n > 0)
                .slice(0, 50),
            otherHomeCosts: parseOtherHomeCosts(k.otherHomeCosts),
        }));
    }
});
/** Bare ISO business-date helpers. Calendar arithmetic is UTC; "today" needs a named zone. */
define("packages/core/src/dates", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.isISODate = isISODate;
    exports.toLocalISODate = toLocalISODate;
    exports.utcDay = utcDay;
    exports.dayNumber = dayNumber;
    exports.daysBetween = daysBetween;
    exports.addDays = addDays;
    exports.monthDate = monthDate;
    exports.addMonths = addMonths;
    exports.monthKey = monthKey;
    exports.endOfMonth = endOfMonth;
    exports.todayInZone = todayInZone;
    exports.dayInZone = dayInZone;
    exports.israelToday = israelToday;
    exports.israelDay = israelDay;
    exports.israelNoon = israelNoon;
    /** True only for a real calendar day written YYYY-MM-DD. */
    function isISODate(value) {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
            return false;
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));
        return (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day);
    }
    function toLocalISODate(date) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    }
    function utcDay(date) {
        return date.toISOString().slice(0, 10);
    }
    function parts(date) {
        const [year, month, day] = date.slice(0, 10).split("-").map(Number);
        if (!year || !month || !day)
            throw new Error(`Invalid ISO date: ${date}`);
        return [year, month, day];
    }
    function dayNumber(date) {
        const [year, month, day] = parts(date);
        return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
    }
    function daysBetween(from, to) {
        return dayNumber(to) - dayNumber(from);
    }
    function addDays(date, days) {
        const [year, month, day] = parts(date);
        return utcDay(new Date(Date.UTC(year, month - 1, day + days)));
    }
    function monthDate(year, month1, day) {
        const shifted = Number.isFinite(month1) ? Math.trunc(month1) - 1 : 0;
        const y = year + Math.floor(shifted / 12);
        const m1 = (((shifted % 12) + 12) % 12) + 1;
        const last = new Date(Date.UTC(y, m1, 0)).getUTCDate();
        const safeDay = Number.isFinite(day) ? Math.trunc(day) : 1;
        return `${y}-${String(m1).padStart(2, "0")}-${String(Math.max(1, Math.min(safeDay, last))).padStart(2, "0")}`;
    }
    function addMonths(date, months) {
        const [year, month, day] = parts(date);
        const index = year * 12 + (month - 1) + months;
        return monthDate(Math.floor(index / 12), (index % 12) + 1, day);
    }
    function monthKey(date, shift = 0) {
        const [year, month] = parts(date);
        const index = year * 12 + (month - 1) + shift;
        return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
    }
    function endOfMonth(date) {
        const [year, month] = parts(date);
        return monthDate(year, month, 31);
    }
    function todayInZone(timeZone, now = new Date()) {
        return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
    }
    function dayInZone(value, timeZone) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(value))
            return value;
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? value.slice(0, 10) : todayInZone(timeZone, date);
    }
    function israelToday(now = new Date()) {
        return todayInZone("Asia/Jerusalem", now);
    }
    function israelDay(value) {
        return dayInZone(value, "Asia/Jerusalem");
    }
    function israelNoon(now = new Date()) {
        const [year, month, day] = israelToday(now).split("-").map(Number);
        return new Date(year, month - 1, day, 12);
    }
});
define("packages/core/src/period", ["require", "exports", "packages/core/src/dates"], function (require, exports, dates_2) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.shiftBudgetMonthKey = shiftBudgetMonthKey;
    exports.budgetMonthByKey = budgetMonthByKey;
    exports.budgetMonthRange = budgetMonthRange;
    const clampDay = (day) => Math.max(1, Math.min(28, Math.trunc(Number(day)) || 1));
    const pad = (n) => String(n).padStart(2, "0");
    function shiftBudgetMonthKey(key, offset) {
        const [year, month] = key.split("-").map(Number);
        const index = year * 12 + (month - 1) + offset;
        return `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}`;
    }
    /** The period that starts in the calendar month `key`. */
    function budgetMonthByKey(startDay, key) {
        const day = clampDay(startDay);
        const [year, month] = key.split("-").map(Number);
        const nextIndex = year * 12 + month;
        const next = (0, dates_2.monthDate)(Math.floor(nextIndex / 12), (nextIndex % 12) + 1, day);
        return { key: `${year}-${pad(month)}`, from: (0, dates_2.monthDate)(year, month, day), to: (0, dates_2.addDays)(next, -1) };
    }
    /** The period containing `today`, shifted back `offset` periods (0 = current). */
    function budgetMonthRange(startDay, today, offset = 0) {
        const day = clampDay(startDay);
        const [year, month, date] = today.split("-").map(Number);
        let index = year * 12 + (month - 1);
        if (date < day)
            index -= 1;
        index += offset;
        const key = `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}`;
        return budgetMonthByKey(day, key);
    }
});
define("src/lib/balance-forecast", ["require", "exports", "src/lib/dates"], function (require, exports, dates_3) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.addDays = void 0;
    exports.monthDay = monthDay;
    exports.nthCharge = nthCharge;
    exports.upcomingCharges = upcomingCharges;
    exports.chargesBetween = chargesBetween;
    exports.forecastBalance = forecastBalance;
    exports.dayDiff = dayDiff;
    exports.projectAccounts = projectAccounts;
    exports.sizeTier = sizeTier;
    // Client-safe date math on YYYY-MM-DD strings, in UTC so the host timezone never shifts a day.
    const pad = (n) => String(n).padStart(2, "0");
    const ymd = (y, m0, d) => (0, dates_3.utcDay)(new Date(Date.UTC(y, m0, d)));
    const parts = (date) => date.split("-").map(Number);
    const addDays = (date, days) => {
        const [y, m, d] = parts(date);
        return ymd(y, m - 1, d + days);
    };
    exports.addDays = addDays;
    /** Same day of month, clamped to the target month's length. */
    function monthDay(year, month0, day) {
        const y = year + Math.floor(month0 / 12);
        const m0 = ((month0 % 12) + 12) % 12;
        const last = new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
        const safeDay = Number.isFinite(day) ? Math.trunc(day) : 1;
        return `${y}-${pad(m0 + 1)}-${pad(Math.max(1, Math.min(safeDay, last)))}`;
    }
    /** The k-th expected charge after `lastDate` (k = 1 is the next one). */
    function nthCharge(cadence, lastDate, k) {
        const [y, m, d] = parts(lastDate);
        if (cadence === "weekly")
            return (0, exports.addDays)(lastDate, 7 * k);
        return monthDay(y, m - 1 + (cadence === "monthly" ? k : 12 * k), d);
    }
    /**
     * "upcoming transactions": recurring charges that are late (expected in the last `lateDays`
     * days but not seen yet) or due within the next `days` days, soonest first.
     */
    function upcomingCharges(series, today, days = 3, lateDays = 5) {
        const from = (0, exports.addDays)(today, -lateDays), to = (0, exports.addDays)(today, days);
        return series
            .map((s) => ({ ...s, due: nthCharge(s.cadence, s.lastDate, 1) }))
            .filter((s) => s.due >= from && s.due <= to)
            .map((s) => ({ ...s, overdue: s.due < today }))
            .sort((a, b) => a.due.localeCompare(b.due));
    }
    /** Expected charge dates of a series within [from, to]. */
    function chargesBetween(cadence, lastDate, from, to) {
        const out = [];
        for (let k = 1; k < 600; k++) {
            const date = nthCharge(cadence, lastDate, k);
            if (date > to)
                break;
            if (date >= from)
                out.push(date);
        }
        return out;
    }
    /**
     * Bank balance day by day: today's synced balance, plus salary on payday, minus card bills on their
     * forecast dates and recurring bank debits on their expected dates. Today's point is the synced
     * balance plus today's card bills the bank has not already debited.
     */
    function forecastBalance(input) {
        const days = input.days ?? 90;
        const end = (0, exports.addDays)(input.today, days);
        const from = (0, exports.addDays)(input.today, 1);
        const delta = new Map();
        const events = [];
        const add = (date, n) => delta.set(date, (delta.get(date) ?? 0) + n);
        const [y, m] = parts(input.today);
        const paydays = [];
        const payMonths = Math.min(1200, Math.ceil(Math.max(0, days) / 28) + 2);
        for (let k = 0; k <= payMonths; k++) {
            const d = monthDay(y, m - 1 + k, input.payday);
            if (d > end)
                break;
            if (d >= from)
                paydays.push(d);
        }
        if (!(input.monthlyIncome > 0))
            paydays.length = 0;
        for (const d of paydays) {
            add(d, input.monthlyIncome);
            events.push({ date: d, amount: input.monthlyIncome, kind: "income" });
        }
        for (const b of input.bills) {
            if (b.date < input.today || b.date > end)
                continue;
            if (b.date === input.today && input.billPaidToday)
                continue;
            add(b.date, -b.total);
            events.push({ date: b.date, amount: -b.total, kind: "card" });
        }
        for (const s of input.recurring)
            for (const d of chargesBetween(s.cadence, s.lastDate, from, end)) {
                add(d, -s.amount);
                events.push({ date: d, amount: -s.amount, kind: "recurring" });
            }
        for (const event of input.scheduled ?? [])
            if (event.date >= from && event.date <= end) {
                add(event.date, -event.total);
                events.push({ date: event.date, amount: -event.total, kind: "recurring" });
            }
        const points = [{ date: input.today, balance: input.bank + (delta.get(input.today) ?? 0) }];
        for (let i = 1; i <= days; i++) {
            const date = (0, exports.addDays)(input.today, i);
            points.push({ date, balance: points[i - 1].balance + (delta.get(date) ?? 0) });
        }
        const low = points.reduce((a, b) => (b.balance < a.balance ? b : a), points[0]);
        return {
            points,
            events: events.sort((a, b) => a.date.localeCompare(b.date)),
            low,
            firstNegative: points.find((p) => p.balance < 0)?.date ?? null,
            nextPayday: paydays.find((d) => d > low.date) ?? null,
        };
    }
    /** Days from `from` to `to`, positive when `to` is later. */
    function dayDiff(from, to) {
        const a = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
        const b = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
        return Math.round((b - a) / 86_400_000);
    }
    const round2 = (n) => Math.round(n * 100) / 100;
    /**
     * Day-by-day balance of every bank account, each with a low/high band for estimates.
     * A single account's curve is the same arithmetic as forecastBalance, but estimates are allowed
     * to be worse than expected and everyday spend runs every day.
     */
    function projectAccounts(input) {
        const days = input.days ?? 90;
        const buffer = input.buffer ?? 0;
        const horizonEnd = (0, exports.addDays)(input.today, days);
        const accounts = input.accounts.map((acc) => {
            const rate = Math.max(0, acc.dailyRate ?? 0);
            const byDate = new Map();
            for (const e of input.events) {
                if (e.account !== acc.account || e.date < input.today || e.date > horizonEnd)
                    continue;
                byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
            }
            let expected = acc.balance;
            let low = acc.balance;
            let high = acc.balance;
            const apply = (e) => {
                expected += e.amount;
                if (e.estimated) {
                    low += e.amount < 0 ? e.amount * 1.1 : e.amount * 0.9;
                    high += e.amount < 0 ? e.amount * 0.9 : e.amount * 1.05;
                }
                else {
                    low += e.amount;
                    high += e.amount;
                }
            };
            // A card bill dated today and not yet debited leaves the account today.
            for (const e of byDate.get(input.today) ?? [])
                apply(e);
            const points = [
                { date: input.today, expected: round2(expected), low: round2(low), high: round2(high) },
            ];
            for (let date = (0, exports.addDays)(input.today, 1); date <= horizonEnd; date = (0, exports.addDays)(date, 1)) {
                for (const e of byDate.get(date) ?? [])
                    apply(e);
                expected -= rate;
                low -= rate * 1.3;
                high -= rate * 0.7;
                points.push({ date, expected: round2(expected), low: round2(low), high: round2(high) });
            }
            const lowest = points.reduce((a, b) => (b.expected < a.expected ? b : a), points[0]);
            const balanceDate = acc.balanceDate ? acc.balanceDate.slice(0, 10) : null;
            const belowZero = points.find((p) => p.expected < 0)?.date ?? null;
            const belowBuffer = points.find((p) => p.expected < buffer)?.date ?? null;
            return {
                account: acc.account,
                name: acc.name,
                provider: acc.provider,
                startBalance: round2(acc.balance),
                balanceDate,
                stale: !balanceDate || dayDiff(balanceDate, input.today) > 3,
                points,
                lowest: { date: lowest.date, amount: round2(lowest.expected) },
                endBalance: points[points.length - 1].expected,
                dailyRate: round2(rate),
                shortfall: {
                    amount: round2(Math.max(0, buffer - Math.min(lowest.expected, acc.balance))),
                    by: belowBuffer ?? belowZero,
                },
            };
        });
        const totalPoints = accounts[0]?.points.map((p, i) => ({
            date: p.date,
            expected: round2(accounts.reduce((s, a) => s + a.points[i].expected, 0)),
            low: round2(accounts.reduce((s, a) => s + a.points[i].low, 0)),
            high: round2(accounts.reduce((s, a) => s + a.points[i].high, 0)),
        })) ?? [];
        const totalLowest = totalPoints.length
            ? totalPoints.reduce((a, b) => (b.expected < a.expected ? b : a), totalPoints[0])
            : { date: input.today, expected: 0 };
        const total = {
            account: "total",
            name: "total",
            provider: "",
            startBalance: round2(accounts.reduce((s, a) => s + a.startBalance, 0)),
            balanceDate: null,
            stale: accounts.some((a) => a.stale),
            points: totalPoints,
            lowest: { date: totalLowest.date, amount: round2(totalLowest.expected) },
            endBalance: totalPoints[totalPoints.length - 1]?.expected ?? 0,
            dailyRate: round2(accounts.reduce((s, a) => s + a.dailyRate, 0)),
            shortfall: {
                amount: round2(accounts.reduce((s, a) => s + a.shortfall.amount, 0)),
                by: accounts
                    .map((a) => a.shortfall.by)
                    .filter((d) => !!d)
                    .sort((a, b) => a.localeCompare(b))[0] ?? null,
            },
        };
        return {
            asOf: input.today,
            horizonEnd,
            buffer,
            accounts,
            total,
            events: [...input.events].sort((a, b) => a.date.localeCompare(b.date)),
            warnings: accounts
                .filter((a) => a.lowest.amount < buffer)
                .map((a) => ({
                account: a.account,
                name: a.name,
                date: a.lowest.date,
                amount: a.lowest.amount,
            })),
        };
    }
    /** Splits a month's charges into small / medium / large by thirds of the month itself; returns the tier of an amount. */
    function sizeTier(amounts) {
        const sorted = [...amounts].sort((a, b) => a - b);
        const lo = sorted[Math.floor(sorted.length / 3)] ?? 0;
        const hi = sorted[Math.floor((2 * sorted.length) / 3)] ?? 0;
        return (n) => (n >= hi && n > lo ? 2 : n >= lo && n > sorted[0] ? 1 : 0);
    }
});
define("src/lib/finance-period", ["require", "exports", "packages/core/src/period", "src/lib/balance-forecast"], function (require, exports, period_1, balance_forecast_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.isRolloverRule = exports.ROLLOVER_RULES = exports.shiftBudgetMonthKey = void 0;
    exports.isISODate = isISODate;
    exports.calendarMonthRange = calendarMonthRange;
    exports.budgetPeriodRange = budgetPeriodRange;
    exports.resolvePeriod = resolvePeriod;
    exports.activeBudgetPeriodOf = activeBudgetPeriodOf;
    exports.budgetMonthByKey = budgetMonthByKey;
    exports.budgetMonthRange = budgetMonthRange;
    exports.elapsedPercent = elapsedPercent;
    exports.daysLeft = daysLeft;
    exports.carryAmount = carryAmount;
    exports.effectiveBudget = effectiveBudget;
    exports.normalizeBudgetSchedule = normalizeBudgetSchedule;
    exports.budgetScheduleOf = budgetScheduleOf;
    exports.budgetSchedulePeriod = budgetSchedulePeriod;
    exports.budgetSchedulePeriods = budgetSchedulePeriods;
    exports.readyToAssign = readyToAssign;
    const clampDay = (day) => {
        const n = typeof day === "number"
            ? day
            : typeof day === "string" && /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(day.trim())
                ? Number(day.trim())
                : Number.NaN;
        return Number.isFinite(n) ? Math.max(1, Math.min(28, Math.trunc(n))) : 1;
    };
    const pad = (n) => String(n).padStart(2, "0");
    const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
    /** True only for a real calendar date, so 2026-02-30 is rejected. */
    function isISODate(value) {
        if (typeof value !== "string" || !ISO_DATE.test(value))
            return false;
        const [year, month, day] = value.split("-").map(Number);
        const instant = new Date(Date.UTC(year, month - 1, day));
        return (instant.getUTCFullYear() === year &&
            instant.getUTCMonth() === month - 1 &&
            instant.getUTCDate() === day);
    }
    function isoDayInZone(date, timeZone = "Asia/Jerusalem") {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }).format(date);
    }
    function dayOf(value, timeZone) {
        if (value instanceof Date)
            return isoDayInZone(value, timeZone);
        return isISODate(value) ? value : isoDayInZone(new Date(), timeZone);
    }
    function lastDayOfMonth(year, month) {
        return new Date(Date.UTC(year, month, 0)).getUTCDate();
    }
    /**
     * The calendar month containing `now`, in the household's time zone. This is the default meaning of
     * "this month" on transactions, the dashboard, reports and `/api/summary`.
     */
    function calendarMonthRange(now, timeZone) {
        const iso = dayOf(now, timeZone);
        const [year, month] = iso.split("-").map(Number);
        const key = `${year}-${pad(month)}`;
        return { key, from: `${key}-01`, to: `${key}-${pad(lastDayOfMonth(year, month))}` };
    }
    /**
     * The workspace budget period containing `anchor`. `anchor` may be an ISO day or a YYYY-MM key.
     * Budget screens pass this explicitly; every other screen uses `calendarMonthRange`.
     */
    function budgetPeriodRange(startDay, anchor) {
        if (typeof anchor === "string" && /^\d{4}-\d{2}$/.test(anchor)) {
            return budgetMonthByKey(startDay, anchor);
        }
        return budgetMonthRange(startDay, dayOf(anchor));
    }
    const monthName = (iso) => {
        const [year, month] = iso.split("-").map(Number);
        return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
            month: "long",
            timeZone: "UTC",
        });
    };
    /**
     * One contract for every "this month" caller. Explicit from/to are honoured as given (a reversed
     * range is sorted); with only one endpoint the range is that calendar month side. With neither, the
     * current calendar month is used. `basis: "budget"` opts a budget screen into the workspace period.
     */
    function resolvePeriod(input = {}) {
        const now = input.now ?? new Date();
        const nowIso = dayOf(now, input.timeZone);
        const basis = input.basis === "budget" ? "budget" : "calendar";
        const from = isISODate(input.from) ? input.from : null;
        const to = isISODate(input.to) ? input.to : null;
        if (basis === "budget") {
            const schedule = input.schedule ??
                normalizeBudgetSchedule({ kind: "monthly", anchorDay: input.monthStartDay ?? 1, weekStart: 0 }, input.monthStartDay ?? 1);
            if (schedule.kind === "monthly") {
                const range = budgetPeriodRange(schedule.anchorDay, from ?? to ?? nowIso);
                return { ...range, basis, label: monthName(range.from) };
            }
            const period = budgetSchedulePeriod(schedule, from ?? to ?? nowIso, 0);
            return {
                key: period.key,
                from: period.from,
                to: period.to,
                basis,
                label: period.key,
            };
        }
        let resolvedFrom;
        let resolvedTo;
        if (from && to) {
            resolvedFrom = from <= to ? from : to;
            resolvedTo = from <= to ? to : from;
        }
        else if (from) {
            const month = calendarMonthRange(from);
            resolvedFrom = from;
            resolvedTo = month.to;
        }
        else if (to) {
            const month = calendarMonthRange(to);
            resolvedFrom = month.from;
            resolvedTo = to;
        }
        else {
            const month = calendarMonthRange(nowIso);
            resolvedFrom = month.from;
            resolvedTo = month.to;
        }
        const firstMonth = resolvedFrom.slice(0, 7);
        const lastMonth = resolvedTo.slice(0, 7);
        const label = firstMonth === lastMonth
            ? monthName(resolvedFrom)
            : `${monthName(resolvedFrom)} - ${monthName(resolvedTo)}`;
        return { key: firstMonth, from: resolvedFrom, to: resolvedTo, basis, label };
    }
    /** The active period for a plan at `now` (or `now` shifted by whole periods). */
    function activeBudgetPeriodOf(plan, now, offset = 0) {
        const schedule = budgetScheduleOf(plan);
        const today = typeof now === "string" ? dayOf(now) : dayOf(now);
        const period = budgetSchedulePeriod(schedule, today, offset);
        const label = schedule.kind === "monthly" ? monthName(period.from) : period.key;
        return { schedule, period, basis: "budget", label };
    }
    /** The period that starts in the calendar month `key`. */
    exports.shiftBudgetMonthKey = period_1.shiftBudgetMonthKey;
    /** The period that starts in the calendar month `key`. */
    function budgetMonthByKey(startDay, key) {
        return (0, period_1.budgetMonthByKey)(startDay, key);
    }
    /** The period containing `today`, shifted back `offset` periods (0 = current). */
    function budgetMonthRange(startDay, today, offset = 0) {
        return (0, period_1.budgetMonthRange)(startDay, today, offset);
    }
    /** How much of the period has passed, 0..100. A period that has not started reads 0. */
    function elapsedPercent(today, from, to) {
        if (today <= from)
            return 0;
        if (today >= to)
            return 100;
        const total = (0, balance_forecast_1.dayDiff)(from, to) + 1;
        const done = (0, balance_forecast_1.dayDiff)(from, today) + 1;
        return Math.min(100, Math.max(0, (done / total) * 100));
    }
    /** Whole days still left in the period, today included. */
    function daysLeft(today, to) {
        return Math.max(0, (0, balance_forecast_1.dayDiff)(today, to) + 1);
    }
    exports.ROLLOVER_RULES = ["none", "positive", "negative", "both"];
    const isRolloverRule = (value) => typeof value === "string" && exports.ROLLOVER_RULES.includes(value);
    exports.isRolloverRule = isRolloverRule;
    /**
     * What carries into the next period. Capped at one period's budget in each direction, so a single
     * mistake cannot blow up or fully fund the next month.
     */
    function carryAmount(rule, leftover, base) {
        if (rule === "none" || base <= 0 || !Number.isFinite(leftover))
            return 0;
        const value = rule === "positive"
            ? Math.max(0, leftover)
            : rule === "negative"
                ? Math.min(0, leftover)
                : leftover;
        const capped = Math.max(-base, Math.min(base, value));
        return Math.round(capped * 100) / 100;
    }
    /** The effective budget for a category in a period: its base, what carried in, and any moves. */
    function effectiveBudget(base, carryIn, moves = 0) {
        return Math.max(0, Math.round((base + carryIn + moves) * 100) / 100);
    }
    // ---- Budget schedules (099/4?) -------------------------------------------
    // A household can budget by its salary month, by week or by half-month. Period keys stay strings;
    // budget_periods.from/to remain the source of the dates, so no foreign key depends on the key format.
    const BUDGET_SCHEDULE_KINDS = ["monthly", "weekly", "biweekly", "semimonthly"];
    const ISO_DAY = 86_400_000;
    function normalizeBudgetSchedule(input, monthStartDay = 1) {
        const record = (input ?? {});
        const kind = BUDGET_SCHEDULE_KINDS.includes(record.kind)
            ? record.kind
            : "monthly";
        return {
            kind,
            anchorDay: clampDay(record.anchorDay ?? monthStartDay),
            weekStart: Number.isInteger(record.weekStart) && record.weekStart >= 0 && record.weekStart <= 6
                ? record.weekStart
                : 0,
        };
    }
    /** The schedule of a plan; an old plan with only monthStartDay keeps its monthly boundary. */
    function budgetScheduleOf(plan) {
        return normalizeBudgetSchedule(plan?.budgetSchedule, plan?.monthStartDay ?? 1);
    }
    function weekday(date) {
        const [y, m, d] = date.split("-").map(Number);
        return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    }
    function isoWeek(date) {
        const [y, m, d] = date.split("-").map(Number);
        const instant = new Date(Date.UTC(y, m - 1, d));
        const dayNumber = (instant.getUTCDay() + 6) % 7; // Monday = 0
        instant.setUTCDate(instant.getUTCDate() - dayNumber + 3); // Thursday of this ISO week
        const firstThursday = new Date(Date.UTC(instant.getUTCFullYear(), 0, 4));
        const firstDay = (firstThursday.getUTCDay() + 6) % 7;
        firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDay + 3);
        return {
            year: instant.getUTCFullYear(),
            week: 1 + Math.round((instant.getTime() - firstThursday.getTime()) / (7 * ISO_DAY)),
        };
    }
    const weekKey = (start) => {
        const { year, week } = isoWeek(start);
        return `${year}-W${String(week).padStart(2, "0")}`;
    };
    function periodForDate(schedule, today, offset) {
        if (schedule.kind === "monthly") {
            const range = budgetMonthRange(schedule.anchorDay, today, offset);
            return { key: range.key, from: range.from, to: range.to };
        }
        if (schedule.kind === "weekly" || schedule.kind === "biweekly") {
            const start = (0, balance_forecast_1.addDays)(today, -((weekday(today) - schedule.weekStart + 7) % 7) +
                offset * (schedule.kind === "weekly" ? 7 : 14));
            const aligned = schedule.kind === "biweekly" &&
                Math.floor(Date.parse(`${start}T00:00:00Z`) / (7 * ISO_DAY)) % 2 !== 0
                ? (0, balance_forecast_1.addDays)(start, -7)
                : start;
            const end = (0, balance_forecast_1.addDays)(aligned, schedule.kind === "weekly" ? 6 : 13);
            const prefix = schedule.kind === "weekly" ? "W:" : "B:";
            return { key: `${prefix}${weekKey(aligned)}`, from: aligned, to: end };
        }
        // Semi-monthly: A starts on anchorDay and runs 14 days; B runs from day 15 of that cycle to
        // the day before the next anchorDay. A can spill into the next calendar month when anchorDay
        // is late, so classify by date against the neighbouring anchors instead of by day-of-month.
        const [y, m] = today.split("-").map(Number);
        const anchorStart = (0, balance_forecast_1.monthDay)(y, m - 1, schedule.anchorDay);
        const prevStart = (0, balance_forecast_1.monthDay)(y, m - 2, schedule.anchorDay);
        const prev = new Date(Date.UTC(y, m - 2, 1));
        const prevYear = prev.getUTCFullYear();
        const prevMonth0 = prev.getUTCMonth();
        let baseYear;
        let baseMonth0;
        let part;
        if (today >= anchorStart) {
            baseYear = y;
            baseMonth0 = m - 1;
            part = today < (0, balance_forecast_1.addDays)(anchorStart, 14) ? 0 : 1;
        }
        else if (today < (0, balance_forecast_1.addDays)(prevStart, 14)) {
            baseYear = prevYear;
            baseMonth0 = prevMonth0;
            part = 0;
        }
        else {
            baseYear = prevYear;
            baseMonth0 = prevMonth0;
            part = 1;
        }
        const index = (baseYear * 12 + baseMonth0) * 2 + part + offset;
        const monthIndex = Math.floor(index / 2);
        const year = Math.floor(monthIndex / 12);
        const month0 = ((monthIndex % 12) + 12) % 12;
        const periodPart = ((index % 2) + 2) % 2;
        const anchor = (0, balance_forecast_1.monthDay)(year, month0, schedule.anchorDay);
        const from = periodPart === 0 ? anchor : (0, balance_forecast_1.addDays)(anchor, 14);
        const to = periodPart === 0
            ? (0, balance_forecast_1.addDays)(from, 13)
            : (0, balance_forecast_1.addDays)((0, balance_forecast_1.monthDay)(year, month0 + 1, schedule.anchorDay), -1);
        return {
            key: `S:${year}-${String(month0 + 1).padStart(2, "0")}-${periodPart === 0 ? "A" : "B"}`,
            from,
            to,
        };
    }
    /** The period containing `today`, shifted by whole periods (0 = current). */
    function budgetSchedulePeriod(schedule, today, offset = 0) {
        return periodForDate(normalizeBudgetSchedule(schedule), today, offset);
    }
    /** The next `count` periods starting at the current one, for assigning ahead. */
    function budgetSchedulePeriods(schedule, today, count = 12) {
        return Array.from({ length: count }, (_, i) => budgetSchedulePeriod(schedule, today, i));
    }
    /**
     * Ready to Assign = income in the period minus the lines' base amounts. Carry-in is deliberately
     * excluded: it is last period's money already assigned, not new income. A negative value is shown
     * in red and does not block assigning.
     */
    function readyToAssign(income, lines) {
        const assigned = lines.reduce((sum, line) => sum + line.base, 0);
        return Math.round((income - assigned) * 100) / 100;
    }
});
/**
 * Category color families. Each top-level group owns one OKLCH hue; its subcategories are
 * the same hue at stepped lightness (plus a small hue nudge after six), so siblings stay
 * distinguishable but read as one family. Pure, shared by the server and the client.
 */
define("packages/core/src/category-colors", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.hexToOklch = hexToOklch;
    exports.childColor = childColor;
    exports.familySwatches = familySwatches;
    const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    function hexToOklch(hex) {
        const n = Number.parseInt(hex.replace("#", "").slice(0, 6), 16);
        const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255));
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
        const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
        const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
        const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
        const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
        return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
    }
    function oklchToRgb({ l: L, c, h }) {
        const A = c * Math.cos((h * Math.PI) / 180), B = c * Math.sin((h * Math.PI) / 180);
        const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
        const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
        const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
        return [
            4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ];
    }
    /** #RRGGBB for an OKLCH color; chroma is lowered until it fits sRGB so the hue holds. */
    function oklchToHex(color) {
        let c = color.c, rgb = oklchToRgb(color);
        while (c > 0 && rgb.some((v) => v < -1e-4 || v > 1 + 1e-4))
            rgb = oklchToRgb({ ...color, c: (c = Math.max(0, c - 0.005)) });
        return ("#" +
            rgb
                .map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255)
                .toString(16)
                .padStart(2, "0"))
                .join("")
                .toUpperCase());
    }
    /** Subcategory lightness bands: 0.60-0.84 reads as a pastel dot on white and on the dark card. */
    const CHILD_L = [0.68, 0.8, 0.6, 0.74, 0.84, 0.64];
    const CHILD_H = [0, 14, -14];
    /** Default color of the `index`-th subcategory (0-based, in creation order) of a group. */
    function childColor(parentHex, index) {
        const p = hexToOklch(parentHex);
        const i = Math.max(0, Math.floor(index));
        return oklchToHex({
            l: CHILD_L[i % CHILD_L.length],
            c: p.c,
            h: p.h + CHILD_H[Math.floor(i / CHILD_L.length) % CHILD_H.length],
        });
    }
    /** Swatches offered when creating a subcategory: the group's family. */
    function familySwatches(parentHex, count = CHILD_L.length) {
        return Array.from({ length: count }, (_, i) => childColor(parentHex, i));
    }
});
define("src/lib/category-colors", ["require", "exports", "packages/core/src/category-colors"], function (require, exports, category_colors_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    /**
     * Category colors now live in `@penny/core/category-colors` so the v3 repository and the UI share
     * one palette and one child-shade algorithm. This module stays as the app-facing re-export.
     */
    __exportStar(category_colors_1, exports);
});
define("src/lib/pet-skins", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.SKIN_VARIANTS = exports.PET_SKIN_LOOKS = void 0;
    /** The BoopFace 0.8.0 skin catalog (node_modules/boopface/src/skins/catalog.js): one look per series,
     * so a household picks a material and the colour then picks the shade inside it. */
    exports.PET_SKIN_LOOKS = [
        { id: "101", series: "glaze" },
        { id: "201", series: "ice" },
        { id: "301", series: "gummy" },
        { id: "401", series: "candy" },
        { id: "501", series: "acrylic" },
        { id: "601", series: "jelly" },
        { id: "701", series: "gradient" },
        { id: "801", series: "frosted" },
        { id: "901", series: "metal" },
        { id: "1001", series: "gem" },
        { id: "1101", series: "wood" },
        { id: "1201", series: "ball" },
        { id: "1301", series: "gloss" },
        { id: "1401", series: "fabric" },
        { id: "1501", series: "food" },
        { id: "1601", series: "nature" },
        { id: "1701", series: "pattern" },
    ];
    /** Every skin in a series with its main colour; skinFor picks the variant closest to the chosen colour. */
    exports.SKIN_VARIANTS = {
        "101": {
            "101": "#39434f",
            "102": "#2c98e2",
            "103": "#40c49b",
            "104": "#ec77ac",
            "105": "#f4b053",
            "106": "#aa83ef",
        },
        "201": {
            "201": "#bfd2e9",
            "202": "#d7f0e5",
            "203": "#f5dfe9",
            "204": "#f4e9d2",
            "205": "#e8e1f6",
            "206": "#f6fbff",
        },
        "301": {
            "301": "#619bff",
            "302": "#ff6961",
            "303": "#92ec55",
            "304": "#b561ff",
            "305": "#ff61b0",
            "306": "#ffa159",
            "307": "#80d9ff",
            "308": "#9bb8c5",
            "309": "#ff1f1f",
            "310": "#27ecbb",
            "311": "#ffd642",
            "312": "#61c876",
        },
        "401": {
            "401": "#337aff",
            "402": "#ff3a33",
            "403": "#15d42e",
            "404": "#a033ff",
            "405": "#ff3392",
            "406": "#ff862a",
        },
        "501": {
            "501": "#2f7cf6",
            "502": "#f6362f",
            "503": "#1bbf31",
            "504": "#f6d82f",
            "505": "#992ff6",
            "506": "#f62f92",
            "507": "#428eff",
            "508": "#ff4842",
            "509": "#16e332",
            "510": "#a742ff",
            "511": "#ff429a",
            "512": "#ff8f39",
        },
        "601": {
            "601": "#2a67d0",
            "602": "#d0302a",
            "603": "#62d02a",
            "604": "#832ad0",
            "605": "#d02a7d",
            "606": "#de9259",
            "607": "#4034c9",
            "608": "#c93934",
            "609": "#6ab237",
            "610": "#c93459",
            "611": "#3497c9",
            "612": "#c534c9",
        },
        "701": {
            "701": "#3cc3e0",
            "702": "#7bd389",
            "703": "#e0c73c",
            "704": "#c592f1",
            "705": "#fe4d9d",
            "706": "#92c9f1",
            "707": "#eaf2ff",
            "708": "#fdeaf0",
            "709": "#ece6ff",
            "710": "#fff2a8",
            "711": "#dff1ff",
            "712": "#cdf3e5",
        },
        "801": {
            "801": "#eff5f7",
            "802": "#d3dbdf",
            "803": "#d3dbdf",
            "804": "#d3dbdf",
            "805": "#abbac3",
            "806": "#7e97a8",
        },
        "901": {
            "901": "#f0e4c5",
            "902": "#d4a446",
            "903": "#e19991",
            "904": "#d29c7e",
            "905": "#ec9969",
            "906": "#ff9962",
            "907": "#b5ac51",
            "908": "#97aac2",
            "909": "#cacdd2",
            "910": "#cebb97",
            "911": "#86bfdc",
            "912": "#8ea0ff",
            "913": "#ce88ff",
            "914": "#be5f7e",
            "915": "#76bab7",
            "916": "#588272",
            "917": "#c1bcb4",
            "918": "#86748f",
            "919": "#e5ccd1",
            "920": "#b8c2ac",
            "921": "#c8bfdb",
            "922": "#7e868e",
            "923": "#ac604d",
            "924": "#a65c30",
            "925": "#7f6f39",
            "926": "#353e46",
            "927": "#f0f3f3",
            "928": "#d5dde0",
            "929": "#9baab4",
            "930": "#647987",
        },
        "1001": {
            "1001": "#313a47",
            "1002": "#2c4381",
            "1003": "#2f6d5b",
            "1004": "#f2a73c",
            "1005": "#d0243f",
            "1006": "#2a6fd6",
            "1007": "#1fae74",
            "1008": "#313a47",
            "1009": "#f5f4ec",
            "1010": "#d9997d",
            "1011": "#f1e7d7",
            "1012": "#eee5d3",
        },
        "1101": {
            "1101": "#e4c999",
            "1102": "#cea065",
            "1103": "#865b3c",
            "1104": "#a65d42",
            "1105": "#42382d",
            "1106": "#cfad76",
        },
        "1201": {
            "1201": "#24262b",
            "1202": "#ed8836",
            "1203": "#f07a1e",
            "1204": "#8f4a22",
            "1205": "#d7f43a",
            "1206": "#f6f1e6",
            "1207": "#f3eee0",
            "1208": "#eef55a",
            "1209": "#b52a22",
            "1210": "#f6f6f4",
        },
        "1301": {
            "1301": "#92c9f1",
            "1302": "#ecd8e6",
            "1303": "#c5b6f5",
            "1304": "#b6e9f2",
            "1305": "#bfe6ed",
        },
        "1401": {
            "1401": "#18517c",
            "1402": "#ab784c",
            "1403": "#b5809b",
            "1404": "#353a57",
            "1405": "#ef899e",
            "1406": "#bcabd5",
            "1407": "#394f71",
            "1408": "#f3bfb9",
            "1409": "#f5b267",
            "1410": "#eee5d3",
            "1411": "#a82d30",
            "1412": "#ceb574",
        },
        "1501": {
            "1501": "#f4a2bf",
            "1502": "#f4f0e6",
            "1503": "#ea5353",
            "1504": "#ef899e",
            "1505": "#bdd574",
            "1506": "#f6d657",
            "1507": "#f5b267",
            "1508": "#f6f4ec",
            "1509": "#8a6046",
            "1510": "#f5b267",
            "1511": "#efcf61",
            "1512": "#ef899e",
        },
        "1601": {
            "1601": "#f6f6f4",
            "1602": "#25252a",
            "1603": "#cfeeb2",
            "1604": "#ffeaf2",
            "1605": "#a9c568",
            "1606": "#45277f",
            "1607": "#96c953",
            "1608": "#86bfe0",
            "1609": "#3f648e",
            "1610": "#b9bbb4",
            "1611": "#394f71",
            "1612": "#2a1673",
        },
        "1701": {
            "1701": "#8c72d9",
            "1702": "#2c3639",
            "1703": "#477ebc",
            "1704": "#e6c7b0",
            "1705": "#235347",
            "1706": "#8e9e75",
            "1707": "#519a98",
            "1708": "#394f71",
            "1709": "#bcabd5",
            "1710": "#e4d5b3",
            "1711": "#b9bbb4",
            "1712": "#394f71",
            "1713": "#ff5d84",
            "1714": "#fbfaf7",
            "1715": "#ffb3c7",
            "1716": "#fbfaf7",
            "1717": "#24242f",
        },
    };
});
/** Pocket Pal: a small household pet whose mood comes from the finances. Pure. */
define("src/lib/pet", ["require", "exports", "src/lib/category-colors", "src/lib/finance-period", "src/lib/pet-skins"], function (require, exports, category_colors_2, finance_period_1, pet_skins_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.PET_ACTION = exports.PET_COLORS = exports.PET_SKINS = exports.PET_SIZES = exports.petToday = exports.petNeedsCare = exports.petTodo = exports.petKey = void 0;
    exports.petLines = petLines;
    exports.petMood = petMood;
    exports.petSnoozeUntil = petSnoozeUntil;
    exports.petSnooze = petSnooze;
    exports.skinFor = skinFor;
    exports.parsePet = parsePet;
    /** Each stat is simply fine or needs care, with the reason; the order is also the "what to do next" priority. */
    function petLines(i) {
        const pace = i.budget && i.budget > 0 && i.spent != null
            ? i.spent / (i.budget * Math.max(i.elapsed, 0.05))
            : null;
        const months = Math.round((i.emergencyMonths ?? 0) * 10) / 10;
        const rate = i.savingsRate == null ? null : Math.round(i.savingsRate * 100);
        return [
            i.overdraftAmount && i.overdraftAmount > 0
                ? {
                    stat: "health",
                    ok: false,
                    reason: "overdraftAmount",
                    vars: { amount: Math.round(i.overdraftAmount) },
                }
                : { stat: "health", ok: !i.overdraft, reason: i.overdraft ? "overdraft" : "noOverdraft" },
            pace == null
                ? { stat: "food", ok: true, reason: "noBudget" }
                : {
                    stat: "food",
                    ok: pace <= 1.1,
                    reason: pace <= 1.1 ? "onPace" : "overPace",
                    vars: { pct: Math.round((pace - 1) * 100) },
                },
            {
                stat: "tidy",
                ok: i.uncategorized === 0,
                reason: i.uncategorized ? "messy" : "tidy",
                vars: { n: i.uncategorized },
            },
            {
                stat: "energy",
                ok: months >= i.targetMonths / 2,
                reason: "runway",
                vars: { months, target: i.targetMonths },
            },
            rate == null
                ? { stat: "joy", ok: true, reason: "noSaving" }
                : { stat: "joy", ok: rate >= 10, reason: "saving", vars: { rate } },
        ];
    }
    /** Never sleepy: with an overdraft or several issues it looks in with care. */
    function petMood(lines) {
        const bad = lines.filter((l) => !l.ok);
        if (bad.length >= 3 || bad.some((l) => l.stat === "health"))
            return "caring";
        if (bad.some((l) => l.stat === "food"))
            return "hungry";
        return bad.length ? "ok" : "happy";
    }
    /** Snooze/dismiss key: the stat and why, so a new kind of issue on the same stat shows again. */
    const petKey = (l) => `${l.stat}:${l.reason}`;
    exports.petKey = petKey;
    /** What needs care now, most important first, minus anything snoozed past `today` (YYYY-MM-DD). */
    const petTodo = (lines, snooze = {}, today = (0, exports.petToday)()) => lines.filter((l) => !l.ok && !((snooze[(0, exports.petKey)(l)] ?? "") > today));
    exports.petTodo = petTodo;
    /** The "+n" badge on the face (none at 0): only items not snoozed or dismissed. */
    const petNeedsCare = (lines, snooze, today) => (0, exports.petTodo)(lines, snooze, today).length;
    exports.petNeedsCare = petNeedsCare;
    const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const petToday = (now = new Date()) => ymd(now);
    exports.petToday = petToday;
    /** Hidden until (exclusive): "day" = tomorrow, "week" = in 7 days, "dismiss" = the 1st of next month (it comes back if still true). */
    function petSnoozeUntil(kind, now = new Date()) {
        if (kind === "dismiss")
            return ymd(new Date(now.getFullYear(), now.getMonth() + 1, 1));
        return ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + (kind === "day" ? 1 : 7)));
    }
    /** Adds one snooze and drops expired ones, so the stored map stays small. */
    function petSnooze(snooze, key, until, today) {
        return Object.fromEntries([...Object.entries(snooze).filter(([, u]) => u > today), [key, until]]);
    }
    exports.PET_SIZES = { s: 120, m: 180, l: 250 };
    /** Every look BoopFace ships, one per series (full build, loaded only when one is picked). */
    exports.PET_SKINS = pet_skins_1.PET_SKIN_LOOKS.map((l) => l.id);
    /** One swatch per named colour (the order is the row in the picker); anything else goes through the colour input. */
    exports.PET_COLORS = [
        "#0a84ff",
        "#30d158",
        "#ff9f0a",
        "#ff375f",
        "#bf5af2",
        "#64d2ff",
        "#ffd60a",
        "#5e5ce6",
        "#00c7be",
        "#a2845e",
        "#ff6482",
        "#8e8e93",
    ];
    /** The variant of a look closest to the picked colour, so two people with the same look but different colours get different Pips. */
    function skinFor(skin, color) {
        const variants = pet_skins_1.SKIN_VARIANTS[skin];
        if (!variants || !/^#[0-9a-f]{6}$/i.test(color))
            return skin;
        const lab = (hex) => {
            const o = (0, category_colors_2.hexToOklch)(hex);
            const r = (o.h * Math.PI) / 180;
            return [o.l, o.c * Math.cos(r), o.c * Math.sin(r)];
        };
        const want = lab(color);
        let best = skin, bestD = Infinity;
        for (const [id, hex] of Object.entries(variants)) {
            const d = lab(hex).reduce((sum, v, i) => sum + (i ? 2 : 1) * (v - want[i]) ** 2, 0); // hue and chroma weigh more than lightness
            if (d < bestD) {
                bestD = d;
                best = id;
            }
        }
        return best;
    }
    /** On unless the household turned it off. */
    function parsePet(raw) {
        const r = (raw && typeof raw === "object" ? raw : {});
        return {
            enabled: r.enabled !== false,
            name: typeof r.name === "string" ? r.name.trim().slice(0, 24) : "",
            color: typeof r.color === "string" && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color.toLowerCase() : "",
            size: typeof r.size === "string" && Object.hasOwn(exports.PET_SIZES, r.size) ? r.size : "m",
            skin: exports.PET_SKINS.includes(r.skin) ? String(r.skin) : "",
            roundness: typeof r.roundness === "number" && Number.isFinite(r.roundness)
                ? Math.min(100, Math.max(0, Math.round(r.roundness)))
                : null,
            snooze: Object.fromEntries(Object.entries(r.snooze && typeof r.snooze === "object" ? r.snooze : {})
                .filter(([k, v]) => /^[a-z]+:[a-zA-Z]+$/.test(k) && (0, finance_period_1.isISODate)(v))
                .slice(0, 20)),
        };
    }
    /** BoopFace action for each mood (the face's own animation set). */
    exports.PET_ACTION = {
        happy: "success",
        ok: "idle",
        hungry: "wary",
        caring: "inspect",
    };
});
define("src/lib/plan", ["require", "exports", "src/lib/kids", "src/lib/finance-period", "src/lib/pet", "src/lib/project-balance"], function (require, exports, kids_1, finance_period_2, pet_1, project_balance_2) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.DEFAULT_PLAN = exports.EMPTY_PROFILE = exports.HOME_STYLES = exports.CLASS_OF = exports.ALLOCATION_CLASSES = exports.GOAL_COLORS = exports.BENCHMARK_FEES = exports.projectBalance = void 0;
    exports.feeCost = feeCost;
    exports.debtPayoff = debtPayoff;
    exports.goalMonthly = goalMonthly;
    exports.goalReachMonth = goalReachMonth;
    exports.defaultHomeStyle = defaultHomeStyle;
    exports.keepHomeStyle = keepHomeStyle;
    exports.profileEffects = profileEffects;
    exports.wantsExplanations = wantsExplanations;
    exports.parsePlan = parsePlan;
    Object.defineProperty(exports, "projectBalance", { enumerable: true, get: function () { return project_balance_2.projectBalance; } });
    /** Advisor checks on top of net worth: fees, debts, goals, allocation. Pure functions so they can be tested. */
    /**
     * Typical competitive fees in Israel (% a year), used as the "market" comparison. Rough reference points,
     * not quotes: pension from deposit and balance, study and provident funds on balance only.
     */
    // Pension: the fee locked for 10 years in the CMA-selected default funds (kranot bererat mechdal), 1% / 0.22% (CMA tender, 2024; per funder.co.il and bizportal.co.il, checked Nov 2026).
    // Study/provident: 0.6% of balance, a typical negotiated level; the median charged in 2025 was lower, about 0.18% (study) and 0.16% (investment gemel)
    // per the 2025 direct-expenses report as quoted by TheMarker's fee calculator, so 0.6% is a lenient bar. Caps are in il-defaults.
    exports.BENCHMARK_FEES = {
        pension: { deposit: 1, balance: 0.22 },
        study_fund: { deposit: 0, balance: 0.6 },
        provident: { deposit: 0, balance: 0.6 },
    };
    /** What your fees cost by retirement compared with benchmark fees (positive = you lose that much). */
    function feeCost(type, balance, monthlyDeposit, years, feeDepositPct, feeBalancePct, grossReturn = 0.05, 
    /** Peer medians from the fund's public data, when the asset is linked to a fund. */
    peers) {
        const bench = peers ?? exports.BENCHMARK_FEES[type];
        if (!bench || !Number.isFinite(years) || years <= 0)
            return null;
        const yours = (0, project_balance_2.projectBalance)(balance, monthlyDeposit, years, grossReturn, feeDepositPct, feeBalancePct);
        const benchmark = (0, project_balance_2.projectBalance)(balance, monthlyDeposit, years, grossReturn, Math.min(feeDepositPct, bench.deposit), Math.min(feeBalancePct, bench.balance));
        return { yours, benchmark, cost: benchmark - yours };
    }
    /** Months to pay off a debt and the interest paid; null if the payment doesn't cover the interest. */
    function debtPayoff(balance, ratePct, payment) {
        const r = ratePct / 100 / 12;
        if (!Number.isFinite(balance) || !Number.isFinite(ratePct) || !Number.isFinite(payment))
            return null;
        if (balance <= 0)
            return { months: 0, interest: 0 };
        if (payment <= balance * r)
            return null;
        let b = balance;
        let interest = 0;
        let months = 0;
        while (b > 0.005 && months < 1200) {
            const i = b * r;
            interest += i;
            b = b + i - payment;
            months++;
        }
        return { months, interest };
    }
    /** Monthly saving needed to reach a goal by its date (0 if already funded; the whole gap if the date has passed). */
    function goalMonthly(target, saved, targetDate, today) {
        const gap = target - saved;
        if (gap <= 0)
            return 0;
        const [y, m] = targetDate.split("-").map(Number);
        const months = (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth());
        return months > 0 ? gap / months : gap;
    }
    /** A custom goal's look, from a fixed palette so the server can validate it. */
    exports.GOAL_COLORS = ["indigo", "green", "amber", "orange", "red"];
    /** Month (YYYY-MM) a goal is reached when saving `monthly` every month from now; null without a positive monthly amount. */
    function goalReachMonth(target, saved, monthly, today) {
        if (!monthly || monthly <= 0)
            return null;
        const d = new Date(today.getFullYear(), today.getMonth() + Math.max(0, Math.ceil((target - saved) / monthly)), 1);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    }
    exports.ALLOCATION_CLASSES = ["equity", "bonds", "cash"];
    /** Which liquid asset types count toward each class of the target allocation. */
    exports.CLASS_OF = {
        stock: "equity",
        fund: "equity",
        crypto: "equity",
        metal: "equity",
        study_fund: "equity",
        provident: "equity",
        bond: "bonds",
        cash: "cash",
        deposit: "cash",
    };
    exports.HOME_STYLES = ["companion", "classic"];
    /** Existing users (onboarded or with data) keep today's Home; only brand-new ones get the companion. */
    function defaultHomeStyle(onboarded, hasTransactions) {
        return onboarded || hasTransactions ? "classic" : "companion";
    }
    /** A client plan without a valid homeStyle keeps the stored one instead of resetting to the default. */
    function keepHomeStyle(raw, stored) {
        return pick(exports.HOME_STYLES, raw?.homeStyle) ?? stored;
    }
    const SITUATIONS = ["student", "employee", "selfEmployed", "family", "retired"];
    const GOALS = ["control", "save", "overdraft", "invest"];
    const CONFIDENCE = ["beginner", "intermediate", "advanced"];
    const DETAIL = ["simple", "standard", "detailed"];
    exports.EMPTY_PROFILE = {
        situation: null,
        householdSize: null,
        goal: null,
        goalNote: "",
        confidence: null,
        detail: null,
        onboarded: false,
    };
    /** The plan changes the answers drive: beginners or "simple" get simple mode, advanced or "detailed" get the full views. */
    function profileEffects(p) {
        const simple = p.detail === "simple" || (p.detail == null && p.confidence === "beginner");
        const dense = p.detail === "detailed" || (p.detail == null && p.confidence === "advanced");
        return simple ? { simpleMode: true } : dense ? { simpleMode: false } : {};
    }
    /** Show extra explanations (page purposes, hints): beginners, or anyone in simple mode. */
    function wantsExplanations(plan) {
        return (plan.profile.confidence === "beginner" || (plan.profile.confidence == null && plan.simpleMode));
    }
    const pick = (list, v) => list.includes(v) ? v : null;
    exports.DEFAULT_PLAN = {
        monthStartDay: 1,
        budgetSchedule: (0, finance_period_2.normalizeBudgetSchedule)(undefined, 1),
        birthYear: null,
        retirementAge: 67,
        emergencyMonths: 6,
        allocation: { equity: 70, bonds: 20, cash: 10 },
        taxDone: {},
        simpleMode: false,
        razeMode: false,
        wheelPaging: false,
        checkin: { lastWeek: null, streak: 0 },
        events: [],
        profile: exports.EMPTY_PROFILE,
        homeStyle: "companion",
        kids: [],
        pet: (0, pet_1.parsePet)(undefined),
    };
    const numeric = (v) => {
        if (typeof v === "number")
            return v;
        if (typeof v === "string") {
            const trimmed = v.trim();
            if (/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed))
                return Number(trimmed);
        }
        return Number.NaN;
    };
    const finite = (v, limit) => {
        const n = numeric(v);
        return Number.isFinite(n) ? Math.max(-limit, Math.min(limit, Math.round(n))) : 0;
    };
    const int = (v, min, max, fallback) => {
        const n = numeric(v);
        return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
    };
    /** Validate a plan from the client or storage; unknown or bad fields fall back to defaults. */
    function parsePlan(raw) {
        const r = (raw ?? {});
        const a = (r.allocation ?? {});
        const t = (r.taxDone ?? {});
        const c = (r.checkin ?? {});
        const p = (r.profile ?? {});
        const monthStartDay = int(r.monthStartDay, 1, 28, exports.DEFAULT_PLAN.monthStartDay);
        return {
            monthStartDay,
            budgetSchedule: (0, finance_period_2.normalizeBudgetSchedule)(r.budgetSchedule, monthStartDay),
            birthYear: r.birthYear == null || r.birthYear === "" ? null : int(r.birthYear, 1920, 2015, 0) || null,
            retirementAge: int(r.retirementAge, 40, 80, exports.DEFAULT_PLAN.retirementAge),
            emergencyMonths: int(r.emergencyMonths, 1, 24, exports.DEFAULT_PLAN.emergencyMonths),
            allocation: Object.fromEntries(exports.ALLOCATION_CLASSES.map((c) => [c, int(a[c], 0, 100, exports.DEFAULT_PLAN.allocation[c])])),
            taxDone: Object.fromEntries(Object.entries(t)
                .filter(([k, v]) => /^[a-z_]{1,30}$/.test(k) && Number.isInteger(v))
                .slice(0, 20)),
            simpleMode: r.simpleMode === true,
            // Plans saved before the split kept one flag for both modes; the old simple-mode home was the raze one.
            razeMode: r.razeMode === true || (r.razeMode == null && r.simpleMode === true),
            wheelPaging: r.wheelPaging === true,
            checkin: {
                lastWeek: typeof c.lastWeek === "string" && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(c.lastWeek)
                    ? c.lastWeek
                    : null,
                streak: int(c.streak, 0, 1000, 0),
            },
            events: (Array.isArray(r.events) ? r.events : [])
                .filter((e) => !!e && typeof e === "object")
                .slice(0, 12)
                .map((e) => ({
                name: String(e.name ?? "").slice(0, 40),
                year: int(e.year, 2000, 2150, new Date().getFullYear()),
                amount: finite(e.amount, 100_000_000),
                monthlyChange: finite(e.monthlyChange, 1_000_000),
            })),
            profile: {
                situation: pick(SITUATIONS, p.situation),
                householdSize: int(p.householdSize, 1, 20, 0) || null,
                goal: pick(GOALS, p.goal),
                goalNote: typeof p.goalNote === "string" ? p.goalNote.trim().slice(0, 60) : "",
                confidence: pick(CONFIDENCE, p.confidence),
                detail: pick(DETAIL, p.detail),
                onboarded: p.onboarded === true,
            },
            homeStyle: pick(exports.HOME_STYLES, r.homeStyle) ?? exports.DEFAULT_PLAN.homeStyle,
            kids: (0, kids_1.parseKids)(r.kids),
            pet: (0, pet_1.parsePet)(r.pet),
        };
    }
});
define("src/lib/tools", ["require", "exports", "src/lib/plan", "src/lib/il-defaults", "src/lib/finite"], function (require, exports, plan_1, il_defaults_2, finite_2) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.CAPITAL_GAINS_TAX = void 0;
    exports.fundSwitch = fundSwitch;
    exports.gemelVsBroker = gemelVsBroker;
    exports.brokerOutcome = brokerOutcome;
    exports.bracketTax = bracketTax;
    exports.spitzer = spitzer;
    exports.rentVsBuy = rentVsBuy;
    exports.amendment190 = amendment190;
    exports.payoffVsInvest = payoffVsInvest;
    exports.rentalYield = rentalYield;
    exports.moneyMarket = moneyMarket;
    /** Fund switch: end balance with current vs alternative fees (positive diff = the alternative ends higher). */
    function fundSwitch(balance, monthly, years, grossReturn, current, alt) {
        const a = (0, plan_1.projectBalance)(balance, monthly, years, grossReturn, current.depositPct, current.balancePct);
        const b = (0, plan_1.projectBalance)(balance, monthly, years, grossReturn, alt.depositPct, alt.balancePct);
        return { current: a, alternative: b, diff: b - a };
    }
    /** Israeli capital gains tax on real gains, from the dated defaults. */
    exports.CAPITAL_GAINS_TAX = il_defaults_2.IL.capitalGainsTax;
    /**
     * Investment provident fund vs a self-managed brokerage account, after tax at the end.
     * Brokerage: 25% on real gains (deposits indexed to inflation). Gemel lump sum: 25% on nominal gains.
     * Gemel as a monthly annuity after 60: tax-free, so the full balance.
     */
    function gemelVsBroker(i) {
        const nonNegative = (value) => Math.max(0, (0, finite_2.finiteOrZero)(value));
        const months = Number.isFinite(i.years)
            ? Math.min(1200, Math.max(0, Math.round(i.years * 12)))
            : 0; // 100-year cap: huge typed years would freeze the page
        const gross = Math.max(-1, (0, finite_2.finiteOrZero)(i.grossReturn));
        const inflation = Math.max(-1, (0, finite_2.finiteOrZero)(i.inflation));
        const mGemel = Math.pow(Math.max(0, 1 + gross - nonNegative(i.gemelFeePct) / 100), 1 / 12) - 1;
        const mEtf = Math.pow(Math.max(0, 1 + gross - nonNegative(i.etfFeePct) / 100), 1 / 12) - 1;
        const mInf = Math.pow(1 + inflation, 1 / 12) - 1;
        const initial = nonNegative(i.initial);
        const monthly = nonNegative(i.monthly);
        const custody = nonNegative(i.custodyMonthly);
        let gemel = initial;
        let broker = initial;
        let basis = initial;
        let indexedBasis = initial;
        for (let m = 0; m < months; m++) {
            gemel = gemel * (1 + mGemel) + monthly;
            broker = Math.max(0, broker * (1 + mEtf) - custody) + monthly;
            indexedBasis = indexedBasis * (1 + mInf) + monthly;
            basis += monthly;
        }
        const brokerNet = broker - exports.CAPITAL_GAINS_TAX * Math.max(0, broker - indexedBasis);
        const gemelLump = gemel - exports.CAPITAL_GAINS_TAX * Math.max(0, gemel - basis);
        return { deposited: basis, broker: brokerNet, gemelLump, gemelAnnuity: gemel };
    }
    /** Value after `years` of buying `monthly` in `tradesPerMonth` trades through a broker, and the fees paid along the way. */
    function brokerOutcome(b, monthly, tradesPerMonth, years, grossReturn) {
        const nonNegative = (value) => Math.max(0, (0, finite_2.finiteOrZero)(value));
        const safeMonthly = nonNegative(monthly);
        const safeTrades = nonNegative(tradesPerMonth);
        const perTrade = nonNegative(b.perTrade);
        const pct = nonNegative(b.pct);
        const custody = nonNegative(b.custodyMonthly);
        const gross = Math.max(-1, (0, finite_2.finiteOrZero)(grossReturn));
        const r = Math.pow(1 + gross, 1 / 12) - 1;
        const months = Number.isFinite(years) ? Math.min(1200, Math.max(0, Math.round(years * 12))) : 0;
        let value = 0;
        let fees = 0;
        for (let m = 0; m < months; m++) {
            // 100-year cap, as above
            const fee = safeTrades * perTrade + (safeMonthly * pct) / 100 + custody;
            fees += fee;
            value = Math.max(0, value * (1 + r) + safeMonthly - fee);
        }
        return { value, fees };
    }
    /** Progressive tax from [upTo, rate] brackets. */
    function bracketTax(amount, brackets) {
        let tax = 0, from = 0;
        for (const [upTo, rate] of brackets) {
            if (amount <= from)
                break;
            tax += (Math.min(amount, upTo) - from) * rate;
            from = upTo;
        }
        return tax;
    }
    /** Monthly Spitzer (annuity) payment. */
    function spitzer(principal, annualRate, years) {
        const n = Math.max(1, Math.round(years * 12)), r = annualRate / 12;
        return principal <= 0 ? 0 : r === 0 ? principal / n : (principal * r) / (1 - (1 + r) ** -n);
    }
    /**
     * Rent vs buy, month by month. Whoever pays less each month invests the difference; the renter also
     * invests what the buyer paid upfront. Owner costs grow with rent. Ignores selling costs and taxes on gains.
     */
    function rentVsBuy(i) {
        const price = Math.max(0, (0, finite_2.finiteOrZero)(i.price));
        const down = Math.max(0, (0, finite_2.finiteOrZero)(i.down));
        const mortgageRate = Math.max(0, (0, finite_2.finiteOrZero)(i.mortgageRate));
        const mortgageYears = Math.max(0, (0, finite_2.finiteOrZero)(i.mortgageYears));
        const purchaseTax = Math.max(0, (0, finite_2.finiteOrZero)(i.purchaseTax));
        const oneOffs = Math.max(0, (0, finite_2.finiteOrZero)(i.oneOffs));
        const ownerMonthly = Math.max(0, (0, finite_2.finiteOrZero)(i.ownerMonthly));
        const appreciation = Math.max(-1, (0, finite_2.finiteOrZero)(i.appreciation));
        const rentStart = Math.max(0, (0, finite_2.finiteOrZero)(i.rent));
        const rentGrowth = Math.max(-1, (0, finite_2.finiteOrZero)(i.rentGrowth));
        const investReturn = Math.max(-1, (0, finite_2.finiteOrZero)(i.investReturn));
        const years = Math.max(0, (0, finite_2.finiteOrZero)(i.years));
        const loan = Math.max(0, price - down);
        const payment = spitzer(loan, mortgageRate, mortgageYears);
        const mr = mortgageRate / 12, ir = (1 + investReturn) ** (1 / 12) - 1;
        let balance = loan, home = price, buyPf = 0, rentPf = down + purchaseTax + oneOffs;
        let rent = rentStart, owner = ownerMonthly;
        const yearly = [];
        let breakEven = null;
        const firstMonth = { buy: payment + owner, rent };
        const months = Math.min(1200, Math.round(years * 12));
        for (let m = 1; m <= months; m++) {
            const pay = balance > 0.01 ? Math.min(payment, balance * (1 + mr)) : 0;
            balance = Math.max(0, balance * (1 + mr) - pay);
            const buyCost = pay + owner;
            buyPf = buyPf * (1 + ir) + Math.max(0, rent - buyCost);
            rentPf = rentPf * (1 + ir) + Math.max(0, buyCost - rent);
            home *= (1 + appreciation) ** (1 / 12);
            if (m % 12 === 0) {
                const y = { year: m / 12, buy: home - balance + buyPf, rent: rentPf };
                yearly.push(y);
                if (breakEven == null && y.buy >= y.rent)
                    breakEven = y.year;
                rent *= 1 + rentGrowth;
                owner *= 1 + rentGrowth;
            }
        }
        const last = yearly.at(-1) ?? {
            year: months / 12,
            buy: home - balance + buyPf,
            rent: rentPf,
        };
        return {
            payment,
            firstMonth,
            yearly,
            breakEven,
            buy: last.buy,
            rent: last.rent,
            diff: last.buy - last.rent,
        };
    }
    /** Amendment 190: tax-free monthly annuity vs lump sum taxed on the real gain. */
    function amendment190(i) {
        const monthly = i.annuityFactor > 0 ? i.balance / i.annuityFactor : 0;
        const taxSaved = Math.max(0, i.balance * Math.min(1, Math.max(0, i.realGainShare)) * i.lumpRealGainTax);
        const ageOk = i.age >= i.minAge;
        const pensionOk = i.qualifyingPension >= i.minQualifyingPension;
        return {
            monthly,
            taxSaved,
            lumpNet: i.balance - taxSaved,
            ageOk,
            pensionOk,
            eligible: ageOk && pensionOk,
        };
    }
    /**
     * A lump sum: prepay a loan or invest it, after `years`. Prepaying saves compound interest, tax-free;
     * investing earns the return, less 25% tax on nominal gains. Ignores prepayment fees (עמלת פירעון מוקדם).
     */
    function payoffVsInvest(lump, loanRate, investReturn, years) {
        const saved = lump * ((1 + loanRate) ** years - 1);
        const gain = lump * ((1 + investReturn) ** years - 1);
        const earned = gain - Math.max(0, gain) * exports.CAPITAL_GAINS_TAX;
        return { saved, earned, diff: earned - saved };
    }
    /** Rental property yields: gross, net of costs, and the cash return on your own money after the mortgage. */
    function rentalYield(i) {
        const payment = spitzer(Math.max(0, i.price - i.equity), i.rate, i.years);
        const cashflow = i.rent - i.costs - payment;
        return {
            gross: i.price > 0 ? (i.rent * 12) / i.price : 0,
            net: i.price > 0 ? ((i.rent - i.costs) * 12) / i.price : 0,
            cashOnCash: i.equity > 0 ? (cashflow * 12) / i.equity : 0,
            payment,
            cashflow,
        };
    }
    /** Money left in checking vs a money-market fund: fund value after fee and 25% tax on real gains. */
    function moneyMarket(amount, years, yieldPct, feePct, inflation) {
        const safeAmount = Math.max(0, (0, finite_2.finiteOrZero)(amount));
        const safeYears = Math.max(0, (0, finite_2.finiteOrZero)(years));
        const netYield = Math.max(-100, (0, finite_2.finiteOrZero)(yieldPct) - (0, finite_2.finiteOrZero)(feePct));
        const safeInflation = Math.max(-100, (0, finite_2.finiteOrZero)(inflation));
        const gross = safeAmount * (1 + netYield / 100) ** safeYears;
        const realBasis = safeAmount * (1 + safeInflation / 100) ** safeYears;
        const net = gross - exports.CAPITAL_GAINS_TAX * Math.max(0, gross - realBasis);
        return { net, gain: net - safeAmount };
    }
});
define("src/lib/calculators", ["require", "exports", "src/lib/tools"], function (require, exports, tools_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.RENO_COSTS = exports.CALC_SLUGS = void 0;
    exports.loan = loan;
    exports.mortgage = mortgage;
    exports.inflation = inflation;
    exports.savingsGoal = savingsGoal;
    exports.emergencyFund = emergencyFund;
    exports.split503020 = split503020;
    exports.leaseVsBuy = leaseVsBuy;
    exports.growth = growth;
    exports.payoffPlan = payoffPlan;
    exports.renovationBudget = renovationBudget;
    /** Spitzer loan: monthly payment, total paid and interest. A mortgage is the sum of its tracks. */
    function loan({ amount, ratePct, years }) {
        const monthly = (0, tools_1.spitzer)(amount, ratePct / 100, years);
        const total = amount > 0 ? monthly * Math.max(1, Math.round(years * 12)) : 0;
        return { monthly, total, interest: total - Math.max(0, amount) };
    }
    /** Mortgage of several tracks (prime, fixed…), each a simple Spitzer track. Ignores CPI linkage and prime changes. */
    function mortgage(tracks) {
        const parts = tracks.filter((t) => t.amount > 0).map(loan);
        const sum = (k) => parts.reduce((s, p) => s + p[k], 0);
        return { monthly: sum("monthly"), total: sum("total"), interest: sum("interest") };
    }
    /** What `amount` today buys after `years` of `inflationPct` a year, and what you'd need then to keep its value. */
    function inflation(amount, inflationPct, years) {
        const f = (1 + inflationPct / 100) ** years;
        return { realValue: amount / f, needed: amount * f };
    }
    /** Monthly deposit to reach `target` in `months`, starting from `saved`, at `returnPct` a year (monthly compounding). */
    function savingsGoal(target, saved, months, returnPct) {
        const n = Math.max(1, Math.round(months)), r = (1 + returnPct / 100) ** (1 / 12) - 1;
        const gap = target - saved * (1 + r) ** n;
        if (gap <= 0)
            return 0;
        // r is a computed periodic rate, so compare it to zero with a tolerance, not ===.
        return Math.abs(r) < 1e-12 ? gap / n : (gap * r) / ((1 + r) ** n - 1);
    }
    /** Emergency fund target, the gap and how many months the current savings cover. */
    function emergencyFund(expenses, months, saved) {
        const target = expenses * months;
        return {
            target,
            gap: Math.max(0, target - saved),
            covered: expenses > 0 ? saved / expenses : 0,
        };
    }
    /** 50/30/20 split of net monthly income: needs, wants, savings. */
    function split503020(net) {
        return { needs: net * 0.5, wants: net * 0.3, savings: net * 0.2 };
    }
    /**
     * Lease vs buy a car over the same years, in total out-of-pocket cost.
     * Buy = price − resale + interest (Spitzer on the full price, or lost return on cash at the same rate).
     * Lease = upfront + monthly × months. Running costs that both pay (fuel, test) are left out; insurance/maintenance
     * included in some leases are not.
     */
    function leaseVsBuy(i) {
        const months = Math.max(1, Math.round(i.years * 12));
        const resale = i.price * (i.residualPct / 100);
        const interest = loan({ amount: i.price, ratePct: i.ratePct, years: i.years }).interest;
        const buy = i.price - resale + interest;
        const lease = i.leaseUpfront + i.leaseMonthly * months;
        return { buy, lease, diff: lease - buy, buyMonthly: buy / months, leaseMonthly: lease / months };
    }
    /** Pages under /calculators/[slug]. */
    exports.CALC_SLUGS = [
        "compound",
        "fees",
        "inflation",
        "goal",
        "mortgage",
        "loan",
        "credit",
        "leaseBuy",
        "net",
        "budget",
        "emergency",
        "fire",
        "annuity",
        "severance",
        "lossOffset",
    ];
    /** Balance after `years` of monthly deposits at an annual return (fees already netted out). */
    function growth(initial, monthly, years, annualReturn) {
        const r = Math.pow(1 + annualReturn, 1 / 12) - 1;
        const yearly = [];
        let balance = initial;
        // 100-year cap: a typed 1e9 years would otherwise loop billions of times and freeze the page.
        const months = Number.isFinite(years) ? Math.min(1200, Math.max(0, Math.round(years * 12))) : 0;
        for (let m = 1; m <= months; m++) {
            balance = balance * (1 + r) + monthly;
            if (m % 12 === 0)
                yearly.push({ year: m / 12, deposited: initial + monthly * m, balance });
        }
        const deposited = initial + monthly * months;
        return { balance, deposited, earned: balance - deposited, yearly };
    }
    /**
     * Pay every debt's minimum, put the rest of `budget` on one target debt, and roll freed minimums over.
     * Avalanche targets the highest rate (least interest); snowball the smallest balance (quick wins).
     * Returns null when the budget doesn't cover the minimums.
     */
    function payoffPlan(debts, budget, strategy) {
        const live = debts.filter((d) => d.balance > 0).map((d) => ({ ...d, done: false }));
        if (live.reduce((s, d) => s + d.minPayment, 0) > budget + 0.01)
            return null;
        const order = [...live].sort((a, b) => strategy === "avalanche" ? b.ratePct - a.ratePct : a.balance - b.balance);
        const paidOff = [];
        let interest = 0;
        let month = 0;
        while (order.some((d) => d.balance > 0.005) && month < 1200) {
            month++;
            let left = budget;
            for (const d of order) {
                if (d.balance <= 0.005)
                    continue;
                const i = d.balance * (d.ratePct / 100 / 12);
                interest += i;
                d.balance += i;
            }
            for (const d of order) {
                if (d.balance <= 0.005)
                    continue;
                const pay = Math.min(d.minPayment, d.balance, left);
                d.balance -= pay;
                left -= pay;
            }
            for (const d of order) {
                if (left <= 0)
                    break;
                if (d.balance <= 0.005)
                    continue;
                const pay = Math.min(d.balance, left);
                d.balance -= pay;
                left -= pay;
            }
            // Tracked per debt, not by name: two debts can share a name.
            for (const d of order)
                if (d.balance <= 0.005 && !d.done) {
                    d.done = true;
                    paidOff.push({ name: d.name, month });
                }
        }
        // A budget that never beats the interest leaves a balance at the loop cap.
        if (order.some((d) => d.balance > 0.005))
            return null;
        return { months: month, interest, paidOff };
    }
    /** Typical Israeli renovation costs in ₪ by finish level, Nov 2026. Editable estimates. */
    exports.RENO_COSTS = {
        kitchen: [35_000, 60_000, 110_000],
        bathroom: [20_000, 35_000, 60_000],
        room: [8_000, 15_000, 28_000],
        flooring: [15_000, 30_000, 55_000],
        paint: [5_000, 9_000, 15_000],
        other: [0, 0, 0],
    };
    /** Renovation total with a buffer for surprises, and how to pay: savings first, the gap as a loan. */
    function renovationBudget(rooms, bufferPct, savings, loanRatePct, loanYears) {
        const base = rooms.reduce((s, r) => s + r.cost, 0);
        const buffer = base * bufferPct;
        const total = base + buffer;
        const loan = Math.max(0, total - savings);
        const n = Math.round(loanYears * 12);
        const r = loanRatePct / 100 / 12;
        const monthly = loan <= 0 || n <= 0 ? 0 : r === 0 ? loan / n : (loan * r) / (1 - Math.pow(1 + r, -n));
        return {
            base,
            buffer,
            total,
            fromSavings: Math.min(savings, total),
            loan,
            monthly,
            interest: monthly > 0 && n > 0 ? monthly * n - loan : 0,
        };
    }
});
define("src/lib/net-salary", ["require", "exports", "src/lib/il-defaults"], function (require, exports, il_defaults_3) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.bracketTax = bracketTax;
    exports.bituachLeumi = bituachLeumi;
    exports.netSalary = netSalary;
    /** Progressive tax on a monthly amount. */
    function bracketTax(income) {
        let tax = 0;
        let from = 0;
        for (const [upTo, rate] of il_defaults_3.IL.taxBracketsMonthly) {
            if (income <= from)
                break;
            tax += (Math.min(income, upTo) - from) * rate;
            from = upTo;
        }
        return tax;
    }
    /** Two-tier Bituach Leumi + health, capped at the ceiling. */
    function bituachLeumi(income, [reduced, full]) {
        const base = Math.min(Math.max(income, 0), il_defaults_3.IL.bituach.ceiling);
        const low = Math.min(base, il_defaults_3.IL.bituach.reducedUpTo);
        return low * reduced + (base - low) * full;
    }
    function netSalary({ gross, sex, extraPoints = 0, pensionRate = 0.06, studyFundRate = 0.025, }) {
        const pension = gross * pensionRate;
        const studyFund = gross * studyFundRate;
        const credits = (il_defaults_3.IL.creditPoints[sex] + extraPoints) * il_defaults_3.IL.creditPointMonthly;
        const pensionCredit = il_defaults_3.IL.pensionCredit.rate *
            Math.min(pension, il_defaults_3.IL.pensionCredit.ofSalary * Math.min(gross, il_defaults_3.IL.pensionCredit.salaryCeiling));
        const incomeTax = Math.max(0, bracketTax(gross) - credits - pensionCredit);
        const bituach = bituachLeumi(gross, il_defaults_3.IL.bituach.employee);
        const net = gross - incomeTax - bituach - pension - studyFund;
        return {
            net,
            incomeTax,
            bituach,
            pension,
            studyFund,
            effectiveTaxRate: gross > 0 ? (incomeTax + bituach) / gross : 0,
        };
    }
});
define("packages/core/src/household", ["require", "exports", "packages/core/src/dates"], function (require, exports, dates_4) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.EMPTY_HOUSEHOLD = exports.HARD_EVENTS = exports.LIFE_EVENTS = exports.HOUSEHOLD_STRUCTURES = exports.RELATIONSHIP_STATUSES = exports.MONEY_STYLES = exports.INCOME_SHAPES = exports.MEMBER_ROLES = void 0;
    exports.parseHousehold = parseHousehold;
    exports.serializeHousehold = serializeHousehold;
    exports.shouldSuggestGentle = shouldSuggestGentle;
    exports.isGentle = isGentle;
    exports.shouldShowWelcome = shouldShowWelcome;
    exports.newId = newId;
    exports.structureChecks = structureChecks;
    exports.MEMBER_ROLES = [
        "me",
        "partner",
        "child",
        "roommate",
        "exPartner",
        "parent",
        "sibling",
    ];
    exports.INCOME_SHAPES = [
        "salaried",
        "freelancer",
        "mixed",
        "pension",
        "allowance",
        "irregular",
        "none",
    ];
    exports.MONEY_STYLES = ["joint", "mixed", "separate"];
    exports.RELATIONSHIP_STATUSES = [
        "married",
        "commonLaw",
        "single",
        "divorced",
        "widowed",
    ];
    /** The practical shape of the household, separate from the legal relationship status. */
    exports.HOUSEHOLD_STRUCTURES = [
        "single",
        "couple",
        "single_parent",
        "family",
        "multigen",
        "roommates",
    ];
    exports.LIFE_EVENTS = [
        "birth",
        "firstJob",
        "armyRelease",
        "movedIn",
        "wedding",
        "homePurchase",
        "newChild",
        "jobLoss",
        "startedBusiness",
        "divorce",
        "illness",
        "caringParent",
        "retirement",
        "loss",
    ];
    // Events that trigger a one-time gentle-mode suggestion.
    exports.HARD_EVENTS = ["jobLoss", "divorce", "illness", "loss"];
    exports.EMPTY_HOUSEHOLD = {
        members: [],
        incomeShape: null,
        moneyStyle: null,
        relationshipStatus: null,
        structure: null,
        aliyahDate: null,
        gentleMode: false,
        gentleSuggestionDismissed: false,
        welcomeDismissed: false,
        events: [],
    };
    const MAX_ITEMS = 100;
    function str(v, max = 80) {
        if (typeof v !== "string" || v.trim() === "" || v.length > max)
            throw new Error("invalid text");
        return v.trim();
    }
    function oneOf(list, v) {
        if (!list.includes(v))
            throw new Error("invalid value");
        return v;
    }
    function amount(v) {
        if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 1e10)
            throw new Error("invalid amount");
        return v;
    }
    function list(v, map) {
        if (!Array.isArray(v) || v.length > MAX_ITEMS)
            throw new Error("invalid list");
        return v.map((x) => map((x ?? {})));
    }
    function date(v) {
        if (!(0, dates_4.isISODate)(v))
            throw new Error("invalid date");
        return v;
    }
    function optionalDate(v) {
        return v == null || v === "" ? null : date(v);
    }
    function optionalId(v) {
        if (v == null || v === "")
            return null;
        if (typeof v !== "string" || !/^[A-Za-z0-9_-]{1,40}$/.test(v))
            throw new Error("invalid id");
        return v;
    }
    // Validates untrusted input (request body or stored JSON); throws on bad shape.
    function parseHousehold(raw) {
        const o = (raw ?? {});
        return {
            members: list(o.members ?? [], (m) => ({
                id: str(m.id, 40),
                name: str(m.name),
                role: oneOf(exports.MEMBER_ROLES, m.role),
                birthYear: m.birthYear == null ? null : Math.round(amount(m.birthYear)),
                allowanceRecipientId: optionalId(m.allowanceRecipientId),
            })),
            incomeShape: o.incomeShape == null ? null : oneOf(exports.INCOME_SHAPES, o.incomeShape),
            moneyStyle: o.moneyStyle == null ? null : oneOf(exports.MONEY_STYLES, o.moneyStyle),
            relationshipStatus: o.relationshipStatus == null ? null : oneOf(exports.RELATIONSHIP_STATUSES, o.relationshipStatus),
            structure: o.structure == null ? null : oneOf(exports.HOUSEHOLD_STRUCTURES, o.structure),
            aliyahDate: optionalDate(o.aliyahDate),
            gentleMode: o.gentleMode === true,
            gentleSuggestionDismissed: o.gentleSuggestionDismissed === true,
            welcomeDismissed: o.welcomeDismissed === true,
            events: list(o.events ?? [], (e) => ({
                id: str(e.id, 40),
                type: oneOf(exports.LIFE_EVENTS, e.type),
                date: date(e.date),
            })),
        };
    }
    /** Stable shape for storage; the parser already drops unknown fields. */
    function serializeHousehold(h) {
        return JSON.stringify(parseHousehold(h));
    }
    function shouldSuggestGentle(h) {
        return (!h.gentleMode &&
            !h.gentleSuggestionDismissed &&
            h.events.some((e) => exports.HARD_EVENTS.includes(e.type)));
    }
    /** Gentle mode is on, or a hard event happened in the last 12 months (undated counts). */
    function isGentle(h, today = new Date()) {
        const cutoff = new Date(today);
        // Subtract a year without letting setMonth normalize 29 February (or a 31st) into the next
        // month. Keep the day when it exists, otherwise clamp to the last day of the target month.
        const day = cutoff.getDate();
        cutoff.setDate(1);
        cutoff.setMonth(cutoff.getMonth() - 12);
        cutoff.setDate(Math.min(day, new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate()));
        return (h.gentleMode ||
            h.events.some((e) => exports.HARD_EVENTS.includes(e.type) && (!e.date || new Date(e.date) >= cutoff)));
    }
    function shouldShowWelcome(h) {
        return (!h.welcomeDismissed && h.members.length === 0 && h.incomeShape == null && h.moneyStyle == null);
    }
    function newId() {
        return Math.random().toString(36).slice(2, 10);
    }
    /** Three practical checks per household shape; the copy and links live in the message files. */
    const STRUCTURE_CHECKS = {
        single: ["emergencyFund", "pension", "insurance"],
        couple: ["jointBudget", "beneficiaries", "emergencyFund"],
        single_parent: ["childSupport", "benefits", "guardianship"],
        family: ["educationFund", "insurance", "will"],
        multigen: ["careCosts", "powerOfAttorney", "housing"],
        roommates: ["sharedBills", "writtenAgreement", "deposits"],
    };
    function structureChecks(structure) {
        return structure ? STRUCTURE_CHECKS[structure] : [];
    }
});
define("src/lib/household", ["require", "exports", "packages/core/src/household"], function (require, exports, household_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    /**
     * Household parsing now lives in `@penny/core/household` so the v3 settings repository and the
     * legacy queries share one shape. This module stays as the app-facing re-export.
     */
    __exportStar(household_1, exports);
});
define("src/lib/tax-benefits", ["require", "exports", "src/lib/il-defaults", "src/lib/net-salary", "src/lib/household", "src/lib/finite"], function (require, exports, il_defaults_4, net_salary_1, household_2, finite_3) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.FORM_135_URL = exports.CREDIT_STRUCTURES = void 0;
    exports.marginalRate = marginalRate;
    exports.creditCheck = creditCheck;
    exports.depositPlan = depositPlan;
    exports.lossOffset = lossOffset;
    exports.depositCeilingFor = depositCeilingFor;
    exports.depositCeilingProgress = depositCeilingProgress;
    const annualTax = (annualIncome) => (0, net_salary_1.bracketTax)(Math.max(0, annualIncome) / 12) * 12;
    const deductionSaving = (annualIncome, deduction) => annualTax(annualIncome) - annualTax(Math.max(0, annualIncome - deduction));
    /** Estimates for an Israeli resident, not tax advice. All money is annual unless named monthly. */
    const POINT_YEAR = il_defaults_4.IL.creditPointMonthly * 12;
    const R = il_defaults_4.IL.creditPointRules;
    /** Rate of the bracket the next shekel of monthly income falls in. */
    function marginalRate(monthly) {
        return il_defaults_4.IL.taxBracketsMonthly.find(([upTo]) => monthly < upTo)?.[1] ?? 0.5;
    }
    exports.CREDIT_STRUCTURES = household_2.RELATIONSHIP_STATUSES;
    exports.FORM_135_URL = "https://www.gov.il/he/service/itc135";
    /**
     * Points payroll usually applies (resident, sex, children) vs everything the answers entitle to.
     * The refund is capped by the tax actually left to offset.
     */
    function creditCheck(a) {
        const structure = a.structure ?? null;
        const sole = structure === "single" || structure === "widowed";
        // A sole parent gets both parents' child-point columns, plus one point for raising the children.
        const table = sole
            ? R.childWoman.map((points, i) => points + R.childMan[i])
            : a.sex === "woman"
                ? R.childWoman
                : R.childMan;
        const childPoints = table.reduce((s, p, i) => s + p * Math.max(0, a.children[i] ?? 0), 0);
        const likely = il_defaults_4.IL.creditPoints[a.sex] + childPoints;
        const institution = a.institutionalizedRelative === true;
        const disabledChildCount = institution ? 0 : Math.max(0, Math.floor(a.disabledChild ?? 0));
        const parentPoint = sole
            ? R.soleParent
            : structure === "divorced"
                ? R.divorcedParent
                : a.singleParent
                    ? R.singleParent
                    : 0;
        const sharedCustody = structure === "divorced" && a.sharedCustody === true && a.paysChildSupport === true
            ? R.sharedCustody
            : 0;
        const exSpouseSupport = structure === "divorced" && a.remarried === true && a.paysExSpouseSupport === true
            ? R.exSpouseSupport
            : 0;
        const disabledChild = disabledChildCount * R.disabledChild;
        const degree = a.degree === "none" ? 0 : R.degree[a.degree];
        const service = a.service === "none" ? 0 : R.service[a.service];
        const aliyah = R.aliyahByYear[a.aliyahYear - 1] ?? 0;
        const extra = parentPoint + sharedCustody + exSpouseSupport + disabledChild + degree + service + aliyah;
        const income = a.monthlyGross * 12;
        const d = il_defaults_4.IL.donationCredit;
        const donation = a.donations >= d.min ? d.rate * Math.min(a.donations, d.maxShareOfIncome * income) : 0;
        const life = il_defaults_4.IL.lifeInsuranceCreditRate * a.lifeInsurance;
        const se = il_defaults_4.IL.selfEmployedDeposits;
        // shortcut: treats all salary as eligible for the 5.5% credit part, ignores the 11% deduction; fine for a "worth checking" flag.
        const pension = il_defaults_4.IL.pensionCredit.rate *
            Math.min(a.privatePension, se.pensionCreditPct * Math.min(income, se.pensionIncomeCap));
        // Section 44: only payments above 12.5% of taxable income qualify; the relative's own income cap is not modelled.
        const institutionCredit = institution
            ? R.institutionCreditRate *
                Math.max(0, (a.institutionAnnualCost ?? 0) - R.institutionIncomeShare * income)
            : 0;
        const taxLeft = Math.max(0, (0, net_salary_1.bracketTax)(a.monthlyGross) * 12 - likely * POINT_YEAR);
        const missedValue = extra * POINT_YEAR + donation + life + pension + institutionCredit;
        const refund = Math.min(taxLeft, missedValue);
        const meta = {
            year: R.year,
            checkedOn: R.checkedOn,
        };
        const lines = [];
        const pointLine = (id, points, source) => {
            if (points <= 0)
                return;
            lines.push({ id, points, amount: points * POINT_YEAR, ...meta, source });
        };
        if (sole)
            pointLine("soleParent", parentPoint, R.sources.soleParent);
        else if (structure === "divorced")
            pointLine("divorcedParent", parentPoint, R.sources.divorcedParent);
        else if (a.singleParent)
            pointLine("singleParent", parentPoint, R.sources.divorcedParent);
        pointLine("sharedCustody", sharedCustody, R.sources.sharedCustody);
        pointLine("exSpouseSupport", exSpouseSupport, R.sources.exSpouseSupport);
        pointLine("disabledChild", disabledChild, R.sources.disabledChild);
        if (institutionCredit > 0)
            lines.push({
                id: "institutionRelative",
                points: 0,
                amount: institutionCredit,
                ...meta,
                source: R.sources.institutionRelative,
            });
        pointLine("degree", degree, "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה");
        pointLine("service", service, "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה");
        pointLine("aliyah", aliyah, "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה_לעולה_חדש");
        const checks = [];
        if (extra > 0)
            checks.push("form101");
        if (a.sex === "man" && childPoints > 0)
            checks.push("fatherKids");
        if (donation > 0)
            checks.push("donations");
        if (life > 0)
            checks.push("lifeInsurance");
        if (pension > 0)
            checks.push("privatePension");
        if (a.changedJobs)
            checks.push("changedJobs");
        if (a.qualifyingTown)
            checks.push("qualifyingTown");
        return { likely, entitled: likely + extra, extra, refund, checks, lines };
    }
    /**
     * How much pension and study-fund deposit gets the full tax benefit, its ₪ value, and what is left this year.
     * shortcut: one marginal rate for the whole deduction (ignores dropping a bracket); upgrade if users sit on a bracket edge.
     */
    function depositPlan({ selfEmployed, monthlyIncome, pensionMonthly, studyMonthly, }) {
        const income = (0, finite_3.positiveOrZero)(monthlyIncome);
        const annual = income * 12;
        const m = marginalRate(income);
        const se = il_defaults_4.IL.selfEmployedDeposits;
        const credit = il_defaults_4.IL.pensionCredit.rate;
        let pension;
        let study;
        if (selfEmployed) {
            const q = Math.min(annual, se.pensionIncomeCap);
            const creditPart = se.pensionCreditPct * q;
            pension = {
                max: (se.pensionCreditPct + se.pensionDeductPct) * q,
                value: (d) => credit * Math.min(d, creditPart) +
                    deductionSaving(annual, Math.min(Math.max(0, d - creditPart), se.pensionDeductPct * q)),
            };
            const sMax = se.studyDeductPct * Math.min(annual, se.studyIncomeCap);
            study = {
                max: sMax,
                value: (d) => deductionSaving(annual, Math.min(d, sMax)),
            };
        }
        else {
            const pMax = il_defaults_4.IL.pensionCredit.ofSalary * Math.min(income, il_defaults_4.IL.pensionCredit.salaryCeiling) * 12;
            pension = { max: pMax, value: (d) => credit * Math.min(d, pMax) };
            // 10% of salary up to the ceiling (7.5% employer + 2.5% you); the employer's three quarters is untaxed income.
            const sMax = 0.1 * Math.min(income, il_defaults_4.IL.studyFundSalaryCeiling) * 12;
            study = {
                max: sMax,
                value: (d) => annualTax(annual + 0.75 * Math.min(d, sMax)) - annualTax(annual),
            };
        }
        const row = (p, monthly) => {
            const now = (0, finite_3.positiveOrZero)(monthly) * 12;
            return {
                max: p.max,
                now,
                unused: Math.max(0, p.max - now),
                benefit: p.value(now),
                benefitMax: p.value(p.max),
            };
        };
        const rows = { pension: row(pension, pensionMonthly), study: row(study, studyMonthly) };
        return {
            ...rows,
            marginal: m,
            missed: rows.pension.benefitMax - rows.pension.benefit + rows.study.benefitMax - rows.study.benefit,
        };
    }
    /** Tax saved by selling at a loss in the same year as a gain (Form 867 / annual report). Real gains, 25%. */
    function lossOffset(gains, losses) {
        const r = il_defaults_4.IL.capitalGainsTax;
        const g = (0, finite_3.positiveOrZero)(gains);
        const l = (0, finite_3.positiveOrZero)(losses);
        return {
            taxBefore: r * g,
            taxAfter: r * Math.max(0, g - l),
            saved: r * Math.min(g, l),
            carryForward: Math.max(0, l - g),
        };
    }
    /** The official 2026 ceiling for one product, with its source. */
    function depositCeilingFor(product) {
        const c = il_defaults_4.IL.depositCeilings;
        switch (product) {
            case "investmentProvident":
                return {
                    amount: c.investmentProvidentAnnual,
                    source: c.sources.investmentProvident,
                    label: "annual",
                };
            case "studyFundEmployee":
                return {
                    // The salary ceiling is ₪15,712/month; employee + employer deposits are exempt up to 10% of it.
                    amount: Math.round(c.studyFundEmployeeSalaryMonthly * 0.1 * 12),
                    source: c.sources.studyFundEmployee,
                    label: "annual",
                };
            case "studyFundSelfEmployed":
                return {
                    amount: c.studyFundSelfEmployedAnnual,
                    source: c.sources.studyFundSelfEmployed,
                    label: "annual",
                };
        }
    }
    /**
     * Year-to-date deposits against a tax ceiling. Crossing the ceiling is not an error:
     * the excess simply loses the benefit, so the tracker reports both the room left and the excess.
     */
    function depositCeilingProgress(input) {
        const official = depositCeilingFor(input.product);
        const ceiling = Math.max(0, input.ceiling ?? official.amount);
        const ytdDeposits = (0, finite_3.positiveOrZero)(input.ytdDeposits);
        return {
            product: input.product,
            year: il_defaults_4.IL.depositCeilings.year,
            checkedOn: il_defaults_4.IL.depositCeilings.checkedOn,
            ceiling,
            ytdDeposits,
            remaining: Math.max(0, ceiling - ytdDeposits),
            over: Math.max(0, ytdDeposits - ceiling),
            percent: ceiling > 0 ? Math.min(100, (ytdDeposits / ceiling) * 100) : 0,
            crossed: ytdDeposits > ceiling,
            yearEnd: input.yearEnd,
            source: official.source,
            label: official.label,
        };
    }
});
define("src/lib/calculators/util", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.money = exports.n = void 0;
    const n = (inputs, key) => {
        const value = inputs[key];
        return typeof value === "number" && Number.isFinite(value) ? value : 0;
    };
    exports.n = n;
    const money = (key, value) => ({
        key,
        value,
        unit: "currency",
    });
    exports.money = money;
});
define("src/lib/calculators/savings", ["require", "exports", "src/lib/calculators", "src/lib/plan", "src/lib/tax-benefits", "src/lib/calculators/util"], function (require, exports, calculators_1, plan_2, tax_benefits_1, util_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.capitalLossOffset = exports.goal = exports.inflationCalculator = exports.fees = exports.compound = void 0;
    const estimateSource = {
        label: "Penny estimate, not financial advice",
        url: "https://github.com/Sergey-Bar/Penny",
    };
    exports.compound = {
        id: "compound",
        slug: "compound",
        version: 1,
        domain: "investments",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "התשואה שנתית נטו, הפקדות בסוף כל חודש, בלי מס.",
                en: "Annual net return, deposits at the end of each month, before tax.",
            },
        ],
        fields: [
            {
                id: "initial",
                label: { he: "סכום התחלתי", en: "Starting amount" },
                kind: "number",
                defaultValue: 50_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "monthly",
                label: { he: "הפקדה חודשית", en: "Monthly deposit" },
                kind: "number",
                defaultValue: 1_000,
                min: 0,
                step: 100,
            },
            {
                id: "years",
                label: { he: "שנים", en: "Years" },
                kind: "number",
                defaultValue: 20,
                min: 0,
                max: 100,
                step: 1,
            },
            {
                id: "ret",
                label: { he: "תשואה שנתית", en: "Annual return" },
                kind: "percent",
                defaultValue: 5,
                min: -100,
                max: 100,
                step: 0.1,
            },
        ],
        labels: {
            balance: { he: "יתרה בסוף התקופה", en: "Balance at the end" },
            deposited: { he: "סך ההפקדות", en: "Total deposited" },
            growth: { he: "צמיחה", en: "Growth" },
        },
        compute: (inputs) => {
            const result = (0, calculators_1.growth)((0, util_1.n)(inputs, "initial"), (0, util_1.n)(inputs, "monthly"), (0, util_1.n)(inputs, "years"), (0, util_1.n)(inputs, "ret") / 100);
            return {
                primary: (0, util_1.money)("balance", result.balance),
                rows: [(0, util_1.money)("deposited", result.deposited), (0, util_1.money)("growth", result.earned)],
            };
        },
    };
    exports.fees = {
        id: "fees",
        slug: "fees",
        version: 1,
        domain: "pension",
        sources: [
            { label: "Penny benchmark fees, November 2026", url: "https://github.com/Sergey-Bar/Penny" },
        ],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "השוואה לעמלות תקנות בשוק, לא להצעת מחיר. קרן פנסיה מחייבת גם מההפקדה.",
                en: "Compared with benchmark market fees, not a quote. A pension fund also charges on deposits.",
            },
        ],
        fields: [
            {
                id: "balance",
                label: { he: "יתרה", en: "Balance" },
                kind: "number",
                defaultValue: 300_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "monthly",
                label: { he: "הפקדה חודשית", en: "Monthly deposit" },
                kind: "number",
                defaultValue: 2_500,
                min: 0,
                step: 100,
            },
            {
                id: "years",
                label: { he: "שנים", en: "Years" },
                kind: "number",
                defaultValue: 25,
                min: 0,
                max: 100,
                step: 1,
            },
            {
                id: "ret",
                label: { he: "תשואה שנתית", en: "Annual return" },
                kind: "percent",
                defaultValue: 5,
                min: -100,
                max: 100,
                step: 0.1,
            },
            {
                id: "feeDeposit",
                label: { he: "עמלת הפקדה", en: "Deposit fee" },
                kind: "percent",
                defaultValue: 1.5,
                min: 0,
                max: 10,
                step: 0.1,
            },
            {
                id: "feeBalance",
                label: { he: "עמלת יתרה", en: "Balance fee" },
                kind: "percent",
                defaultValue: 0.3,
                min: 0,
                max: 10,
                step: 0.1,
            },
        ],
        labels: {
            saved: { he: "עלות דמי הניהול", en: "Fee cost" },
            withFees: { he: "עם העמלות שלך", en: "With your fees" },
            noFees: { he: "בלי עמלות", en: "Without fees" },
            benchmark: { he: "פער מול עמלות שוק", en: "Gap from benchmark" },
        },
        compute: (inputs) => {
            const balance = (0, util_1.n)(inputs, "balance");
            const monthly = (0, util_1.n)(inputs, "monthly");
            const years = (0, util_1.n)(inputs, "years");
            const gross = (0, util_1.n)(inputs, "ret") / 100;
            const feeDeposit = (0, util_1.n)(inputs, "feeDeposit");
            const feeBalance = (0, util_1.n)(inputs, "feeBalance");
            const noFees = (0, plan_2.projectBalance)(balance, monthly, years, gross, 0, 0);
            const withFees = (0, plan_2.projectBalance)(balance, monthly, years, gross, feeDeposit, feeBalance);
            const benchmark = (0, plan_2.feeCost)(feeDeposit > 0 ? "pension" : "study_fund", balance, monthly, years, feeDeposit, feeBalance, gross);
            return {
                primary: (0, util_1.money)("saved", noFees - withFees),
                rows: [
                    (0, util_1.money)("withFees", withFees),
                    (0, util_1.money)("noFees", noFees),
                    (0, util_1.money)("benchmark", benchmark?.cost ?? 0),
                ],
            };
        },
    };
    exports.inflationCalculator = {
        id: "inflation",
        slug: "inflation",
        version: 1,
        domain: "cash-flow",
        sources: [{ label: "Israel CPI, user-entered assumption" }],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "אינפלציה קבועה לאורך התקופה; בפועל היא משתנה.",
                en: "A constant inflation rate over the period; in practice it changes.",
            },
        ],
        fields: [
            {
                id: "amount",
                label: { he: "סכום היום", en: "Amount today" },
                kind: "number",
                defaultValue: 100_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "infl",
                label: { he: "אינפלציה שנתית", en: "Annual inflation" },
                kind: "percent",
                defaultValue: 2.5,
                min: -100,
                max: 100,
                step: 0.1,
            },
            {
                id: "years",
                label: { he: "שנים", en: "Years" },
                kind: "number",
                defaultValue: 10,
                min: 0,
                max: 100,
                step: 1,
            },
        ],
        labels: {
            needed: { he: "צריך אז כדי לקנות אותו דבר", en: "Needed then for the same buying power" },
            realValue: { he: "שווי היום של הסכום אז", en: "Today's value of that future amount" },
        },
        compute: (inputs) => {
            const result = (0, calculators_1.inflation)((0, util_1.n)(inputs, "amount"), (0, util_1.n)(inputs, "infl"), (0, util_1.n)(inputs, "years"));
            return {
                primary: (0, util_1.money)("needed", result.needed),
                rows: [(0, util_1.money)("realValue", result.realValue)],
            };
        },
    };
    exports.goal = {
        id: "goal",
        slug: "goal",
        version: 1,
        domain: "cash-flow",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "תשואה חודשית נגזרת מהתשואה השנתית; הפקדה בסוף החודש.",
                en: "A monthly rate derived from the annual return; deposits at month end.",
            },
        ],
        fields: [
            {
                id: "target",
                label: { he: "יעד", en: "Target" },
                kind: "number",
                defaultValue: 100_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "saved",
                label: { he: "נחסך עד היום", en: "Saved so far" },
                kind: "number",
                defaultValue: 10_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "months",
                label: { he: "חודשים", en: "Months" },
                kind: "number",
                defaultValue: 36,
                min: 1,
                max: 1_200,
                step: 1,
            },
            {
                id: "ret",
                label: { he: "תשואה שנתית", en: "Annual return" },
                kind: "percent",
                defaultValue: 3,
                min: -100,
                max: 100,
                step: 0.1,
            },
        ],
        labels: {
            monthly: { he: "הפקדה חודשית נדרשת", en: "Required monthly deposit" },
            deposited: { he: "סך ההפקדות", en: "Total deposited" },
        },
        compute: (inputs) => {
            const monthly = (0, calculators_1.savingsGoal)((0, util_1.n)(inputs, "target"), (0, util_1.n)(inputs, "saved"), (0, util_1.n)(inputs, "months"), (0, util_1.n)(inputs, "ret"));
            return {
                primary: (0, util_1.money)("monthly", monthly),
                rows: [(0, util_1.money)("deposited", monthly * Math.max(1, Math.round((0, util_1.n)(inputs, "months"))))],
            };
        },
    };
    exports.capitalLossOffset = {
        id: "lossOffset",
        slug: "lossOffset",
        version: 1,
        domain: "tax",
        sources: [
            {
                label: "Israeli capital gains tax, dated defaults",
                url: "https://github.com/Sergey-Bar/Penny",
            },
        ],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "הפסדים בקיזוז רווחים הון; מס רווחי הון בשיעור הקבוע ב-2026. לא כולל מיסוי אחר.",
                en: "Capital losses offset capital gains at the 2026 fixed rate; other taxes are excluded.",
            },
        ],
        fields: [
            {
                id: "gains",
                label: { he: "רווחי הון", en: "Capital gains" },
                kind: "number",
                defaultValue: 40_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "losses",
                label: { he: "הפסדי הון", en: "Capital losses" },
                kind: "number",
                defaultValue: 10_000,
                min: 0,
                step: 1_000,
            },
        ],
        labels: {
            saved: { he: "מס שנחסך", en: "Tax saved" },
            taxBefore: { he: "מס לפני קיזוז", en: "Tax before offset" },
            taxAfter: { he: "מס אחרי קיזוז", en: "Tax after offset" },
            carryForward: { he: "הפסד להעברה", en: "Loss carried forward" },
        },
        compute: (inputs) => {
            const result = (0, tax_benefits_1.lossOffset)((0, util_1.n)(inputs, "gains"), (0, util_1.n)(inputs, "losses"));
            return {
                primary: (0, util_1.money)("saved", result.saved),
                rows: [
                    (0, util_1.money)("taxBefore", result.taxBefore),
                    (0, util_1.money)("taxAfter", result.taxAfter),
                    (0, util_1.money)("carryForward", result.carryForward),
                ],
            };
        },
    };
});
define("src/lib/calculators/loans", ["require", "exports", "src/lib/plan", "src/lib/calculators", "src/lib/calculators/util"], function (require, exports, plan_3, calculators_2, util_2) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.leaseBuy = exports.credit = exports.mortgageCalculator = exports.loanCalculator = void 0;
    const estimateSource = {
        label: "Penny estimate using the Spitzer method, not a bank quote",
        url: "https://github.com/Sergey-Bar/Penny",
    };
    exports.loanCalculator = {
        id: "loan",
        slug: "loan",
        version: 1,
        domain: "credit",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "הלוואה בריבית קבועה, תשלום חודשי קבוע, ללא הצמדה או עמלות.",
                en: "Fixed-rate loan, level monthly payment, no indexation or fees.",
            },
        ],
        fields: [
            {
                id: "amount",
                label: { he: "סכום ההלוואה", en: "Loan amount" },
                kind: "number",
                defaultValue: 50_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "rate",
                label: { he: "ריבית שנתית", en: "Annual rate" },
                kind: "percent",
                defaultValue: 6,
                min: 0,
                max: 100,
                step: 0.1,
            },
            {
                id: "years",
                label: { he: "שנים", en: "Years" },
                kind: "number",
                defaultValue: 5,
                min: 0,
                max: 40,
                step: 1,
            },
        ],
        labels: {
            monthly: { he: "תשלום חודשי", en: "Monthly payment" },
            totalPaid: { he: "סך התשלומים", en: "Total paid" },
            interest: { he: "ריבית", en: "Interest" },
        },
        compute: (inputs) => {
            const result = (0, calculators_2.loan)({
                amount: (0, util_2.n)(inputs, "amount"),
                ratePct: (0, util_2.n)(inputs, "rate"),
                years: (0, util_2.n)(inputs, "years"),
            });
            return {
                primary: (0, util_2.money)("monthly", result.monthly),
                rows: [(0, util_2.money)("totalPaid", result.total), (0, util_2.money)("interest", result.interest)],
            };
        },
    };
    exports.mortgageCalculator = {
        id: "mortgage",
        slug: "mortgage",
        version: 1,
        domain: "housing",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "כל מסלול הוא הלוואת שפיצר פשוטה. לא מחושבים הצמדה למדד, שינוי פריים או עמלות.",
                en: "Each track is a simple Spitzer loan. CPI linkage, prime changes and fees are not modelled.",
            },
        ],
        fields: [
            {
                id: "primeAmount",
                label: { he: "מסלול פריים — סכום", en: "Prime track — amount" },
                kind: "number",
                defaultValue: 500_000,
                min: 0,
                step: 10_000,
            },
            {
                id: "primeRate",
                label: { he: "מסלול פריים — ריבית", en: "Prime track — rate" },
                kind: "percent",
                defaultValue: 5.5,
                min: 0,
                max: 30,
                step: 0.1,
            },
            {
                id: "fixedAmount",
                label: { he: "מסלול קבוע — סכום", en: "Fixed track — amount" },
                kind: "number",
                defaultValue: 500_000,
                min: 0,
                step: 10_000,
            },
            {
                id: "fixedRate",
                label: { he: "מסלול קבוע — ריבית", en: "Fixed track — rate" },
                kind: "percent",
                defaultValue: 4.8,
                min: 0,
                max: 30,
                step: 0.1,
            },
            {
                id: "otherAmount",
                label: { he: "מסלול נוסף — סכום", en: "Other track — amount" },
                kind: "number",
                defaultValue: 0,
                min: 0,
                step: 10_000,
            },
            {
                id: "otherRate",
                label: { he: "מסלול נוסף — ריבית", en: "Other track — rate" },
                kind: "percent",
                defaultValue: 3,
                min: 0,
                max: 30,
                step: 0.1,
            },
            {
                id: "years",
                label: { he: "שנים", en: "Years" },
                kind: "number",
                defaultValue: 25,
                min: 1,
                max: 40,
                step: 1,
            },
        ],
        labels: {
            monthly: { he: "תשלום חודשי", en: "Monthly payment" },
            totalPaid: { he: "סך התשלומים", en: "Total paid" },
            interest: { he: "ריבית", en: "Interest" },
        },
        compute: (inputs) => {
            const years = (0, util_2.n)(inputs, "years");
            const result = (0, calculators_2.mortgage)(["prime", "fixed", "other"].map((track) => ({
                amount: (0, util_2.n)(inputs, `${track}Amount`),
                ratePct: (0, util_2.n)(inputs, `${track}Rate`),
                years,
            })));
            return {
                primary: (0, util_2.money)("monthly", result.monthly),
                rows: [(0, util_2.money)("totalPaid", result.total), (0, util_2.money)("interest", result.interest)],
            };
        },
    };
    exports.credit = {
        id: "credit",
        slug: "credit",
        version: 1,
        domain: "credit",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "תשלום חודשי קבוע; הריבית מחושבת על היתרה. אם התשלום לא מכסה את הריבית, אין סוף לתשלום.",
                en: "A fixed monthly payment; interest accrues on the balance. If the payment never beats interest, the debt never ends.",
            },
        ],
        fields: [
            {
                id: "balance",
                label: { he: "יתרת החוב", en: "Debt balance" },
                kind: "number",
                defaultValue: 15_000,
                min: 0,
                step: 100,
            },
            {
                id: "rate",
                label: { he: "ריבית שנתית", en: "Annual rate" },
                kind: "percent",
                defaultValue: 12,
                min: 0,
                max: 100,
                step: 0.1,
            },
            {
                id: "payment",
                label: { he: "תשלום חודשי", en: "Monthly payment" },
                kind: "number",
                defaultValue: 1_000,
                min: 0,
                step: 50,
            },
        ],
        labels: {
            months: { he: "חודשים עד סגירה", en: "Months to pay off" },
            never: { he: "התשלום לא מכסה את הריבית", en: "The payment never covers the interest" },
            interest: { he: "סך הריבית", en: "Total interest" },
        },
        compute: (inputs) => {
            const result = (0, plan_3.debtPayoff)((0, util_2.n)(inputs, "balance"), (0, util_2.n)(inputs, "rate"), (0, util_2.n)(inputs, "payment"));
            if (!result) {
                return {
                    primary: { key: "never", value: null, unit: "number" },
                    rows: [],
                };
            }
            return {
                primary: { key: "months", value: result.months, unit: "months" },
                rows: [(0, util_2.money)("interest", result.interest)],
            };
        },
    };
    exports.leaseBuy = {
        id: "leaseBuy",
        slug: "leaseBuy",
        version: 1,
        domain: "life-events",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "השוואת עלות כוללת בלבד. דלק, טיפולים וביטוח לא נכללים; חלק מהליסינג כולל אותם.",
                en: "Total out-of-pocket cost only. Fuel, service and insurance are excluded; some leases include them.",
            },
        ],
        fields: [
            {
                id: "price",
                label: { he: "מחיר הרכב", en: "Car price" },
                kind: "number",
                defaultValue: 150_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "residual",
                label: { he: "שווי בסוף", en: "Resale value" },
                kind: "percent",
                defaultValue: 55,
                min: 0,
                max: 100,
                step: 1,
            },
            {
                id: "years",
                label: { he: "שנים", en: "Years" },
                kind: "number",
                defaultValue: 3,
                min: 1,
                max: 10,
                step: 1,
            },
            {
                id: "rate",
                label: { he: "ריבית מימון", en: "Finance rate" },
                kind: "percent",
                defaultValue: 5,
                min: 0,
                max: 30,
                step: 0.1,
            },
            {
                id: "leaseMonthly",
                label: { he: "תשלום ליסינג", en: "Lease payment" },
                kind: "number",
                defaultValue: 2_400,
                min: 0,
                step: 100,
            },
            {
                id: "leaseUpfront",
                label: { he: "מקדמה בליסינג", en: "Lease upfront" },
                kind: "number",
                defaultValue: 10_000,
                min: 0,
                step: 1_000,
            },
        ],
        labels: {
            cheaper: { he: "ההפרש בין ליסינג לקנייה", en: "Difference between lease and buy" },
            buyTotal: { he: "עלות קנייה", en: "Buy cost" },
            leaseTotal: { he: "עלות ליסינג", en: "Lease cost" },
            buyMonthly: { he: "קנייה לחודש", en: "Buy per month" },
        },
        compute: (inputs) => {
            const result = (0, calculators_2.leaseVsBuy)({
                price: (0, util_2.n)(inputs, "price"),
                residualPct: (0, util_2.n)(inputs, "residual"),
                years: (0, util_2.n)(inputs, "years"),
                ratePct: (0, util_2.n)(inputs, "rate"),
                leaseMonthly: (0, util_2.n)(inputs, "leaseMonthly"),
                leaseUpfront: (0, util_2.n)(inputs, "leaseUpfront"),
            });
            return {
                primary: (0, util_2.money)("cheaper", result.diff),
                rows: [
                    (0, util_2.money)("buyTotal", result.buy),
                    (0, util_2.money)("leaseTotal", result.lease),
                    (0, util_2.money)("buyMonthly", result.buyMonthly),
                ],
            };
        },
    };
});
define("src/lib/calculators/income", ["require", "exports", "src/lib/calculators", "src/lib/il-defaults", "src/lib/net-salary", "src/lib/calculators/util"], function (require, exports, calculators_3, il_defaults_5, net_salary_2, util_3) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.budget = exports.net = void 0;
    const estimateSource = {
        label: "Penny estimate using dated Israeli defaults, not tax advice",
        url: "https://github.com/Sergey-Bar/Penny",
    };
    exports.net = {
        id: "net",
        slug: "net",
        version: 1,
        domain: "tax",
        sources: [
            {
                label: "Israeli income tax and National Insurance defaults, 2026",
                url: "https://github.com/Sergey-Bar/Penny",
            },
            estimateSource,
        ],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "עובד שכיר, תושב ישראל, זכויות מס בסיסיות. לא כולל הטבות בעין, מס יסף או נקודות מיוחדות.",
                en: "A salaried Israeli resident with the standard credits. Benefits in kind, surtax and special credits are excluded.",
            },
        ],
        fields: [
            {
                id: "gross",
                label: { he: "שכר ברוטו", en: "Gross salary" },
                kind: "number",
                defaultValue: 15_000,
                min: 0,
                step: 100,
            },
            {
                id: "points",
                label: { he: "נקודות זיכוי", en: "Credit points" },
                kind: "number",
                defaultValue: 2.25,
                min: 0,
                max: 20,
                step: 0.25,
            },
            {
                id: "pension",
                label: { he: "הפרשת פנסיה", en: "Pension contribution" },
                kind: "percent",
                defaultValue: 6,
                min: 0,
                max: 20,
                step: 0.1,
            },
            {
                id: "studyFund",
                label: { he: "הפרשת קרן השתלמות", en: "Study fund contribution" },
                kind: "percent",
                defaultValue: 2.5,
                min: 0,
                max: 20,
                step: 0.1,
            },
        ],
        labels: {
            net: { he: "שכר נטו", en: "Net salary" },
            incomeTax: { he: "מס הכנסה", en: "Income tax" },
            bituach: { he: "ביטוח לאומי", en: "National insurance" },
            pension: { he: "הפרשת פנסיה", en: "Pension" },
            studyFund: { he: "קרן השתלמות", en: "Study fund" },
        },
        compute: (inputs) => {
            const result = (0, net_salary_2.netSalary)({
                gross: (0, util_3.n)(inputs, "gross"),
                sex: "man",
                extraPoints: (0, util_3.n)(inputs, "points") - il_defaults_5.IL.creditPoints.man,
                pensionRate: (0, util_3.n)(inputs, "pension") / 100,
                studyFundRate: (0, util_3.n)(inputs, "studyFund") / 100,
            });
            return {
                primary: (0, util_3.money)("net", result.net),
                rows: [
                    (0, util_3.money)("incomeTax", result.incomeTax),
                    (0, util_3.money)("bituach", result.bituach),
                    (0, util_3.money)("pension", result.pension),
                    (0, util_3.money)("studyFund", result.studyFund),
                ],
            };
        },
    };
    exports.budget = {
        id: "budget",
        slug: "budget",
        version: 1,
        domain: "cash-flow",
        sources: [{ label: "The 50/30/20 rule" }],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "פיצול של ההכנסה נטו: 50% צרכים, 30% רצונות, 20% חיסכון. נקודת פתיחה, לא כלל קשיח.",
                en: "A split of net income: 50% needs, 30% wants, 20% saving. A starting point, not a hard rule.",
            },
        ],
        fields: [
            {
                id: "net",
                label: { he: "הכנסה נטו", en: "Net income" },
                kind: "number",
                defaultValue: 15_000,
                min: 0,
                step: 100,
            },
        ],
        labels: {
            savings: { he: "חיסכון", en: "Saving" },
            needs: { he: "צרכים", en: "Needs" },
            wants: { he: "רצונות", en: "Wants" },
        },
        compute: (inputs) => {
            const result = (0, calculators_3.split503020)((0, util_3.n)(inputs, "net"));
            return {
                primary: (0, util_3.money)("savings", result.savings),
                rows: [(0, util_3.money)("needs", result.needs), (0, util_3.money)("wants", result.wants)],
            };
        },
    };
});
/** Financial independence math, after HaExolidit's "עד מתי?!", "חיסכון אגרסיבי" and "הרכב כמגרסה" sheets. */
define("src/lib/fi", ["require", "exports"], function (require, exports) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.fiNumber = fiNumber;
    exports.yearsToTarget = yearsToTarget;
    exports.fiBridge = fiBridge;
    exports.coastCheck = coastCheck;
    exports.yearsBySavingsRate = yearsBySavingsRate;
    exports.carCost = carCost;
    exports.weightedRealReturn = weightedRealReturn;
    exports.yearsToTargetWithEvents = yearsToTargetWithEvents;
    exports.fiOdds = fiOdds;
    exports.fireVariants = fireVariants;
    /** Money needed so that withdrawing `rate` a year covers `annualSpend` (4% -> 25x, 3% -> 33x). */
    function fiNumber(annualSpend, withdrawalRate) {
        return withdrawalRate > 0 ? annualSpend / withdrawalRate : Infinity;
    }
    const MAX_YEARS = 100;
    /**
     * Years until savings reach `target`, saving `monthlySaving` a month at `annualReturn`, compounded monthly.
     * 0 if already there; null if it never gets there within 100 years.
     */
    function yearsToTarget(current, monthlySaving, annualReturn, target) {
        if (current >= target)
            return 0;
        const r = Math.pow(1 + annualReturn, 1 / 12) - 1;
        let balance = current;
        for (let month = 1; month <= MAX_YEARS * 12; month++) {
            balance = balance * (1 + r) + monthlySaving;
            if (balance >= target)
                return month / 12;
        }
        return null;
    }
    /**
     * Early-retirement bridge: retiring at `fiAge`, the savings must carry you alone until pensions start at `pensionAge`,
     * then only the part of spending the pensions don't cover. Today's money, with `realReturn` a year.
     */
    function fiBridge(i) {
        const finite = (value) => (Number.isFinite(value) ? value : 0);
        const gapYears = Math.max(0, finite(i.pensionAge) - finite(i.fiAge));
        const monthlySpend = Math.max(0, finite(i.monthlySpend));
        const monthlyPension = Math.max(0, finite(i.monthlyPension));
        const after = fiNumber(Math.max(0, monthlySpend - monthlyPension) * 12, finite(i.withdrawalRate));
        // Spend through the gap, then have `after` left at pension age; both discounted back to fiAge.
        const r = Math.pow(1 + Math.max(-0.99, finite(i.realReturn)), 1 / 12) - 1;
        const n = Math.round(gapYears * 12);
        const bridge = r === 0 ? monthlySpend * n : (monthlySpend * (1 - (1 + r) ** -n)) / r;
        const total = bridge + after / (1 + r) ** n;
        return { gapYears, bridge, after, total };
    }
    /** "Can I stop saving now": does today's balance grow, with no more deposits, to `target` in `years`? */
    function coastCheck(current, annualReturn, years, target) {
        const finite = (value) => (Number.isFinite(value) ? value : 0);
        const f = (1 + Math.max(-1, finite(annualReturn))) ** Math.max(0, finite(years));
        const atTarget = finite(current) * f;
        return {
            atTarget,
            coastNumber: f === 0 ? Infinity : finite(target) / f,
            canStop: atTarget >= finite(target),
        };
    }
    /** Years to FI at each savings rate, for a given income, current savings, return and withdrawal rate. */
    function yearsBySavingsRate(income, current, annualReturn, withdrawalRate, rates = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
        return rates.map((s) => ({
            rate: s,
            years: yearsToTarget(current, income * s, annualReturn, fiNumber(income * (1 - s) * 12, withdrawalRate)),
        }));
    }
    /** Yearly cost of owning the car (depreciation spread over the years owned, plus running costs) and cost per km. */
    function carCost(c) {
        if (c.kmPerYear <= 0 || c.kmPerLiter <= 0)
            return null;
        const years = c.kmDriven / c.kmPerYear;
        const depreciation = years > 0 ? (c.purchasePrice - c.currentValue) / years : 0;
        const fuel = (c.kmPerYear / c.kmPerLiter) * c.fuelPrice;
        const perYear = depreciation + fuel + c.annualTest + c.annualInsurance + c.annualMaintenance;
        return { years, perYear, perKm: perYear / c.kmPerYear };
    }
    /**
     * Real return weighted by the household's assets, with each holding's own management fee removed
     * once. Cash and deposits keep their real value (0%); a home, a car or a business is not invested
     * for FI; liabilities are ignored. Keeps a single fee from being subtracted in two places.
     */
    function weightedRealReturn(assets, baseRealReturn) {
        const CASH = new Set(["cash", "deposit"]);
        const PENSION = new Set(["pension"]);
        const ILLIQUID = new Set(["real_estate", "vehicle", "business"]);
        let invested = 0;
        let investedFee = 0;
        let pension = 0;
        let pensionFee = 0;
        for (const asset of assets) {
            const value = Math.max(0, Number(asset.valueIls) || 0);
            if (value <= 0 || CASH.has(asset.type) || ILLIQUID.has(asset.type))
                continue;
            const fee = Math.max(0, Number(asset.feeBalance) || 0) / 100;
            if (PENSION.has(asset.type)) {
                pension += value;
                pensionFee += value * fee;
            }
            else {
                invested += value;
                investedFee += value * fee;
            }
        }
        const total = invested + pension;
        if (total <= 0)
            return { realReturn: baseRealReturn, weightedFee: 0, weighted: 0 };
        const investedNet = baseRealReturn - (invested > 0 ? investedFee / invested : 0);
        const pensionNet = baseRealReturn - (pension > 0 ? pensionFee / pension : 0);
        return {
            realReturn: (invested * investedNet + pension * pensionNet) / total,
            weightedFee: (investedFee + pensionFee) / total,
            weighted: total,
        };
    }
    /**
     * Like yearsToTarget, with life events and an optional return per year (for Monte Carlo).
     * Events move the balance (one-off amount), the monthly saving, and the FI target itself: a birth or
     * a home purchase raises ongoing spending, so the household does not get a cheaper FI just because
     * the same saving stream is compared with the old target.
     */
    function yearsToTargetWithEvents(current, monthlySaving, annualReturn, target, events, startYear, maxYears = MAX_YEARS, withdrawalRate = 0.04) {
        let balance = current;
        const rate = withdrawalRate > 0 ? withdrawalRate : 0.04;
        for (let y = 0; y < maxYears; y++) {
            const year = startYear + y;
            const ret = typeof annualReturn === "number" ? annualReturn : annualReturn[y];
            const r = Math.pow(1 + Math.max(-0.99, ret), 1 / 12) - 1;
            let saving = monthlySaving;
            let targetDelta = 0;
            for (const e of events) {
                if (e.year === year)
                    balance += e.amount;
                if (e.year <= year) {
                    saving -= e.monthlyChange;
                    targetDelta += e.targetChange ?? (e.monthlyChange * 12) / rate;
                }
            }
            const effectiveTarget = Math.max(0, target + targetDelta);
            if (y === 0 && balance >= effectiveTarget)
                return 0;
            for (let m = 1; m <= 12; m++) {
                balance = balance * (1 + r) + saving;
                if (balance >= effectiveTarget)
                    return y + m / 12;
            }
        }
        return null;
    }
    /** Small seeded PRNG (mulberry32) so the odds don't jump between renders. */
    function mulberry32(seed) {
        return () => {
            seed = (seed + 0x6d2b79f5) | 0;
            let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    /**
     * Monte Carlo: yearly returns ~ normal(mean, sd). Chance to reach the target within `years`,
     * and the 10th/50th/90th percentile year (null = not within 100 years).
     */
    function fiOdds(current, monthlySaving, meanReturn, target, years, events = [], startYear = new Date().getFullYear(), runs = 1000, sd = 0.15, seed = 42, withdrawalRate = 0.04) {
        const rand = mulberry32(seed);
        const results = [];
        for (let i = 0; i < runs; i++) {
            const returns = Array.from({ length: MAX_YEARS }, () => {
                const u = 1 - rand();
                return meanReturn + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
            });
            results.push(yearsToTargetWithEvents(current, monthlySaving, returns, target, events, startYear, MAX_YEARS, withdrawalRate) ?? Infinity);
        }
        results.sort((a, b) => a - b);
        const at = (q) => {
            const v = results[Math.min(runs - 1, Math.floor(q * runs))];
            return Number.isFinite(v) ? v : null;
        };
        return {
            probability: results.filter((y) => y <= years).length / runs,
            p10: at(0.1),
            p50: at(0.5),
            p90: at(0.9),
        };
    }
    /**
     * FIRE variants: the target and years to it for a lean life (70% of today's spending),
     * today's life, and a fat one (150%); and Coast FIRE, the sum that grows alone to today's target by retirement.
     */
    function fireVariants(i) {
        const variant = (share) => {
            const target = fiNumber(i.monthlySpend * share * 12, i.withdrawalRate);
            return {
                target,
                years: yearsToTarget(i.savings, Math.max(0, i.monthlySaving), i.annualReturn, target),
            };
        };
        const regular = variant(1);
        const coast = i.yearsToRetirement == null
            ? null
            : coastCheck(i.savings, i.annualReturn, i.yearsToRetirement, regular.target);
        return { lean: variant(0.7), regular, fat: variant(1.5), coast };
    }
});
define("src/lib/retirement", ["require", "exports", "src/lib/tools"], function (require, exports, tools_2) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.annuityVsLump = annuityVsLump;
    exports.severanceChoice = severanceChoice;
    exports.suggestTracks = suggestTracks;
    exports.coverCheck = coverCheck;
    /** Level monthly payment that draws `capital` down to 0 over `months` at monthly rate `r`. */
    function drawdown(capital, r, months) {
        if (months <= 0)
            return 0;
        return r === 0 ? capital / months : (capital * r) / (1 - (1 + r) ** -months);
    }
    /**
     * Annuity (קצבה) vs capitalisation (היוון) of the same balance.
     * Annuity = balance / conversion factor, for life. Lump = balance after tax, invested and drawn down to 0 by `untilAge`.
     * breakEvenAge: from then on the annuity has paid out more than the lump sum (ignoring returns).
     */
    function annuityVsLump(i) {
        const annuity = i.factor > 0 ? i.balance / i.factor : 0;
        const taxPct = Number.isFinite(i.lumpTaxPct) ? Math.min(100, Math.max(0, i.lumpTaxPct)) : 0;
        const lumpNet = i.balance * (1 - taxPct / 100);
        const months = Math.min(1200, Math.max(0, Math.round((i.untilAge - i.age) * 12)));
        const lumpMonthly = drawdown(lumpNet, (1 + i.returnPct / 100) ** (1 / 12) - 1, months);
        const breakEvenAge = annuity > 0 ? i.age + lumpNet / annuity / 12 : null;
        return { annuity, lumpNet, lumpMonthly, breakEvenAge };
    }
    /**
     * Severance (פיצויים) when changing jobs: withdraw now, or leave it in the fund to compound tax-deferred.
     * Exempt now: the lower of `exemptPerYear` × years and 1.5 × last salary × years; the rest at the marginal rate
     * (shortcut: ignores spreading the tax over years (פריסה); upgrade if users ask for it).
     * Withdrawn money is assumed invested in a taxable account (25% on nominal gains).
     */
    function severanceChoice(i) {
        const exempt = Math.min(i.amount, i.exemptPerYear * i.serviceYears, 1.5 * i.salary * i.serviceYears);
        const taxNow = Math.max(0, i.amount - exempt) * (i.taxPct / 100);
        const net = i.amount - taxNow;
        const growth = (1 + i.returnPct / 100) ** Math.min(100, Math.max(0, i.yearsToRetire));
        const keep = i.amount * growth;
        const gain = net * growth - net;
        const invested = net + gain - Math.max(0, gain) * tools_2.CAPITAL_GAINS_TAX;
        return { exempt, taxNow, net, keep, withdrawInvested: invested, lost: keep - invested };
    }
    /**
     * Track types to look at first, best fit first, from horizon and risk appetite. A rule of thumb:
     * long horizon and calm with drops → equity/index; short horizon or low tolerance → general/bonds.
     * Self-managed (IRA) only makes sense with a larger balance and the will to manage it.
     */
    function suggestTracks(i) {
        const h = i.horizonYears;
        let out;
        if (h < 5 || i.risk === "low")
            out = h < 3 ? ["bonds", "general"] : ["general", "ageBased", "bonds"];
        else if (h >= 15 && i.risk === "high")
            out = ["sp500", "stocks", "ageBased"];
        else if (h >= 10)
            out = i.risk === "high" ? ["stocks", "sp500", "ageBased"] : ["ageBased", "sp500", "general"];
        else
            out = ["ageBased", "general", "stocks"];
        // shortcut: a fixed ₪200k line for when custody fees stop mattering; upgrade to a fee comparison if needed.
        if (i.balance >= 200_000 && i.risk !== "low" && h >= 10)
            out.push("selfManaged");
        return out;
    }
    /** Disability / survivor cover check for a pension fund, from the clearing-house report. */
    function coverCheck(i) {
        const notes = [];
        // Pension funds allow up to 75% of insured salary for disability; less leaves a gap if you can't work.
        notes.push(i.disabilityPct < 75 ? "disabilityLow" : "disabilityOk");
        if (i.hasDependents && !i.survivorsCovered)
            notes.push("survivorsMissing");
        else if (!i.hasDependents && i.survivorsCovered)
            notes.push("survivorsMaybeWaive");
        else
            notes.push("survivorsOk");
        return notes;
    }
});
define("src/lib/calculators/planning", ["require", "exports", "src/lib/calculators", "src/lib/fi", "src/lib/il-defaults", "src/lib/retirement", "src/lib/calculators/util"], function (require, exports, calculators_4, fi_1, il_defaults_6, retirement_1, util_4) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.severance = exports.annuity = exports.fire = exports.emergency = void 0;
    const estimateSource = {
        label: "Penny estimate using dated Israeli defaults, not financial advice",
        url: "https://github.com/Sergey-Bar/Penny",
    };
    exports.emergency = {
        id: "emergency",
        slug: "emergency",
        version: 1,
        domain: "cash-flow",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "כרית ביטחון לפי הוצאות חודשיות קבועות. אינה כוללת הכנסות או הוצאות חד-פעמיות.",
                en: "An emergency fund based on recurring monthly expenses. One-off income or expenses are excluded.",
            },
        ],
        fields: [
            {
                id: "expenses",
                label: { he: "הוצאות חודשיות", en: "Monthly expenses" },
                kind: "number",
                defaultValue: 12_000,
                min: 0,
                step: 100,
            },
            {
                id: "months",
                label: { he: "חודשי כיסוי", en: "Months of cover" },
                kind: "number",
                defaultValue: 6,
                min: 0,
                max: 36,
                step: 1,
            },
            {
                id: "saved",
                label: { he: "נחסך", en: "Saved" },
                kind: "number",
                defaultValue: 20_000,
                min: 0,
                step: 1_000,
            },
        ],
        labels: {
            target: { he: "יעד כרית הביטחון", en: "Emergency fund target" },
            gap: { he: "חסר", en: "Still missing" },
            covered: { he: "חודשי כיסוי", en: "Months covered" },
        },
        compute: (inputs) => {
            const result = (0, calculators_4.emergencyFund)((0, util_4.n)(inputs, "expenses"), (0, util_4.n)(inputs, "months"), (0, util_4.n)(inputs, "saved"));
            return {
                primary: (0, util_4.money)("target", result.target),
                rows: [(0, util_4.money)("gap", result.gap), { key: "covered", value: result.covered, unit: "months" }],
            };
        },
    };
    exports.fire = {
        id: "fire",
        slug: "fire",
        version: 1,
        domain: "investments",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "יעד עצמאות פיננסית לפי משיכה בטוחה; התשואה נטו ולא מובטחת.",
                en: "A financial-independence target based on a safe withdrawal rate; returns are net and not guaranteed.",
            },
        ],
        fields: [
            {
                id: "spend",
                label: { he: "הוצאות חודשיות", en: "Monthly spending" },
                kind: "number",
                defaultValue: 12_000,
                min: 0,
                step: 100,
            },
            {
                id: "saved",
                label: { he: "נחסך", en: "Saved" },
                kind: "number",
                defaultValue: 200_000,
                min: 0,
                step: 10_000,
            },
            {
                id: "monthly",
                label: { he: "הפקדה חודשית", en: "Monthly deposit" },
                kind: "number",
                defaultValue: 4_000,
                min: 0,
                step: 100,
            },
            {
                id: "ret",
                label: { he: "תשואה שנתית", en: "Annual return" },
                kind: "percent",
                defaultValue: 5,
                min: -100,
                max: 100,
                step: 0.1,
            },
            {
                id: "withdraw",
                label: { he: "שיעור משיכה", en: "Withdrawal rate" },
                kind: "percent",
                defaultValue: 4,
                min: 0.1,
                max: 20,
                step: 0.1,
            },
        ],
        labels: {
            target: { he: "יעד העצמאות", en: "FIRE target" },
            years: { he: "שנים ליעד", en: "Years to target" },
        },
        compute: (inputs) => {
            const target = (0, fi_1.fiNumber)((0, util_4.n)(inputs, "spend") * 12, (0, util_4.n)(inputs, "withdraw") / 100);
            const years = (0, fi_1.yearsToTarget)((0, util_4.n)(inputs, "saved"), (0, util_4.n)(inputs, "monthly"), (0, util_4.n)(inputs, "ret") / 100, target);
            return {
                primary: (0, util_4.money)("target", target),
                rows: [{ key: "years", value: years == null ? null : Math.ceil(years), unit: "years" }],
            };
        },
    };
    exports.annuity = {
        id: "annuity",
        slug: "annuity",
        version: 1,
        domain: "pension",
        sources: [estimateSource],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "קצבה לפי מקדם המרה; היוון לפי תשואה ומס חד-פעמי. לא כולל הבטחות פנסיוניות או מס יסף.",
                en: "Annuity by conversion factor; capitalisation by return and a lump-sum tax. Pension guarantees and surtax are excluded.",
            },
        ],
        fields: [
            {
                id: "balance",
                label: { he: "יתרת החיסכון", en: "Savings balance" },
                kind: "number",
                defaultValue: 1_200_000,
                min: 0,
                step: 10_000,
            },
            {
                id: "factor",
                label: { he: "מקדם המרה", en: "Conversion factor" },
                kind: "number",
                defaultValue: 200,
                min: 1,
                max: 400,
                step: 1,
            },
            {
                id: "age",
                label: { he: "גיל בפרישה", en: "Retirement age" },
                kind: "number",
                defaultValue: 67,
                min: 40,
                max: 100,
                step: 1,
            },
            {
                id: "untilAge",
                label: { he: "עד גיל", en: "Until age" },
                kind: "number",
                defaultValue: 87,
                min: 41,
                max: 120,
                step: 1,
            },
            {
                id: "ret",
                label: { he: "תשואה שנתית", en: "Annual return" },
                kind: "percent",
                defaultValue: 4,
                min: -100,
                max: 100,
                step: 0.1,
            },
            {
                id: "lumpTax",
                label: { he: "מס על היוון", en: "Lump-sum tax" },
                kind: "percent",
                defaultValue: 0,
                min: 0,
                max: 100,
                step: 1,
            },
        ],
        labels: {
            annuity: { he: "קצבה חודשית", en: "Monthly annuity" },
            lumpMonthly: { he: "היוון לחודש", en: "Monthly from capitalisation" },
            lumpNet: { he: "סכום נטו להיוון", en: "Net lump sum" },
            breakEven: { he: "גיל איזון", en: "Break-even age" },
        },
        compute: (inputs) => {
            const result = (0, retirement_1.annuityVsLump)({
                balance: (0, util_4.n)(inputs, "balance"),
                factor: (0, util_4.n)(inputs, "factor"),
                age: (0, util_4.n)(inputs, "age"),
                untilAge: (0, util_4.n)(inputs, "untilAge"),
                returnPct: (0, util_4.n)(inputs, "ret"),
                lumpTaxPct: (0, util_4.n)(inputs, "lumpTax"),
            });
            return {
                primary: (0, util_4.money)("annuity", result.annuity),
                rows: [
                    (0, util_4.money)("lumpMonthly", result.lumpMonthly),
                    (0, util_4.money)("lumpNet", result.lumpNet),
                    {
                        key: "breakEven",
                        value: result.breakEvenAge == null ? null : result.breakEvenAge,
                        unit: "years",
                    },
                ],
            };
        },
    };
    exports.severance = {
        id: "severance",
        slug: "severance",
        version: 1,
        domain: "tax",
        sources: [
            {
                label: "Israeli severance exemption and capital-gains defaults, 2026",
                url: "https://github.com/Sergey-Bar/Penny",
            },
            estimateSource,
        ],
        asOf: "2026-12-12",
        assumptions: [
            {
                he: "השוואה בין משיכה מיידית לבין השארה בקופה עד פרישה. לא כולל רצף זכויות או הטבות מעסיק.",
                en: "Compares immediate withdrawal with keeping the money invested until retirement. Continuity and employer benefits are excluded.",
            },
        ],
        fields: [
            {
                id: "amount",
                label: { he: "סכום הפיצויים", en: "Severance amount" },
                kind: "number",
                defaultValue: 120_000,
                min: 0,
                step: 1_000,
            },
            {
                id: "serviceYears",
                label: { he: "שנות ותק", en: "Years of service" },
                kind: "number",
                defaultValue: 6,
                min: 0,
                max: 50,
                step: 1,
            },
            {
                id: "salary",
                label: { he: "שכר", en: "Salary" },
                kind: "number",
                defaultValue: 18_000,
                min: 0,
                step: 100,
            },
            {
                id: "yearsToRetire",
                label: { he: "שנים לפרישה", en: "Years to retirement" },
                kind: "number",
                defaultValue: 25,
                min: 0,
                max: 60,
                step: 1,
            },
            {
                id: "ret",
                label: { he: "תשואה שנתית", en: "Annual return" },
                kind: "percent",
                defaultValue: 5,
                min: -100,
                max: 100,
                step: 0.1,
            },
            {
                id: "tax",
                label: { he: "מס במשיכה", en: "Withdrawal tax" },
                kind: "percent",
                defaultValue: 31,
                min: 0,
                max: 100,
                step: 1,
            },
        ],
        labels: {
            lost: { he: "ההפרש בין המסלולים", en: "Difference between the paths" },
            exempt: { he: "פטור", en: "Exempt amount" },
            taxNow: { he: "מס במשיכה", en: "Tax on withdrawal" },
            keepValue: { he: "שווי בהשארה בקופה", en: "Value if kept invested" },
            withdrawValue: { he: "שווי במשיכה והשקעה", en: "Value if withdrawn and invested" },
        },
        compute: (inputs) => {
            const result = (0, retirement_1.severanceChoice)({
                amount: (0, util_4.n)(inputs, "amount"),
                serviceYears: (0, util_4.n)(inputs, "serviceYears"),
                salary: (0, util_4.n)(inputs, "salary"),
                yearsToRetire: (0, util_4.n)(inputs, "yearsToRetire"),
                returnPct: (0, util_4.n)(inputs, "ret"),
                taxPct: (0, util_4.n)(inputs, "tax"),
                exemptPerYear: il_defaults_6.IL.severanceExemptPerYear,
            });
            return {
                primary: (0, util_4.money)("lost", result.lost),
                rows: [
                    (0, util_4.money)("exempt", result.exempt),
                    (0, util_4.money)("taxNow", result.taxNow),
                    (0, util_4.money)("keepValue", result.keep),
                    (0, util_4.money)("withdrawValue", result.withdrawInvested),
                ],
            };
        },
    };
});
define("src/lib/calculators/registry", ["require", "exports", "src/lib/calculators/savings", "src/lib/calculators/loans", "src/lib/calculators/income", "src/lib/calculators/planning"], function (require, exports, savings_1, loans_1, income_1, planning_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.CALCULATOR_SLUGS = exports.CALCULATORS = void 0;
    exports.getCalculator = getCalculator;
    exports.computeCalculator = computeCalculator;
    exports.defaultInputs = defaultInputs;
    exports.CALCULATORS = [
        savings_1.compound,
        savings_1.fees,
        savings_1.inflationCalculator,
        savings_1.goal,
        loans_1.mortgageCalculator,
        loans_1.loanCalculator,
        loans_1.credit,
        loans_1.leaseBuy,
        income_1.net,
        income_1.budget,
        planning_1.emergency,
        planning_1.fire,
        planning_1.annuity,
        planning_1.severance,
        savings_1.capitalLossOffset,
    ];
    exports.CALCULATOR_SLUGS = exports.CALCULATORS.map((calculator) => calculator.slug);
    const BY_SLUG = new Map(exports.CALCULATORS.map((calculator) => [calculator.slug, calculator]));
    function getCalculator(slug) {
        return BY_SLUG.get(slug) ?? null;
    }
    function computeCalculator(slug, inputs) {
        return getCalculator(slug)?.compute(inputs) ?? null;
    }
    function defaultInputs(calculator) {
        return Object.fromEntries(calculator.fields.map((field) => [field.id, field.defaultValue]));
    }
});
define("src/lib/calculators/public", ["require", "exports", "src/lib/calculators/registry"], function (require, exports, registry_1) {
    "use strict";
    Object.defineProperty(exports, "__esModule", { value: true });
    exports.getCalculator = exports.computeCalculator = exports.CALCULATOR_SLUGS = void 0;
    exports.listCalculators = listCalculators;
    Object.defineProperty(exports, "CALCULATOR_SLUGS", { enumerable: true, get: function () { return registry_1.CALCULATOR_SLUGS; } });
    Object.defineProperty(exports, "computeCalculator", { enumerable: true, get: function () { return registry_1.computeCalculator; } });
    Object.defineProperty(exports, "getCalculator", { enumerable: true, get: function () { return registry_1.getCalculator; } });
    /** JSON-safe metadata for the static site; the compute function stays in the compiled core. */
    function listCalculators() {
        return registry_1.CALCULATORS.map((calculator) => ({
            id: calculator.id,
            slug: calculator.slug,
            version: calculator.version,
            domain: calculator.domain,
            sources: calculator.sources,
            asOf: calculator.asOf,
            assumptions: calculator.assumptions,
            fields: calculator.fields,
            labels: calculator.labels,
        }));
    }
});
