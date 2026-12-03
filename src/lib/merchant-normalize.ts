/**
 * Merchant-key normalization. V1 is the frozen algorithm learned categories were written with; V2
 * is the rollout algorithm: processor prefixes, legal suffixes, branch/store numbers, trailing
 * dates, Hebrew final forms, punctuation and a small alias table. Reads try V2 then V1.
 */
const MAQAF = /\u05BE/g;
// Nikud and cantillation marks, U+0591-U+05C7 except the maqaf (U+05BE), which is a hyphen.
const NIKUD = /[\u0591-\u05BD\u05BF-\u05C7]/g;
// Invisible direction marks that issuers sometimes embed around Hebrew names.
const BIDI_MARKS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

const BIDI_AND_NIKUD = (s: string): string =>
  s
    .normalize("NFC")
    .replace(BIDI_MARKS, "")
    .replace(MAQAF, "-")
    .replace(NIKUD, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

export function normalizeMerchantV1(description: string): string {
  const trailing = [
    /[\s*\-_.#]+$/, // separators: "wolt*", "name -"
    /\s*(?:סניף|branch)\s*\d*$/i, // explicit branch: "סניף 123"
    /\s+[*\-_#]\s*\d+$/, // separated number: "AMZN Mktp - 4421" (but not "7-11")
    // Bare branch number: "שופרסל 123". Kept from the original rule so existing learned keys still match,
    // which means "Office 365" also becomes "office".
    /\s+\d+$/,
  ];
  let s = BIDI_AND_NIKUD(description);
  for (let previous = ""; previous !== s;) {
    previous = s;
    for (const pattern of trailing) s = s.replace(pattern, "");
    s = s.trim();
  }
  return s;
}

// Payment processors and wallets prepended by card issuers: "PAYPAL *SPOTIFY", "SQ *COFFEE".
const SHORT_DATE = /^\d{1,4}[-/.]\d{1,2}(?:[-/.]\d{1,4})?$/;
const COMPACT_DATE = /^(?:(?:19|20)\d{6}|\d{8})$/;
const HASH_NUMBER = /^#\d+$/;

/** Removes the processor/wallet prefix but only when a separator follows it, as the old regex did. */
function stripProcessor(s: string): string {
  const processors = new Set([
    "paypal",
    "pp",
    "sq",
    "square",
    "stripe",
    "sumup",
    "worldpay",
    "adyen",
    "checkout",
  ]);
  const walletPay = new Set(["google", "apple"]);
  const separator = s.search(/[*#-]/);
  if (separator < 0) return s;
  const head = s.slice(0, separator).trim().split(" ");
  const first = head[0];
  const second = head[1];
  const isProcessor = head.length === 1 && processors.has(first);
  const isWalletPay = head.length === 2 && walletPay.has(first) && second === "pay";
  return isProcessor || isWalletPay ? s.slice(separator + 1).trimStart() : s;
}

function isDateToken(token: string): boolean {
  return SHORT_DATE.test(token) || COMPACT_DATE.test(token);
}

function stripTrailing(s: string): string {
  const legalSuffixes = new Set([
    "ltd",
    "limited",
    "llc",
    "inc",
    "corp",
    "corporation",
    "co",
    "company",
    "gmbh",
    "bv",
    "nv",
    "sa",
    "sarl",
    "plc",
    "pte",
    "בעמ",
  ]);
  const branchWords = new Set([
    "branch",
    "store",
    "shop",
    "no",
    "number",
    "סניף",
    "חנות",
    "שלוחה",
    "מס",
    "מס'",
  ]);
  const tokens = s.split(" ").filter(Boolean);
  let changed = true;
  while (changed && tokens.length > 0) {
    changed = false;
    const last = tokens[tokens.length - 1];
    if (tokens.length > 1 && isDateToken(last)) {
      tokens.pop();
      changed = true;
      continue;
    }
    if (HASH_NUMBER.test(last)) {
      tokens.pop();
      const previous = tokens[tokens.length - 1];
      if (tokens.length > 1 && previous && branchWords.has(previous)) tokens.pop();
      changed = true;
      continue;
    }
    const attached = /^(.*)#\d+$/.exec(last);
    if (attached && branchWords.has(attached[1])) {
      tokens.pop();
      changed = true;
      continue;
    }
    if (/^\d+$/.test(last)) {
      tokens.pop();
      const previous = tokens[tokens.length - 1]?.replace(/#$/, "");
      if (tokens.length > 1 && previous && (branchWords.has(previous) || previous === "-"))
        tokens.pop();
      changed = true;
      continue;
    }
    const legal = last.replace(/\.$/, "");
    if (legalSuffixes.has(legal)) {
      tokens.pop();
      changed = true;
      continue;
    }
    if (legal === "מ" && tokens[tokens.length - 2] === "בע") {
      tokens.splice(-2);
      changed = true;
    }
  }
  return tokens.join(" ");
}

function applyAlias(s: string): string {
  if (/^(?:amzn|amazon)\s+(?:mktp|marketplace|market)\b/.test(s)) return "amazon";
  if (/^apple\s*(?:com)?\s*[/\s]*bill\b/.test(s)) return "apple";
  if (/^google\s*(?:play|\*)/.test(s)) return "google";
  if (/^netflix\s*(?:com)?$/.test(s)) return "netflix";
  if (/^spotify\s+(?:ab|com)$/.test(s)) return "spotify";
  if (/^wolt\s+com$/.test(s)) return "wolt";
  return s;
}

export function normalizeMerchantV2(description: string): string {
  let s = BIDI_AND_NIKUD(description);
  s = stripProcessor(s)
    .replace(/["'`׳״.,:;!?()[\]{}\\|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  s = stripTrailing(s)
    .replace(/[\s*\-_.#]+$/, "")
    .trim();
  const finalForms: Record<string, string> = { ך: "כ", ם: "מ", ן: "נ", ף: "פ", ץ: "צ" };
  s = s.replace(/[ךםןףץ]/g, (ch) => finalForms[ch]!);
  return applyAlias(s).replace(/\s+/g, " ").trim();
}

/** The key every write uses after the rollout. */
export function normalizeMerchant(description: string): string {
  return normalizeMerchantV2(description) || normalizeMerchantV1(description);
}
