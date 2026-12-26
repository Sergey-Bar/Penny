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

/** The shape of a short or compact date token, regardless of calendar validity. */
function isDateToken(text: string): boolean {
  if (/^\d{8}$/.test(text)) return true;
  const parts = text.split(/[-/.]/);
  if (parts.length < 2 || parts.some((part) => part === "")) return false;
  if (parts.length === 2) return parts[0].length <= 4 && parts[1].length <= 2;
  return parts.length === 3 && parts[0].length <= 4 && parts[1].length <= 2 && parts[2].length <= 4;
}

const BIDI_AND_NIKUD = (s: string): string =>
  collapseWhitespace(
    s.normalize("NFC").replace(BIDI_MARKS, "").replace(MAQAF, "-").replace(NIKUD, "").toLowerCase(),
  );

const DIGITS = "0123456789";
const WORD_CHARS = DIGITS + "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_";

function isDigit(ch: string): boolean {
  return DIGITS.includes(ch);
}

function isSpaceChar(ch: string): boolean {
  return ch.trim() === "";
}

function allDigits(text: string): boolean {
  if (text.length === 0) return false;
  for (const ch of text) if (!isDigit(ch)) return false;
  return true;
}

/** Collapses every whitespace run to one space and trims both ends. */
function collapseWhitespace(text: string): string {
  let out = "";
  let pendingSpace = false;
  for (let i = 0; i < text.length; i++) {
    if (isSpaceChar(text[i])) {
      pendingSpace = out.length > 0;
      continue;
    }
    if (pendingSpace) {
      out += " ";
      pendingSpace = false;
    }
    out += text[i];
  }
  return out;
}

function stripPunctuation(text: string): string {
  const punctuation = new Set([
    '"',
    "'",
    "`",
    "׳",
    "״",
    ".",
    ",",
    ":",
    ";",
    "!",
    "?",
    "(",
    ")",
    "[",
    "]",
    "{",
    "}",
    "\\",
    "|",
  ]);
  let out = "";
  for (let i = 0; i < text.length; i++) out += punctuation.has(text[i]) ? " " : text[i];
  return out;
}

const TRAILING_SEPARATORS = " *-_.#";

function stripTrailingSeparators(text: string): string {
  let end = text.length;
  while (end > 0 && TRAILING_SEPARATORS.includes(text[end - 1])) end--;
  return text.slice(0, end);
}

function skipDigitsBackward(text: string, start: number): number {
  let i = start;
  while (i > 0 && isDigit(text[i - 1])) i--;
  return i;
}

function skipSpacesBackward(text: string, start: number): number {
  let i = start;
  while (i > 0 && isSpaceChar(text[i - 1])) i--;
  return i;
}

/** V1: strip an optional trailing number, whitespace and an explicit branch word. */
function stripV1Branch(text: string): string {
  const lower = text.toLowerCase();
  const i = skipSpacesBackward(lower, skipDigitsBackward(lower, lower.length));
  for (const word of ["סניף", "branch"]) {
    if (!lower.endsWith(word, i)) continue;
    return text.slice(0, skipSpacesBackward(lower, i - word.length));
  }
  return text;
}

/** V1: strip " - 123", " #12" and friends, but keep "7-11" when no space precedes. */
function stripV1SeparatedNumber(text: string): string {
  let i = skipDigitsBackward(text, text.length);
  if (i === text.length) return text;
  i = skipSpacesBackward(text, i);
  if (!"*#-_".includes(text[i - 1])) return text;
  i--;
  if (i === 0 || !isSpaceChar(text[i - 1])) return text;
  return text.slice(0, skipSpacesBackward(text, i));
}

/** V1: strip a bare trailing number so learned "שופרסל 123" keys still match. */
function stripV1BareNumber(text: string): string {
  const i = skipDigitsBackward(text, text.length);
  if (i === text.length) return text;
  if (i === 0 || !isSpaceChar(text[i - 1])) return text;
  return text.slice(0, skipSpacesBackward(text, i));
}

export function normalizeMerchantV1(description: string): string {
  let s = BIDI_AND_NIKUD(description);
  for (let previous = ""; previous !== s;) {
    previous = s;
    s = stripTrailingSeparators(s);
    s = stripV1Branch(s);
    s = stripV1SeparatedNumber(s);
    s = stripV1BareNumber(s);
  }
  return s;
}

const PROCESSOR_SEPARATORS = "*#-";

function separatorIndex(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (PROCESSOR_SEPARATORS.includes(text[i])) return i;
  }
  return -1;
}

/** Removes the processor/wallet prefix but only when a separator follows it. */
function stripProcessor(text: string): string {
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
  const wallets = new Set(["google", "apple"]);
  const separator = separatorIndex(text);
  if (separator < 0) return text;
  const head = text.slice(0, separator).trim().split(" ");
  const first = head[0];
  const second = head[1];
  const isProcessor = head.length === 1 && processors.has(first);
  const isWalletPay = head.length === 2 && wallets.has(first) && second === "pay";
  return isProcessor || isWalletPay ? text.slice(separator + 1).trimStart() : text;
}

function isWordChar(ch: string): boolean {
  return WORD_CHARS.includes(ch);
}

/** Matches a whole word at `index`, using JavaScript's ASCII word boundary. */
function wordAt(text: string, index: number, word: string): boolean {
  return text.startsWith(word, index) && !isWordChar(text[index + word.length]);
}

function skipSpaces(text: string, start: number): number {
  let i = start;
  while (text[i] === " ") i++;
  return i;
}

function stripTrailing(text: string): string {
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
  const tokens = text.split(" ").filter(Boolean);
  let changed = true;
  while (changed && tokens.length > 0) {
    changed = false;
    const last = tokens[tokens.length - 1];
    if (tokens.length > 1 && isDateToken(last)) {
      tokens.pop();
      changed = true;
      continue;
    }
    if (last.startsWith("#") && allDigits(last.slice(1))) {
      tokens.pop();
      const previous = tokens[tokens.length - 1];
      if (tokens.length > 1 && previous !== undefined && branchWords.has(previous)) tokens.pop();
      changed = true;
      continue;
    }
    const hash = last.lastIndexOf("#");
    if (hash >= 0) {
      const suffix = last.slice(hash + 1);
      if (suffix !== "" && allDigits(suffix) && branchWords.has(last.slice(0, hash))) {
        tokens.pop();
        changed = true;
        continue;
      }
    }
    if (allDigits(last)) {
      tokens.pop();
      const previous = tokens[tokens.length - 1];
      const previousWithoutHash =
        previous !== undefined && previous.endsWith("#") ? previous.slice(0, -1) : previous;
      if (
        tokens.length > 1 &&
        previousWithoutHash !== undefined &&
        (branchWords.has(previousWithoutHash) || previousWithoutHash === "-")
      )
        tokens.pop();
      changed = true;
      continue;
    }
    const legal = last.endsWith(".") ? last.slice(0, -1) : last;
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

function applyAlias(text: string): string {
  const first = text.split(" ")[0];
  const second = text.slice(first.length + 1).split(" ")[0];
  if (
    (first === "amzn" || first === "amazon") &&
    (wordAt(second, 0, "mktp") || wordAt(second, 0, "marketplace") || wordAt(second, 0, "market"))
  )
    return "amazon";
  if (text.startsWith("apple")) {
    let i = skipSpaces(text, 5);
    if (text.startsWith("com", i)) i += 3;
    i = skipSpaces(text, i);
    while (i < text.length && (text[i] === "/" || text[i] === " ")) i++;
    if (wordAt(text, i, "bill")) return "apple";
  }
  if (text.startsWith("google")) {
    const i = skipSpaces(text, 6);
    if (text[i] === "*" || text.startsWith("play", i)) return "google";
  }
  if (text === "netflix" || text === "netflix com" || text === "netflixcom") return "netflix";
  if (text === "spotify ab" || text === "spotify com") return "spotify";
  if (text === "wolt com") return "wolt";
  return text;
}

function foldFinalForms(text: string): string {
  const finalForms: Record<string, string> = {
    ך: "כ",
    ם: "מ",
    ן: "נ",
    ף: "פ",
    ץ: "צ",
  };
  let out = "";
  for (let i = 0; i < text.length; i++) out += finalForms[text[i]] ?? text[i];
  return out;
}

export function normalizeMerchantV2(description: string): string {
  let s = BIDI_AND_NIKUD(description);
  s = collapseWhitespace(stripPunctuation(stripProcessor(s)));
  s = stripTrailingSeparators(stripTrailing(s));
  s = foldFinalForms(s);
  return collapseWhitespace(applyAlias(s));
}

/** The key every write uses after the rollout. */
export function normalizeMerchant(description: string): string {
  return normalizeMerchantV2(description) || normalizeMerchantV1(description);
}
