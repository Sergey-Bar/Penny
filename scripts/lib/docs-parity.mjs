/**
 * Bilingual documentation parity.
 *
 * The rule is ROADMAP.md section 6: "Hebrew first, full RTL. English at the same level." A pair is
 * in parity when both files exist, each links to the other, they share the same heading skeleton and
 * the same English section numbers, and they run the same shell commands. Prose is translated, so it
 * is deliberately not compared: a sentence-for-sentence match would fail on every real translation.
 *
 * The module is dependency free so the CLI gate and the Vitest suite share one definition.
 */

const HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const FENCE = /^[ \t]*```/;
const LINK = /!?\[[^\]]*\]\(([^)\s]+)\)/g;
const SHELL =
  /^(?:npm|npx|node|git|cd|python3?|docker|gh|bash|pwsh|powershell|systemctl|brew|apt)\b/;
const SECTION = /^(\d+(?:\.\d+)*)\.?[ \t]/;

/** Drops a trailing ` # comment` from a shell line, then collapses the whitespace. */
function shellCommand(line) {
  return line
    .replace(/[ \t]+#.*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits a Markdown document into the parts parity needs.
 *
 * Headings and links inside a fenced block are code or shell examples, not document structure, so
 * they are skipped. UTF-8 is assumed and CRLF is normalised first so Windows checkouts behave.
 */
export function parseDoc(text) {
  const headings = [];
  const commands = [];
  const links = [];
  let inFence = false;

  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    if (FENCE.test(raw)) {
      inFence = !inFence;
      continue;
    }

    if (inFence) {
      const command = shellCommand(raw);
      if (command && !command.startsWith("#") && SHELL.test(command)) commands.push(command);
      continue;
    }

    const heading = HEADING.exec(raw);
    if (heading) headings.push({ level: heading[1].length, text: heading[2].trim() });

    for (const match of raw.matchAll(LINK)) {
      const target = match[1];
      // External URLs and same-page anchors are not document twins.
      if (!/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(target)) links.push(target);
    }
  }

  return { headings, commands, links };
}

/** The leading "1.", "7.5" or "12." token of a heading, in document order. */
export function sectionNumbers(headings) {
  return headings
    .map((heading) => SECTION.exec(heading.text))
    .filter((match) => match !== null)
    .map((match) => match[1]);
}

/** A link to the counterpart counts whether it is written as a bare name or with "./". */
function linkTarget(target) {
  const withoutAnchor = target.split("#")[0].split("?")[0].replace(/^\.\//, "");
  return withoutAnchor.slice(withoutAnchor.lastIndexOf("/") + 1);
}

/** True when one of the parsed links points at the counterpart file. */
export function hasLanguageLink(links, counterpart) {
  const wanted = linkTarget(counterpart);
  return links.some((link) => linkTarget(link) === wanted);
}

/**
 * A file may open with an H1 document title while its twin starts at the first section. That is a
 * convention difference, not a missing section, so the extra leading H1 is dropped before levels
 * are compared. When both files carry a title, both are kept.
 */
function comparableHeadings(he, en) {
  const heTitle = he[0]?.level === 1;
  const enTitle = en[0]?.level === 1;
  if (heTitle && !enTitle) return { he: he.slice(1), en };
  if (enTitle && !heTitle) return { he, en: en.slice(1) };
  return { he, en };
}

/** Sorted unique check so a command repeated in one language only still fails. */
function missingCommands(from, other) {
  const otherSet = new Set(other);
  return [...new Set(from)].filter((command) => !otherSet.has(command));
}

/**
 * Compares one Hebrew/English pair.
 *
 * Returns a list of issues: an empty list means the pair is in parity. Paths are only used in the
 * messages, so the same function runs on real files and on fixtures in tests.
 */
export function diffPair(hePath, enPath, heText, enText) {
  const he = parseDoc(heText);
  const en = parseDoc(enText);
  const issues = [];

  if (!hasLanguageLink(he.links, enPath)) {
    issues.push({ kind: "language-link", detail: `${hePath} does not link to ${enPath}` });
  }
  if (!hasLanguageLink(en.links, hePath)) {
    issues.push({ kind: "language-link", detail: `${enPath} does not link to ${hePath}` });
  }

  const headings = comparableHeadings(he.headings, en.headings);
  const heLevels = headings.he.map((heading) => heading.level);
  const enLevels = headings.en.map((heading) => heading.level);
  if (
    heLevels.length !== enLevels.length ||
    heLevels.some((level, index) => level !== enLevels[index])
  ) {
    issues.push({
      kind: "heading",
      detail: `${hePath} has headings [${heLevels.join(",")}], ${enPath} has [${enLevels.join(",")}]`,
    });
  }

  const heSections = sectionNumbers(he.headings);
  const enSections = sectionNumbers(en.headings);
  // Documents that number no heading at all are translated prose and are not compared.
  if ((heSections.length || enSections.length) && heSections.join(",") !== enSections.join(",")) {
    issues.push({
      kind: "section",
      detail: `${hePath} has sections [${heSections.join(",")}], ${enPath} has [${enSections.join(",")}]`,
    });
  }

  const missingInEn = missingCommands(he.commands, en.commands);
  const missingInHe = missingCommands(en.commands, he.commands);
  if (missingInEn.length) {
    issues.push({ kind: "command", detail: `${enPath} is missing: ${missingInEn.join(", ")}` });
  }
  if (missingInHe.length) {
    issues.push({ kind: "command", detail: `${hePath} is missing: ${missingInHe.join(", ")}` });
  }

  return issues;
}

/** Compares the Hebrew page list and the English page list of one site section. */
export function diffPageSets(hePages, enPages) {
  const he = new Set(hePages);
  const en = new Set(enPages);
  return {
    missingInEn: [...he].filter((page) => !en.has(page)).sort(),
    missingInHe: [...en].filter((page) => !he.has(page)).sort(),
  };
}
