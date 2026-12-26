import {
  INSURANCE_BY_TYPE,
  INSURANCE_TAXONOMY,
  taxonomyTypeForPolicy,
  type InsuranceTaxonomyItem,
} from "./catalog/insurance";
import { asNumber, deriveDimensions, factsMapOf, isMissing, memberAge } from "./facts";
import type {
  CoverageAssessment,
  CoverageStatus,
  FactValue,
  Localized,
  MemberProfile,
  OverlapFinding,
  PolicyInput,
  ProtectionInput,
  ProtectionReport,
  StateCover,
} from "./types";

function l(he: string, en: string): Localized {
  return { he, en };
}

function stateCoverFor(input: ProtectionInput, member: MemberProfile): StateCover {
  const raw = input.stateCovers;
  let cover: StateCover = {};
  if (raw && typeof raw === "object") {
    const keys = Object.keys(raw);
    const looksLikeMap =
      keys.some((key) => key === member.id) ||
      keys.every((key) => key !== "medicalBasket" && key !== "hmoSupplemental");
    cover = looksLikeMap
      ? (((raw as Record<string, StateCover>)[member.id] ?? {}) as StateCover)
      : (raw as StateCover);
  }
  const facts = factsMapOf(member);
  const fromFacts = (key: string): boolean | undefined => {
    const value = facts[key];
    return typeof value === "boolean" ? value : undefined;
  };
  const hmo = fromFacts("health.hmo_supplemental") ?? cover.hmoSupplemental;
  const pensionLife = fromFacts("pension.life_cover") ?? cover.pensionLifeCover;
  const employerDisability =
    asNumber(facts["employer.disability_pct"]) ?? cover.employerDisabilityPct ?? null;
  const stateLtc = fromFacts("long_term_care.state") ?? cover.longTermCareState;
  const employerLiability = fromFacts("business.employer") ?? cover.employerLiability;
  return {
    medicalBasket: cover.medicalBasket ?? true,
    hmoSupplemental: hmo ?? false,
    employerDisabilityPct: employerDisability,
    pensionLifeCover: pensionLife ?? false,
    compulsoryCar: cover.compulsoryCar,
    workInjury: cover.workInjury ?? true,
    longTermCareState: stateLtc ?? false,
    parentSupport: cover.parentSupport ?? false,
    employerLiability: employerLiability ?? false,
    unemploymentInsurance: cover.unemploymentInsurance ?? true,
  };
}

function activePoliciesFor(input: ProtectionInput, memberId: string): PolicyInput[] {
  return input.policies.filter((policy) => {
    if (policy.archived) return false;
    return (
      policy.insuredMemberId == null ||
      policy.insuredMemberId === "" ||
      policy.insuredMemberId === memberId
    );
  });
}

function hasDependants(
  member: MemberProfile,
  facts: Record<string, FactValue>,
): { known: boolean; value: boolean } {
  const dims = deriveDimensions(member);
  const explicit = facts["dependants.kind"];
  const children = asNumber(facts["children.count"]);
  if (children !== null) return { known: true, value: children > 0 };
  if (typeof explicit === "string") {
    return { known: true, value: explicit !== "none" };
  }
  if (dims.dependants !== "none") return { known: true, value: true };
  return { known: facts["dependants.kind"] !== undefined, value: false };
}

interface Decision {
  status: CoverageStatus;
  assumption?: Localized;
  stateApplied?: Localized[];
  why?: Localized;
}

function informationalReason(item: InsuranceTaxonomyItem): Localized {
  return item.reason ?? l("מידע בלבד; אין לקבוע פער.", "Information only; no gap is determined.");
}

function decideFor(
  item: InsuranceTaxonomyItem,
  member: MemberProfile,
  facts: Record<string, FactValue>,
  cover: StateCover,
  policies: PolicyInput[],
  input: ProtectionInput,
): Decision {
  const age = memberAge(member);
  const dims = deriveDimensions(member);
  const dependants = hasDependants(member, facts);
  const policyExists = policies.length > 0;
  const incomeKind = dims.income;
  const carOwned = facts["car.owned"] === true || facts["vehicle.owned"] === true;
  const carKnown = facts["car.owned"] !== undefined || facts["vehicle.owned"] !== undefined;
  const savings = input.liquidSavings ?? null;
  const income =
    input.householdIncomeMonthly ?? asNumber(facts["household.income_monthly"]) ?? null;
  const savingsMonths = savings !== null && income !== null && income > 0 ? savings / income : null;
  const selfInsure = !dependants.value && (savingsMonths === null ? true : savingsMonths >= 6);

  if (item.informational) {
    return { status: "no_gap", why: informationalReason(item) };
  }

  switch (item.type) {
    case "group_life_pension": {
      if (cover.pensionLifeCover) {
        return {
          status: "no_gap",
          stateApplied: [
            l(
              "כיסוי חיים קבוצתי דרך הפנסיה או המעסיק",
              "Group life cover through the pension or employer",
            ),
          ],
          assumption: l(
            "הכיסוי הקבוצתי נספר לפני ביטוח חיים פרטי.",
            "Group cover was counted before a private life policy.",
          ),
        };
      }
      if (policyExists) return { status: "no_gap" };
      return {
        status: "unclear",
        assumption: l(
          "אין מידע על הסדר הפנסיה או המעסיק; יש לבדוק בדוח הפנסיה.",
          "The pension or employer arrangement is unknown; check the pension report.",
        ),
      };
    }
    case "term_life": {
      if (!dependants.known)
        return {
          status: "unclear",
          assumption: l("חסר מידע על תלויים.", "Dependants are not known."),
        };
      if (!dependants.value) {
        if (cover.pensionLifeCover && !policyExists) {
          return {
            status: "no_gap",
            stateApplied: [l("כיסוי חיים קבוצתי בפנסיה", "Group life cover in the pension")],
            assumption: l(
              "אין תלויים ידועים; הכיסוי הקבוצתי מספיק לבדיקה זו.",
              "No known dependants; group cover is enough for this check.",
            ),
          };
        }
        return {
          status: "no_gap",
          assumption: l(
            "אין תלויים ידועים; ביטוח חיים הוא בחירה אישית.",
            "No known dependants; life cover is a personal choice.",
          ),
        };
      }
      if (policyExists) return { status: "no_gap" };
      if (cover.pensionLifeCover) {
        return {
          status: "no_gap",
          stateApplied: [
            l(
              "כיסוי חיים קבוצתי בפנסיה או דרך המעסיק",
              "Group life cover in the pension or employer plan",
            ),
          ],
          assumption: l(
            "הכיסוי הקבוצתי נספר ראשון; יש לבדוק אם הסכום מכסה את הצורך.",
            "Group cover was counted first; check whether the sum covers the need.",
          ),
        };
      }
      return {
        status: "likely_gap",
        why: l("יש תלויים ואין כיסוי חיים ידוע.", "There are dependants and no known life cover."),
      };
    }
    case "mortgage_life": {
      if (!policyExists) {
        if (cover.pensionLifeCover) {
          return {
            status: "unclear",
            stateApplied: [l("כיסוי חיים קבוצתי בפנסיה", "Group life cover in the pension")],
            assumption: l(
              "ייתכן כיסוי קבוצתי; הבנק עשוי לדרוש פוליסה נפרדת.",
              "Group cover may exist; the lender may still require a separate policy.",
            ),
          };
        }
        if (policyExists) return { status: "no_gap" };
        return {
          status: "unclear",
          assumption: l(
            "אין מידע על יתרת משכנתא; יש לעדכן.",
            "The mortgage balance is unknown; add it.",
          ),
        };
      }
      return { status: "no_gap" };
    }
    case "funeral": {
      return {
        status: "no_gap",
        stateApplied: [l("מענק קבורה של ביטוח לאומי", "National Insurance funeral grant")],
        assumption: policyExists
          ? l(
              "קיימת פוליסה קבורה בנוסף למענק הסטטוטורי; כדאי לבדוק אם היא נדרשת.",
              "A funeral policy exists alongside the statutory grant; check whether it is still needed.",
            )
          : l(
              "המענק הסטטוטורי נספר ראשון; פוליסה פרטית אינה פער חובה.",
              "The statutory grant is counted first; private cover is not a mandatory gap.",
            ),
      };
    }
    case "statutory_basket":
      return { status: "no_gap", stateApplied: [identityState("health basket")] };
    case "hmo_supplemental": {
      if (cover.hmoSupplemental) {
        return {
          status: "no_gap",
          stateApplied: [l("ביטוח משלים של קופת החולים", "HMO supplemental cover")],
          assumption: l(
            "הכיסוי המשלי נספר לפני ביטוח פרטי.",
            "Supplemental cover was counted before private cover.",
          ),
        };
      }
      if (policyExists) return { status: "no_gap" };
      return {
        status: selfInsure ? "self_insure_candidate" : "unclear",
        assumption: l(
          "אין מידע על ביטוח משלי; כדאי לבדוק את תנאי קופת החולים.",
          "Supplemental cover is unknown; check the HMO terms.",
        ),
      };
    }
    case "private_medical":
    case "private_surgery":
    case "dental":
    case "critical_illness": {
      const stateBasics = cover.medicalBasket !== false;
      if (policyExists) {
        if (item.type === "private_surgery" && cover.hmoSupplemental) {
          return {
            status: "overlap",
            stateApplied: [l("ביטוח משלים של קופת החולים", "HMO supplemental cover")],
            why: l(
              "פוליסת ניתוחים פרטיים עשויה לכסות מה שכבר מכוסה בהשלמה.",
              "A private surgery policy may cover what the supplemental plan already covers.",
            ),
          };
        }
        return { status: "no_gap" };
      }
      if (stateBasics && cover.hmoSupplemental) {
        return {
          status: "no_gap",
          stateApplied: [
            l("סל הבריאות", "Statutory health basket"),
            l("ביטוח משלים של קופת החולים", "HMO supplemental cover"),
          ],
          assumption: l(
            "הכיסוי הציבורי והמשלי נספרו ראשון; ביטוח פרטי הוא מעבר לכך.",
            "Public and supplemental cover were counted first; private cover is additional.",
          ),
        };
      }
      return {
        status: selfInsure ? "self_insure_candidate" : "unclear",
        stateApplied: stateBasics ? [l("סל הבריאות", "Statutory health basket")] : [],
        assumption: l(
          "כיסוי אופציונלי; התוצאה תלויה בסיכון ובתקציב.",
          "Optional cover; the answer depends on risk and budget.",
        ),
      };
    }
    case "travel_health":
    case "travel": {
      if (policyExists) return { status: "no_gap" };
      return {
        status: selfInsure ? "self_insure_candidate" : "unclear",
        assumption: l(
          "ביטוח נסיעות נדרש לפני נסיעה; אין כיסוי ציבורי מלא abroad.",
          "Travel cover is needed before a trip; statutory cover abroad is limited.",
        ),
      };
    }
    case "disability_income": {
      const working = ["salaried", "self_employed", "mixed", "multiple_employers"].includes(
        incomeKind,
      );
      const employerPct = cover.employerDisabilityPct ?? null;
      if (employerPct !== null && employerPct >= 75) {
        if (policyExists) {
          return {
            status: "overlap",
            stateApplied: [
              l(
                `כיסוי נכות של המעסיק (${employerPct}%)`,
                `Employer disability cover (${employerPct}%)`,
              ),
            ],
            why: l(
              "קיימת פוליסה נפרדת לצד כיסוי מעסיק גבוה.",
              "A standalone policy exists alongside high employer cover.",
            ),
          };
        }
        return {
          status: "no_gap",
          stateApplied: [
            l(
              `כיסוי נכות של המעסיק (${employerPct}%)`,
              `Employer disability cover (${employerPct}%)`,
            ),
          ],
          assumption: l(
            "כיסוי המעסיק נספר לפני ביטוח פרטי.",
            "Employer cover was counted before private cover.",
          ),
        };
      }
      if (policyExists) return { status: "no_gap" };
      if (!working) {
        return {
          status: "no_gap",
          assumption: l(
            "אין הכנסה מעבודה; ביטוח אובדן כושר עבודה אינו נדרש כרגע.",
            "No employment income; disability income cover is not currently required.",
          ),
        };
      }
      if (employerPct !== null && employerPct > 0) {
        return {
          status: "likely_gap",
          stateApplied: [
            l(`כיסוי מעסיק חלקי (${employerPct}%)`, `Partial employer cover (${employerPct}%)`),
          ],
          why: l("כיסוי המעסיק חלקי בלבד.", "The employer cover is only partial."),
        };
      }
      return {
        status: "likely_gap",
        why: l(
          "יש הכנסה מעבודה ואין כיסוי אובדן כושר עבודה ידוע.",
          "There is employment income and no known disability income cover.",
        ),
      };
    }
    case "personal_accident": {
      if (policyExists) return { status: "no_gap" };
      return {
        status: selfInsure ? "self_insure_candidate" : "unclear",
        stateApplied: [
          l("קצבת נכות ותאונות של ביטוח לאומי", "National Insurance disability benefits"),
        ],
        assumption: l(
          "כיסוי אופציונלי; יש לשקול לאור הכיסוי הסטטוטורי.",
          "Optional cover; consider it alongside statutory cover.",
        ),
      };
    }
    case "long_term_care": {
      if (cover.longTermCareState) {
        if (policyExists) {
          return {
            status: "overlap",
            stateApplied: [
              l("גמלת סיעוד מביטוח לאומי", "National Insurance long-term care allowance"),
            ],
            why: l(
              "קיימת פוליסה סיעודית פרטית לצד הכיסוי הסטטוטורי.",
              "A private long-term care policy exists alongside statutory cover.",
            ),
          };
        }
        return {
          status: "no_gap",
          stateApplied: [
            l("גמלת סיעוד מביטוח לאומי", "National Insurance long-term care allowance"),
          ],
          assumption: l(
            "הכיסוי הסטטוטורי נספר ראשון; יש לבדוק את תקרת הגמלה.",
            "Statutory cover was counted first; check the allowance ceiling.",
          ),
        };
      }
      if (policyExists) return { status: "no_gap" };
      if (age !== null && age < 60) {
        return {
          status: "unclear",
          assumption: l(
            "הצורך בסיעוד תלוי גיל ומצב בריאות; הכיסוי הציבורי קיים אך חלקי.",
            "Long-term care need depends on age and health; state cover exists but is partial.",
          ),
        };
      }
      if (age === null)
        return { status: "unclear", assumption: l("חסר גיל.", "Age is not known.") };
      return {
        status: "likely_gap",
        why: l("מעל גיל 60 ואין כיסוי סיעודי ידוע.", "Over 60 and no known long-term care cover."),
      };
    }
    case "home_structure": {
      if (
        ["renter", "living_with_parents", "sheltered_housing"].includes(dims.housing) &&
        !policyExists
      ) {
        return {
          status: "no_gap",
          assumption: l(
            "אין בעלות על מבנה; הכיסוי שייך לבעל הנכס.",
            "No structure ownership; cover belongs to the property owner.",
          ),
        };
      }
      if (policyExists) return { status: "no_gap" };
      if (["owner", "mortgage", "landlord"].includes(dims.housing)) {
        return {
          status: "likely_gap",
          why: l(
            "יש בעלות או משכנתא ואין ביטוח מבנה ידוע.",
            "There is ownership or a mortgage and no known home structure cover.",
          ),
        };
      }
      return {
        status: "unclear",
        assumption: l("מצב הדיור אינו ידוע.", "Housing status is not known."),
      };
    }
    case "contents":
    case "business_property":
    case "third_party_liability":
    case "professional_liability":
    case "business_interruption":
    case "pet":
    case "legal_expenses":
    case "custom": {
      if (policyExists) return { status: "no_gap" };
      return {
        status: selfInsure ? "self_insure_candidate" : "unclear",
        assumption: l(
          "כיסוי אופציונלי; אין לקבוע פער אוטומטית.",
          "Optional cover; no automatic gap is determined.",
        ),
      };
    }
    case "landlord": {
      if (dims.housing !== "landlord")
        return {
          status: "no_gap",
          assumption: l("לא זוהה נכס מושכר.", "No rented-out property was identified."),
        };
      return policyExists
        ? { status: "no_gap" }
        : {
            status: "likely_gap",
            why: l(
              "יש נכס מושכר ואין ביטוח למשכיר.",
              "There is a rented property and no landlord cover.",
            ),
          };
    }
    case "compulsory_car": {
      if (!carKnown && !policyExists)
        return {
          status: "unclear",
          assumption: l("לא ידוע אם יש רכב.", "Car ownership is not known."),
        };
      if (!carOwned && !policyExists)
        return {
          status: "no_gap",
          assumption: l("לא ידוע על רכב בבעלות.", "No owned car was identified."),
        };
      if (policyExists) return { status: "no_gap" };
      return {
        status: "likely_gap",
        why: l("יש רכב ואין ביטוח חובה ידוע.", "A car is owned and no compulsory cover is known."),
      };
    }
    case "comprehensive_car": {
      if (!carKnown && !policyExists)
        return {
          status: "unclear",
          assumption: l("לא ידוע אם יש רכב.", "Car ownership is not known."),
        };
      if (!carOwned && !policyExists)
        return {
          status: "no_gap",
          assumption: l("לא ידוע על רכב בבעלות.", "No owned car was identified."),
        };
      if (policyExists) return { status: "no_gap" };
      return {
        status: selfInsure ? "self_insure_candidate" : "likely_gap",
        why: l(
          "יש רכב ואין ביטוח מקיף ידוע.",
          "A car is owned and no comprehensive cover is known.",
        ),
      };
    }
    case "employer_liability": {
      if (cover.employerLiability) {
        return {
          status: "no_gap",
          stateApplied: [l("כיסוי אחריות מעביד", "Employer liability cover")],
        };
      }
      if (dims.income !== "self_employed" && facts["business.employer"] !== true) {
        return {
          status: "no_gap",
          assumption: l("לא זוהה מעסיק.", "No employer role was identified."),
        };
      }
      return policyExists
        ? { status: "no_gap" }
        : {
            status: "likely_gap",
            why: l(
              "יש עובדים ואין אחריות מעביד.",
              "There are employees and no employer liability cover.",
            ),
          };
    }
    default: {
      if (policyExists) return { status: "no_gap" };
      return {
        status: "unclear",
        assumption: l(
          "אין כלל חישוב לסוג זה; מוצג כמידע בלבד.",
          "No calculation rule for this type; shown as information only.",
        ),
      };
    }
  }
}

function identityState(label: string): Localized {
  return l(
    label === "health basket" ? "סל הבריאות" : label,
    label === "health basket" ? "Statutory health basket" : label,
  );
}

export function detectOverlaps(
  members: MemberProfile[],
  policies: PolicyInput[],
  stateByMember: Record<string, StateCover>,
): OverlapFinding[] {
  const findings: OverlapFinding[] = [];
  for (const member of members) {
    const active = activePoliciesFor({ members, policies }, member.id);
    const byType = new Map<string, PolicyInput[]>();
    for (const policy of active) {
      const type = taxonomyTypeForPolicy(policy);
      byType.set(type, [...(byType.get(type) ?? []), policy]);
    }
    const ids = (types: string[]) =>
      types.flatMap((type) => (byType.get(type) ?? []).map((policy) => policy.id));

    const healthPolicies = ids(["private_medical", "private_surgery", "hmo_supplemental"]);
    if (
      byType.has("private_surgery") &&
      (byType.has("hmo_supplemental") || byType.has("private_medical"))
    ) {
      findings.push({
        memberId: member.id,
        kind: "health_surgery",
        policyIds: healthPolicies,
        title: l("כפילות אפשרית בין בריאות לניתוחים", "Possible health and surgery overlap"),
        why: l(
          "ביטוח משלי או בריאות פרטית מכסים חלק ממה שפוליסת ניתוחים מכסה.",
          "Supplemental or private health cover may duplicate the surgery policy.",
        ),
        suggestion: l(
          "בדקו את סכומי הכיסוי והשלמות לפני חידוש.",
          "Compare the cover amounts and deductibles before renewal.",
        ),
      });
    }
    if (byType.has("term_life") && byType.has("mortgage_life")) {
      findings.push({
        memberId: member.id,
        kind: "life_mortgage",
        policyIds: ids(["term_life", "mortgage_life"]),
        title: l("ביטוח חיים וביטוח חיים למשכנתא", "Life cover and mortgage life"),
        why: l(
          "שתי פוליסות חיים עשויות לכסות את אותו צורך במקביל.",
          "Two life policies may cover the same need at the same time.",
        ),
        suggestion: l(
          "בדקו את הסכום הכולל מול יתרת המשכנתא והצרכים.",
          "Compare the combined sum insured with the mortgage balance and needs.",
        ),
      });
    }
    const state = stateByMember[member.id] ?? {};
    if (
      byType.has("disability_income") &&
      ((state.employerDisabilityPct ?? 0) >= 50 || byType.has("group_life_pension"))
    ) {
      findings.push({
        memberId: member.id,
        kind: "disability_pension",
        policyIds: ids(["disability_income", "group_life_pension"]),
        title: l(
          "ביטוח נכות פרטי לצד כיסוי פנסיה או מעסיק",
          "Standalone disability cover alongside pension or employer cover",
        ),
        why: l(
          "כיסוי נכות מהפנסיה או מהמעסיק נספר ראשון.",
          "Disability cover from the pension or employer is counted first.",
        ),
        suggestion: l(
          "בדקו את אחוז הכיסוי הכולל ואת תנאי התביעה.",
          "Check the combined coverage percentage and claim conditions.",
        ),
      });
    }
    if (byType.has("long_term_care") && state.longTermCareState) {
      findings.push({
        memberId: member.id,
        kind: "long_term_care_state",
        policyIds: ids(["long_term_care"]),
        title: l(
          "ביטוח סיעודי לצד גמלת סיעוד",
          "Long-term care policy alongside the state allowance",
        ),
        why: l(
          "גמלת הסיעוד של ביטוח לאומי נספרת ראשונה.",
          "The National Insurance long-term care allowance is counted first.",
        ),
        suggestion: l(
          "בדקו את הפער בין הגמלה לעלות הטיפול בפועל.",
          "Compare the allowance with the actual cost of care.",
        ),
      });
    }
    if (byType.has("comprehensive_car") && byType.has("compulsory_car")) {
      findings.push({
        memberId: member.id,
        kind: "motor",
        policyIds: ids(["comprehensive_car", "compulsory_car"]),
        title: l("ביטוח מקיף וחובה לרכב", "Comprehensive and compulsory car cover"),
        why: l(
          "ביטוח המקיף כולל לרוב את הכיסוי החובה; ייתכן כפל בתוספות.",
          "Comprehensive cover usually includes compulsory cover; add-ons may overlap.",
        ),
        suggestion: l(
          "בדקו את הכיסויים הכפולים לפני החידוש.",
          "Check duplicate components before renewal.",
        ),
      });
    }
    if (byType.has("travel") && byType.has("travel_health")) {
      findings.push({
        memberId: member.id,
        kind: "travel",
        policyIds: ids(["travel", "travel_health"]),
        title: l("כפילות בביטוח נסיעות", "Travel cover overlap"),
        why: l(
          "שתי פוליסות נסיעות מכסות לעיתים את אותו סיכון.",
          "Two travel policies often cover the same risk.",
        ),
        suggestion: l(
          "בדקו את תקופת הנסיעה ואת הכיסוי הרפואי.",
          "Check the trip dates and the medical cover.",
        ),
      });
    }
  }
  return findings;
}

/**
 * State-first protection assessment. Every private policy is evaluated after state, HMO and
 * employer cover; an overlap is reported only when a policy duplicates cover that is already counted.
 */
export function assessProtection(input: ProtectionInput): ProtectionReport {
  const members = input.members;
  const stateByMember: Record<string, StateCover> = {};
  for (const member of members) stateByMember[member.id] = stateCoverFor(input, member);

  const report: ProtectionReport = {
    members: {},
    overlaps: detectOverlaps(members, input.policies, stateByMember),
    informational: INSURANCE_TAXONOMY.filter((item) => item.informational).map((item) => ({
      type: item.type,
      reason: informationalReason(item),
    })),
    missingFacts: [],
  };

  for (const member of members) {
    const facts = factsMapOf(member);
    const policies = activePoliciesFor(input, member.id);
    const cover = stateByMember[member.id];
    const assessments: CoverageAssessment[] = [];
    for (const item of INSURANCE_TAXONOMY) {
      const matching = policies.filter((policy) => taxonomyTypeForPolicy(policy) === item.type);
      const decision = decideFor(item, member, facts, cover, matching, input);
      // State-first invariant: an informational row is never a gap; optional rows never claim a gap
      // before state/employer cover was considered.
      const status: CoverageStatus = item.informational ? "no_gap" : decision.status;
      assessments.push({
        memberId: member.id,
        type: item.type,
        category: item.category,
        status,
        title: item.title,
        assumptions: [
          ...(decision.assumption ? [decision.assumption] : []),
          ...(decision.why ? [decision.why] : []),
        ],
        stateCoverApplied: decision.stateApplied ?? [],
        matchingPolicies: matching.map((policy) => policy.id),
        nextStep:
          status === "likely_gap"
            ? l(
                "בדקו אפשרויות כיסוי או השלמה עם יועץ מורשה; Penny אינה מוכרת ביטוח.",
                "Review cover options or a supplement with a licensed adviser; Penny does not sell insurance.",
              )
            : status === "overlap"
              ? l(
                  "השוו בין הפוליסות ושקלו ביטול כפילות אחרי בדיקה.",
                  "Compare the policies and consider removing duplication after review.",
                )
              : status === "self_insure_candidate"
                ? l(
                    "אפשר לשקול כיסוי עצמי מתוך החיסכון; זו החלטה אישית.",
                    "Self-insuring from savings may be an option; this is a personal decision.",
                  )
                : l(
                    "אין פעולה נדרשת מהנתונים הידועים.",
                    "No action is required from the known facts.",
                  ),
        informational: item.informational === true || undefined,
        reason: item.informational ? informationalReason(item) : undefined,
      });
      for (const key of item.requiredFacts ?? []) {
        if (isMissing(facts[key])) report.missingFacts.push(`${member.id}:${key}`);
      }
    }
    report.members[member.id] = assessments;
  }

  const premiumMonthly = input.policies
    .filter((policy) => !policy.archived)
    .reduce((sum, policy) => sum + (policy.premiumMonthly ?? 0), 0);
  if (premiumMonthly > 0) {
    const income = input.householdIncomeMonthly ?? null;
    const ratio = income && income > 0 ? premiumMonthly / income : null;
    report.affordability = {
      premiumMonthly: Math.round(premiumMonthly * 100) / 100,
      incomeRatio: ratio === null ? null : Math.round(ratio * 10_000) / 10_000,
      note:
        ratio !== null && ratio > 0.15
          ? l(
              "הפרמיות גבוהות מ-15% מההכנסה החודשית; כדאי לבדוק סדרי עדיפויות.",
              "Premiums exceed 15% of monthly income; review priorities.",
            )
          : l(
              "הפרמיות מוצגות מול ההכנסה; אין כאן המלצה.",
              "Premiums are shown against income; this is not a recommendation.",
            ),
    };
  }
  report.missingFacts = [...new Set(report.missingFacts)].sort();
  return report;
}

export { INSURANCE_BY_TYPE, INSURANCE_TAXONOMY, taxonomyTypeForPolicy };
