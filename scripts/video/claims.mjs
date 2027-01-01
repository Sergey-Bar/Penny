// Claims and qualifier guardrails for Penny video content.
// The rules mirror the "Claims and legal guardrails" section of the video content plan and the
// website's own check:claims gate: a risky phrase is allowed only when the same sentence or cue
// qualifies or negates it, and several topics require an explicit qualifier in the same production.

export const STABLE_LINKS = {
  demo: "https://penny-demo-wdzc.onrender.com/",
  download: "https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1",
  site: "https://sergey-bar.github.io/Penny/",
  installGuide: "https://sergey-bar.github.io/Penny/en/install.html",
};

export const BADGE = {
  he: "דוגמה — נתוני הדגמה",
  en: "Example — demo data",
};

export const DISCLAIMER = {
  he: "Penny היא כלי תוכנה, לא ייעוץ פיננסי, פנסיוני או מיסויי. נתוני ההדגמה להמחשה בלבד.",
  en: "Penny is a software tool, not financial, pension or tax advice. Demo data is for illustration only.",
};

export const MANDATORY_QUALIFIERS = {
  "demo-data": {
    label: "demo data badge on every product-UI scene",
    he: /נתוני הדגמה|דוגמה/,
    en: /demo data|example data/i,
  },
  "ai-setup": {
    label: "AI requires setup",
    he: /דורש(ים)? הגדרה|לפי בחירה|בחירה/,
    en: /require(s)? setup|by choice|optional|choose/i,
  },
  "beta-connection": {
    label: "bank connection is beta and previewed",
    he: /בטא/,
    en: /beta/i,
  },
  forecast: {
    label: "forecast is based on the data entered",
    he: /לפי הנתונים שהזנת|לפי מה שהזנת/,
    en: /based on the data you entered|based on what you entered/i,
  },
  "savings-estimate": {
    label: "savings are an estimate based on entered data",
    he: /עשוי לחסוך|לפי הנתונים שהזנת|לפי מה שהזנת/,
    en: /may save|based on the data you entered|based on what you entered/i,
  },
  "read-only-scope": {
    label: "read-only states what it covers",
    he: /מה שהחיבור מאשר|לא מעבירה כספים|לקריאת נתונים/,
    en: /what the connection allows|does not move money|for reading data/i,
  },
  "unsigned-installer": {
    label: "unsigned installer warning is explicit",
    he: /אינו חתום|לא חתומה|לא חתום/,
    en: /unsigned/i,
  },
  "preview-before-save": {
    label: "preview before saving is stated",
    he: /תצוגה מקדימה/,
    en: /preview/i,
  },
  "setup-required": {
    label: "requires setup is stated",
    he: /דורש(ים)? הגדרה/,
    en: /require(s)? setup/i,
  },
  "tax-sources": {
    label: "yearly figures carry their year and source",
    he: /2026|לפי המקור|לא ייעוץ/,
    en: /2026|source|not advice/i,
  },
};

// Each rule fails only when no negator or explicit allowance appears in the same sentence.
const RULES = [
  { name: "bank-grade", re: /\bbank[-\s]?grade\b/gi },
  { name: "bank-grade (he)", re: /בנק[-\s]?קומת/gi },
  { name: "military-grade", re: /\bmilitary[-\s]?grade\b/gi },
  { name: "military-grade (he)", re: /צבא[-\s]?קומת/gi },
  { name: "256-bit", re: /\b256[-\s]?bit\b/gi },
  { name: "end-to-end encryption", re: /\bend[-\s]?to[-\s]?end\b[^.]{0,30}\bencrypt/gi },
  { name: "end-to-end encryption (he)", re: /מקצה[-\s]?לקצה[^.]{0,20}מוצפנ/gi },
  { name: "anonymous install ID", re: /\banonymous\b/gi, allow: /semi-anonymous|pseudonymous/i },
  { name: "anonymous install ID (he)", re: /אנונימי(?!-למחצה)/g, allow: /למחצה/ },
  { name: "GDPR compliant", re: /\bGDPR[-\s]?compliant\b/gi },
  { name: "GDPR compliant (he)", re: /תואם[^.]{0,10}GDPR|GDPR[^.]{0,10}תואם/gi },
  { name: "ISO 27001 certified", re: /\bISO[-\s]?27001\b/gi },
  { name: "ISO certified (he)", re: /ISO[-\s]?27001/gi },
  { name: "guaranteed returns", re: /\bguarantee(d)?\b[^.]{0,30}\b(returns?|profit|results?)\b/gi },
  { name: "guaranteed returns (he)", re: /מובטח[^.]{0,20}(תשואה|רווח)|תשואה[^.]{0,20}מובטח/gi },
  { name: "risk-free", re: /\brisk[-\s]?free\b/gi },
  { name: "risk-free (he)", re: /ללא סיכון/gi },
  { name: "100% accurate", re: /\b100\s?%\s?(accurate|correct|safe)\b/gi },
  { name: "100% accurate (he)", re: /100\s?%[^.]{0,15}(מדויק|בטוח|נכון)/gi },
  { name: "we keep your money safe", re: /\bwe (keep|protect) your (money|funds) safe\b/gi },
  { name: "your money is insured", re: /\byour (money|funds) (is|are) insured\b/gi },
  { name: "free forever", re: /\bfree forever\b/gi },
  { name: "free forever (he)", re: /חינם לנצח|בחינם לתמיד/gi },
  { name: "unlimited", re: /\bunlimited\b/gi },
  { name: "unlimited (he)", re: /ללא הגבלה|אין הגבלה/gi },
  { name: "install in seconds", re: /\binstall(s|ed)? in seconds\b/gi },
  { name: "install in seconds (he)", re: /מתקין[^.]{0,15}בשניות|התקנה בשניות/gi },
  {
    name: "open banking provider (about Penny)",
    re: /\bopen[-\s]?banking provider\b/gi,
    aboutPenny: true,
  },
  {
    name: "financial advisor (about Penny)",
    re: /\b(Penny|we|our)\b[^.]{0,40}\b(financial advisor|portfolio manager)\b/gi,
  },
  {
    name: "financial advisor (he, about Penny)",
    re: /(Penny|אנחנו)[^.]{0,30}(יועץ השקעות|מנהל תיקים)/gi,
  },
  {
    name: "licensed service (about Penny)",
    re: /\b(Penny|we|our)\b[^.]{0,40}\b(licensed|regulated)\b/gi,
  },
];
const TOPIC_TRIGGERS = [
  {
    name: "AI",
    re: /(^|\s)AI(\s|$)|בינה מלאכותית|\bMCP\b/,
    requires: ["ai-setup", "setup-required"],
  },
  {
    name: "open connection",
    re: /חיבור פתוח|open connection|open-banking|\bopen banking\b/i,
    requires: ["beta-connection", "preview-before-save"],
  },
  {
    name: "preview",
    re: /תצוגה מקדימה|\bpreview\b/i,
    requires: ["preview-before-save"],
  },
  {
    name: "read-only",
    re: /קריאה בלבד|read-only/i,
    requires: ["read-only-scope"],
  },
  {
    name: "savings",
    re: /לחסוך|חיסכון|\bsavings\b|\bsave money\b|\b(may|can) save\b/i,
    requires: ["savings-estimate"],
  },
  {
    name: "tax or benefit figures",
    re: /מספרי מס|הטבות מסומנים|tax (and|or) benefit|benefit figures/i,
    requires: ["tax-sources"],
  },
  {
    name: "unsigned installer",
    re: /אינו חתום|אינה חתומה|לא חתום|unsigned installer/i,
    requires: ["unsigned-installer"],
  },
  {
    name: "bank connection beta",
    re: /חיבור בנק בגרסת בטא|bank connection in beta|connections are in beta|חיבורים בגרסת בטא/i,
    requires: ["beta-connection"],
  },
];

const NEGATORS =
  /\b(not|no|never|without|cannot|isn't|aren't|doesn't|do not|does not|none|nothing|rather than)\b|אינו|אינה|אינם|אין|לא|בלי|אף|במקום|בניגוד|без|не|нет|никогда/i;

const TOKEN_RULES = /[\u0590-\u05FF\u0041-\u05EA]/;

export function sentences(text) {
  return String(text)
    .split(/(?<=[.!?؟:])\s+|\n+|(?:\s+[·—–]\s+)/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function checkText(text, { allow = [] } = {}) {
  const problems = [];
  for (const sentence of sentences(text)) {
    if (!sentence || !TOKEN_RULES.test(sentence)) continue;
    for (const rule of RULES) {
      if (allow.includes(rule.name)) continue;
      rule.re.lastIndex = 0;
      if (!rule.re.test(sentence)) continue;
      if (rule.aboutPenny && !/\b(Penny|we|our)\b/i.test(sentence)) continue;
      if (rule.allow?.test(sentence)) continue;
      if (NEGATORS.test(sentence)) continue;
      problems.push(`"${rule.name}" in: ${sentence.slice(0, 160)}`);
      break;
    }
  }
  return problems;
}

function textOfScene(scene, lang) {
  const pick = (value) =>
    value == null ? "" : typeof value === "string" ? value : (value[lang] ?? "");
  return [
    pick(scene.kicker),
    pick(scene.title),
    ...(Array.isArray(scene.body) ? scene.body.map(pick) : [pick(scene.body)]),
    pick(scene.footnote),
    ...(scene.bullets ?? []).map(pick),
  ]
    .filter(Boolean)
    .join(" ");
}

export function productionText(production, lang) {
  return production.scenes.map((scene) => textOfScene(scene, lang)).join("\n");
}

export function checkProduction(production) {
  const problems = [];
  for (const lang of ["he", "en"]) {
    const text = productionText(production, lang);
    if (!text.trim()) {
      problems.push(`${production.id}/${lang}: no visible text`);
      continue;
    }
    for (const issue of checkText(text)) problems.push(`${production.id}/${lang}: ${issue}`);

    const title = production.title?.[lang] ?? "";
    for (const issue of checkText(title)) problems.push(`${production.id}/${lang} title: ${issue}`);

    for (const key of production.qualifiers ?? []) {
      const rule = MANDATORY_QUALIFIERS[key];
      if (!rule) {
        problems.push(`${production.id}: unknown qualifier "${key}"`);
        continue;
      }
      const visible = `${text}\n${title}\n${lang === "he" ? BADGE.he : BADGE.en}`;
      if (!rule[lang].test(visible))
        problems.push(`${production.id}/${lang}: missing qualifier ${key} (${rule.label})`);
    }

    if (production.requiredDisclaimer !== false) {
      const disclaimer = DISCLAIMER[lang];
      const all = `${text}\n${production.scenes.map((s) => textOfScene(s, lang)).join("\n")}`;
      if (!all.includes(disclaimer))
        problems.push(`${production.id}/${lang}: missing full disclaimer`);
    }

    // Topic triggers: a phrase in the video forces the matching qualifier to be declared.
    for (const trigger of TOPIC_TRIGGERS) {
      if (!trigger.re.test(text)) continue;
      for (const key of trigger.requires) {
        if (!(production.qualifiers ?? []).includes(key))
          problems.push(
            `${production.id}/${lang}: topic "${trigger.name}" requires qualifier ${key}`,
          );
      }
    }

    if (
      (production.qualifiers ?? []).includes("demo-data") &&
      !production.scenes.some((s) => s.badge !== false)
    ) {
      problems.push(`${production.id}/${lang}: demo-data qualifier without a demo badge scene`);
    }
  }

  const expected = production.duration;
  const total = production.scenes.reduce((sum, scene) => sum + scene.seconds, 0);
  if (Math.abs(total - expected) > 0.001)
    problems.push(`${production.id}: scenes total ${total}s, expected ${expected}s`);

  for (const scene of production.scenes)
    if (!scene.title?.he || !scene.title?.en)
      problems.push(`${production.id}: scene ${scene.id ?? "?"} needs both he and en titles`);

  return problems;
}

export function checkAll(productions) {
  const problems = [];
  for (const production of productions) problems.push(...checkProduction(production));
  return problems;
}
