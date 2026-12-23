import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const contentDir = path.join(root, "scripts", "site", "content");
const site = path.join(root, "website");

const load = async (file: string) => import(pathToFileURL(path.join(contentDir, file)).href);
const docsFiles = readdirSync(contentDir).filter((f) => /^docs-.*\.mjs$/.test(f));
const docsModules = await Promise.all(docsFiles.map(load));
const sections = docsModules.flatMap((m) => m.SECTIONS ?? []);
const pages = docsModules.flatMap((m) => m.PAGES ?? []);
const features = (
  await Promise.all(
    readdirSync(contentDir)
      .filter((f) => /^features-.*\.mjs$/.test(f))
      .map(load),
  )
).flatMap((m) => m.default);
const guides = (await load("guides.mjs")).default;
const faq = (await load("faq.mjs")).default;
const calcContent = await load("calculators.mjs");
const CALCULATORS = calcContent.CALCULATORS as {
  id: string;
  slug: string;
  interactive?: boolean;
}[];
const learnArticles = JSON.parse(
  readFileSync(path.join(contentDir, "learn-articles.json"), "utf8"),
) as { slug: string; topic: string; title: Record<string, string> }[];
type LangDepth = {
  sections?: { h: string; p: string; list?: string[] }[];
  faq?: [string, string][];
  know?: { kind: string; text: string }[];
};
const featureDepth = (await load("feature-depth.mjs")).default as Record<
  string,
  { he: LangDepth; en: LangDepth }
>;
const guideDepth = (await load("guide-depth.mjs")).default as Record<
  string,
  { he: LangDepth; en: LangDepth }
>;

for (const feature of features) {
  const extra = featureDepth[feature.id];
  if (!extra) continue;
  feature.he.sections.push(...(extra.he.sections ?? []));
  feature.he.faq.push(...(extra.he.faq ?? []));
  feature.en.sections.push(...(extra.en.sections ?? []));
  feature.en.faq.push(...(extra.en.faq ?? []));
}
for (const guide of guides) {
  const extra = guideDepth[guide.slug];
  if (!extra) continue;
  guide.he.know.push(...(extra.he.know ?? []));
  guide.en.know.push(...(extra.en.know ?? []));
}

const featureIds = new Set(features.map((f: { id: string }) => f.id));
const guideSlugs = new Set(guides.map((g: { slug: string }) => g.slug));
const slugs = new Set(pages.map((p: { slug: string }) => p.slug));

const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "assets" ? [] : htmlFiles(full);
    return entry.name.endsWith(".html") ? [full] : [];
  });

describe("deep documentation content", () => {
  it("has the eight topics, 35 pages and unique slugs and order", () => {
    expect(docsFiles.length).toBeGreaterThanOrEqual(4);
    expect(sections).toHaveLength(8);
    expect(new Set(sections.map((s: { id: string }) => s.id)).size).toBe(8);
    expect(pages).toHaveLength(35);
    expect(slugs.size).toBe(35);
    const order = pages
      .map((p: { order: number }) => p.order)
      .sort((a: number, b: number) => a - b);
    expect(order).toEqual(Array.from({ length: 35 }, (_, i) => i + 1));
  });

  it("puts every page in a real section, with both languages and the reference shape", () => {
    const sectionIds = new Set(sections.map((s: { id: string }) => s.id));
    for (const page of pages) {
      expect(sectionIds.has(page.section), `${page.slug} section`).toBe(true);
      expect(["start", "mid", "adv"], `${page.slug} level`).toContain(page.level);
      for (const lang of ["he", "en"] as const) {
        const c = page[lang];
        expect(c, `${page.slug} ${lang}`).toBeTruthy();
        for (const key of ["title", "desc", "h1", "lead"] as const)
          expect(typeof c[key], `${page.slug} ${lang}.${key}`).toBe("string");
        expect(c.sections.length, `${page.slug} ${lang} sections`).toBeGreaterThanOrEqual(4);
        for (const section of c.sections) {
          expect(typeof section.h, `${page.slug} ${lang} heading`).toBe("string");
          expect(typeof section.p, `${page.slug} ${lang} copy`).toBe("string");
          expect(section.h.length).toBeGreaterThan(0);
          expect(section.p.length).toBeGreaterThan(20);
          if (section.table) {
            expect(section.table.head.length).toBeGreaterThan(1);
            for (const row of section.table.rows)
              expect(row).toHaveLength(section.table.head.length);
          }
        }
        expect(c.faq.length, `${page.slug} ${lang} faq`).toBeGreaterThanOrEqual(2);
        expect(c.sources.length, `${page.slug} ${lang} sources`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("expands the FAQ and points every published answer at a reference page", () => {
    for (const lang of ["he", "en"] as const) {
      const count = faq[lang].topics.reduce(
        (n: number, topic: { questions: [string, string][] }) => n + topic.questions.length,
        0,
      );
      expect(count, `${lang} questions`).toBeGreaterThanOrEqual(60);
      const html = readFileSync(path.join(site, lang === "en" ? "en" : "", "faq.html"), "utf8");
      const docsLinks = [...html.matchAll(/href="docs(?:-[a-z0-9-]+)?\.html/g)].length;
      expect(docsLinks, `${lang} answer links`).toBeGreaterThanOrEqual(count);
    }
  });

  it("keeps every relationship resolvable", () => {
    for (const page of pages) {
      for (const slug of page.related ?? [])
        expect(slugs.has(slug), `${page.slug} -> docs ${slug}`).toBe(true);
      for (const id of page.features ?? [])
        expect(featureIds.has(id), `${page.slug} -> feature ${id}`).toBe(true);
      for (const slug of page.guides ?? [])
        expect(guideSlugs.has(slug), `${page.slug} -> guide ${slug}`).toBe(true);
    }
    for (const feature of features) {
      for (const slug of feature.docs ?? [])
        expect(slugs.has(slug), `feature ${feature.id} -> docs ${slug}`).toBe(true);
    }
  });
});

describe("feature and guide depth", () => {
  it("gives every feature page mechanics, rules, an example and two extra questions", () => {
    expect(Object.keys(featureDepth).sort()).toEqual(features.map((f) => f.id).sort());
    for (const feature of features) {
      for (const lang of ["he", "en"] as const) {
        expect(
          feature[lang].sections.length,
          `${feature.id} ${lang} sections`,
        ).toBeGreaterThanOrEqual(7);
        expect(feature[lang].faq.length, `${feature.id} ${lang} faq`).toBeGreaterThanOrEqual(6);
        const headings = feature[lang].sections.map((s: { h: string }) => s.h);
        expect(headings.join(" "), `${feature.id} ${lang} depth`).toMatch(
          /מתחת למכסה המנוע|Under the hood/,
        );
        expect(headings.join(" "), `${feature.id} ${lang} rules`).toMatch(
          /כללים ומקרי קצה|Rules and edge cases/,
        );
      }
    }
  });

  it("gives every original guide a troubleshooting note and a next step", () => {
    expect(Object.keys(guideDepth)).toHaveLength(9);
    for (const [slug, extra] of Object.entries(guideDepth)) {
      const guide = guides.find((g: { slug: string }) => g.slug === slug);
      expect(guide, slug).toBeTruthy();
      for (const lang of ["he", "en"] as const) {
        const know = extra[lang].know ?? [];
        const kinds = know.map((k) => k.kind);
        expect(kinds, `${slug} ${lang}`).toContain("warn");
        expect(kinds, `${slug} ${lang}`).toContain("tip");
        expect(know.every((k) => k.text.includes("docs-") || k.text.includes("guide-"))).toBe(true);
      }
    }
  });
});

describe("generated documentation site", () => {
  it("writes the hub and every page in both languages", () => {
    for (const dir of ["", "en"] as const) {
      const base = path.join(site, dir);
      expect(existsSync(path.join(base, "docs.html")), `${dir || "he"} docs hub`).toBe(true);
      for (const page of pages)
        expect(
          existsSync(path.join(base, `docs-${page.slug}.html`)),
          `${dir || "he"} ${page.slug}`,
        ).toBe(true);
    }
  });

  it("builds a complete search index with real URLs and headings", () => {
    const index = JSON.parse(
      readFileSync(path.join(site, "assets", "docs-index.json"), "utf8"),
    ) as {
      updated: string;
      version: string;
      pages: {
        lang: string;
        kind: string;
        title: string;
        desc: string;
        url: string;
        headings: string[];
      }[];
    };
    expect(index.updated).toMatch(/^\d{4}-\d{2}$/);
    expect(index.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(index.pages.length).toBeGreaterThanOrEqual(280);
    const faqCount = faq.he.topics.reduce(
      (n: number, topic: { questions: [string, string][] }) => n + topic.questions.length,
      0,
    );
    for (const lang of ["he", "en"]) {
      const entries = index.pages.filter((p) => p.lang === lang);
      expect(entries.length, lang).toBeGreaterThanOrEqual(140);
      const count = (kind: string) => entries.filter((p) => p.kind === kind).length;
      expect(count("reference"), `${lang} reference`).toBe(35);
      expect(count("guide"), `${lang} guides`).toBe(guides.length);
      expect(count("answer"), `${lang} answers`).toBe(faqCount);
      expect(count("learn"), `${lang} articles`).toBe(learnArticles.length);
      expect(count("calculator"), `${lang} calculators`).toBe(CALCULATORS.length);
      expect(count("term"), `${lang} terms`).toBeGreaterThan(20);
      // Trust and legal pages are indexed so one search finds every policy.
      expect(count("legal"), `${lang} trust pages`).toBe(19);
      for (const entry of entries) {
        expect(entry.title.length).toBeGreaterThan(0);
        expect(entry.desc.length).toBeGreaterThan(0);
        if (entry.kind === "reference") expect(entry.headings.length).toBeGreaterThan(0);
        const file = path.join(site, lang === "en" ? "en" : "", entry.url.split("#")[0]);
        expect(existsSync(file), entry.url).toBe(true);
      }
    }
  });

  it("puts every guide, answer and glossary term in the knowledge-base tab", () => {
    for (const lang of ["he", "en"] as const) {
      const html = readFileSync(path.join(site, lang === "en" ? "en" : "", "docs.html"), "utf8");
      expect(html).toContain('id="quick"');
      expect(html).toContain('id="guides"');
      expect(html).toContain('id="reference"');
      expect(html).toContain('id="answers"');
      expect(html).toContain('id="learn"');
      expect(html).toContain('id="glossary"');
      expect(html).toContain('id="product"');
      expect(html).toContain('class="kb-tabs"');
      expect(html).toContain('data-kb-panel="overview"');
      expect(html).toContain('data-kb-panel="answers"');
      expect(html).toContain('data-kb-panel="learn"');
      expect(html).toContain('href="calculators.html"');
      expect(html).toContain("data-docs-filter");
      for (const article of learnArticles) {
        expect(html, `${lang} ${article.slug} link`).toContain(`learn-${article.slug}.html`);
        expect(html, `${lang} ${article.slug} title`).toContain(article.title[lang]);
      }

      for (const guide of guides) {
        expect(html, `${lang} ${guide.slug} card`).toContain(`guide-${guide.slug}.html`);
        expect(html, `${lang} ${guide.slug} title`).toContain(guide[lang].h1);
      }
      for (const topic of faq[lang].topics)
        topic.questions.forEach(([q]: [string, string], i: number) => {
          expect(html, `${lang} ${topic.id}-${i}`).toContain(`id="faq-${topic.id}-${i}"`);
          expect(html, `${lang} ${topic.id}-${i} question`).toContain(q);
        });
    }
  });

  it("ships the calculators tab with every calculator and live previews", () => {
    const live = CALCULATORS.filter((c) => c.interactive).length;
    for (const lang of ["he", "en"] as const) {
      const dir = lang === "en" ? "en" : "";
      const html = readFileSync(path.join(site, dir, "calculators.html"), "utf8");
      expect([...html.matchAll(/data-calc-panel="/g)]).toHaveLength(CALCULATORS.length);
      expect([...html.matchAll(/data-live="true"/g)]).toHaveLength(live);
      expect([...html.matchAll(/data-calc-form/g)]).toHaveLength(CALCULATORS.length);
      for (const calculator of CALCULATORS) {
        expect(html, `${lang} ${calculator.id}`).toContain(`id="calc-${calculator.id}"`);
        expect(html, `${lang} ${calculator.id} target`).toContain(
          `data-calc-target="${calculator.id}"`,
        );
      }
      expect(html).toContain("data-calc-search");
      expect(html).toContain('href="docs.html"');
    }
  });

  it("writes a canonical landing page for every calculator in both languages", () => {
    for (const lang of ["he", "en"] as const) {
      const dir = lang === "en" ? "en" : "";
      for (const calculator of CALCULATORS) {
        const file = path.join(site, dir, "calculators", `${calculator.slug}.html`);
        expect(existsSync(file), `${lang} ${calculator.slug}`).toBe(true);
        const html = readFileSync(file, "utf8");
        expect(html).toContain('id="calc-result"');
        expect(html).toContain("data-locale=");
        expect(html).toMatch(/"@type":\s*"WebApplication"/);
        expect(html).toMatch(/"@type":\s*"BreadcrumbList"/);
        expect(html).toContain('rel="canonical"');
      }
    }
  });

  it("redirects the old flat calculator URLs to the canonical pages", () => {
    for (const lang of ["he", "en"] as const) {
      const dir = lang === "en" ? "en" : "";
      for (const calculator of CALCULATORS) {
        const file = path.join(site, dir, `calculator-${calculator.id}.html`);
        expect(existsSync(file), `${lang} ${calculator.id}`).toBe(true);
        const html = readFileSync(file, "utf8");
        expect(html).toContain('content="noindex,follow"');
        expect(html).toContain(`/calculators/${calculator.slug}.html`);
      }
    }
  });

  it("links every calculator panel to its canonical page", () => {
    for (const dir of ["", "en"] as const) {
      const html = readFileSync(path.join(site, dir, "calculators.html"), "utf8");
      expect(html.match(/data-calc-panel="/g)?.length).toBe(CALCULATORS.length);
      expect(html.match(/class="calc-permalink"/g)?.length).toBe(CALCULATORS.length);
      for (const calculator of CALCULATORS)
        expect(html, calculator.slug).toContain(`href="calculators/${calculator.slug}.html"`);
    }
  });

  it("lists each calculator exactly once in each language in the sitemap", () => {
    const sitemap = readFileSync(path.join(site, "sitemap.xml"), "utf8");
    for (const calculator of CALCULATORS) {
      expect(sitemap).toContain(`/calculators/${calculator.slug}.html`);
      expect(sitemap).not.toContain(`/calculator-${calculator.id}.html`);
    }
    expect(sitemap.match(/<loc>[^<]*\/calculators\/[^<]+\.html<\/loc>/g)?.length).toBe(
      CALCULATORS.length * 4,
    );
  });

  it("keeps the static contributor count equal to the rendered list", () => {
    for (const dir of ["", "en"] as const) {
      const html = readFileSync(path.join(site, dir, "index.html"), "utf8");
      const count = Number(html.match(/data-gh="contributors">(\d+)</)?.[1]);
      // The hero shows the count; the list itself lives on the about page.
      const about = readFileSync(path.join(site, dir, "about.html"), "utf8");
      const listStart = about.indexOf("data-contributors");
      const list = about.slice(listStart, about.indexOf("</ul>", listStart));
      const people = [...list.matchAll(/<li>/g)].length;
      expect(count, dir || "he").toBe(people);
    }
  });

  it("ships a technical and on-page SEO layer", () => {
    const home = readFileSync(path.join(site, "index.html"), "utf8");
    expect(home).toMatch(/"@type":\s*"WebSite"/);
    expect(home).toMatch(/"@type":\s*"SoftwareApplication"/);
    expect(home).toMatch(/"@type":\s*"SearchAction"/);
    expect(home).toMatch(/name="robots"[^>]*content="index,follow/);
    // The footer links the changelog; the hero itself does not advertise it.
    expect(home).toContain('href="whats-new.html"');
    const hub = readFileSync(path.join(site, "docs.html"), "utf8");
    expect(hub).toMatch(/"@type":\s*"FAQPage"/);
    expect(hub).toMatch(/"@type":\s*"ItemList"/);
    const guide = readFileSync(path.join(site, "guide-install-step-by-step.html"), "utf8");
    expect(guide).toMatch(/"@type":\s*"HowTo"/);
    expect(guide).toMatch(/"@type":\s*"BreadcrumbList"/);
    const glossary = readFileSync(path.join(site, "docs-glossary.html"), "utf8");
    expect(glossary).toMatch(/"@type":\s*"DefinedTermSet"/);
    const sitemap = readFileSync(path.join(site, "sitemap.xml"), "utf8");
    expect(sitemap).toContain("calculators/mortgage.html");
    expect(sitemap).not.toContain("calculator-mortgage.html");
    expect(sitemap).toContain("<lastmod>");
    for (const entry of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g))
      expect(entry[1]).toContain("<lastmod>");
    const notFound = readFileSync(path.join(site, "404.html"), "utf8");
    expect(notFound).toContain('content="noindex');
  });

  it("writes a learning page for every article in both languages", () => {
    for (const lang of ["he", "en"] as const) {
      const dir = lang === "en" ? "en" : "";
      for (const article of learnArticles) {
        const file = path.join(site, dir, `learn-${article.slug}.html`);
        expect(existsSync(file), `${lang} ${article.slug}`).toBe(true);
        const html = readFileSync(file, "utf8");
        expect(html).toContain(article.title[lang]);
        expect(html).toContain('class="learn-takeaway"');
        expect(html).toContain('class="learn-calc"');
        expect(html).toContain("site-docs-nav.js");
      }
    }
  });

  it("ships documentation styles as a page-type sheet linked only by docs pages", () => {
    const css = readFileSync(path.join(site, "assets", "site-docs.css"), "utf8");
    expect(css.length).toBeGreaterThan(10000);
    for (const selector of [
      ".dx-layout",
      ".kb-hero",
      ".kb-tabs",
      ".kb-answers-layout",
      ".kb-product",
      ".learn-layout",
    ])
      expect(css, selector).toContain(selector);
    const bundle = readFileSync(path.join(site, "assets", "site.bundle.css"), "utf8");
    expect(bundle).not.toContain(".kb-hero");
    for (const file of ["docs.html", "en/docs.html", "docs-how-penny-works.html"])
      expect(readFileSync(path.join(site, file), "utf8"), file).toContain("site.docs.css");
  });

  it("puts the documentation tab in the main navigation", () => {
    for (const lang of ["he", "en"] as const) {
      const dir = lang === "en" ? "en" : "";
      for (const file of [
        "features.html",
        "index.html",
        "faq.html",
        "guides.html",
        "docs.html",
        "calculators.html",
      ]) {
        const html = readFileSync(path.join(site, dir, file), "utf8");
        expect(html, `${lang} ${file}`).toContain('<li><a href="docs.html"');
        expect(html, `${lang} ${file}`).toContain('<li><a href="calculators.html"');
      }
      const featuresHtml = readFileSync(path.join(site, dir, "features.html"), "utf8");
      const nav = featuresHtml.slice(featuresHtml.indexOf('<ul class="nav-links">'));
      const navBlock = nav.slice(0, nav.indexOf("</nav>"));
      expect(navBlock).toContain('href="docs.html"');
      expect(navBlock).toContain('href="calculators.html"');
      expect(navBlock).not.toContain('href="faq.html"');
      expect(navBlock).not.toContain("#demo");
      const guideHtml = readFileSync(
        path.join(site, dir, "guide-install-step-by-step.html"),
        "utf8",
      );
      expect(guideHtml, `${lang} guide bar`).toContain('class="kb-bar"');
      const faqHtml = readFileSync(path.join(site, dir, "faq.html"), "utf8");
      expect(faqHtml, `${lang} faq bar`).toContain('class="kb-bar"');
    }
  });

  it("keeps every indexable page metadata unique and complete", () => {
    const titles = new Map<string, string[]>();
    const descriptions = new Map<string, string[]>();
    for (const file of htmlFiles(site)) {
      if (path.basename(file).startsWith("google")) continue;
      const html = readFileSync(file, "utf8");
      if (/<meta[^>]+name="robots"[^>]+content="[^"]*noindex/i.test(html)) continue;
      const rel = path.relative(root, file);
      const siteRel = path.relative(site, file).replaceAll("\\", "/");
      const expectedUrl = `https://sergey-bar.github.io/Penny/${
        siteRel === "index.html" ? "" : siteRel.replace(/\/index\.html$/, "/")
      }`;
      const title = html
        .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        .replace(/\s+/g, " ")
        .trim();
      const description = html
        .match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1]
        ?.trim();
      expect(title, rel).toBeTruthy();
      expect(description, rel).toBeTruthy();
      expect(html, rel).toMatch(/rel="canonical"/);
      expect(html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]*)"/i)?.[1], rel).toBe(
        expectedUrl,
      );
      expect(html, rel).toMatch(/hreflang="he"/);
      expect(html, rel).toMatch(/hreflang="en"/);
      for (const block of html.matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
      ))
        expect(() => JSON.parse(block[1]), rel).not.toThrow();
      titles.set(title!, [...(titles.get(title!) ?? []), rel]);
      descriptions.set(description!, [...(descriptions.get(description!) ?? []), rel]);
    }
    expect([...titles].filter(([, files]) => files.length > 1)).toEqual([]);
    expect([...descriptions].filter(([, files]) => files.length > 1)).toEqual([]);
  });

  it("points every internal link in a documentation page at a file that exists", () => {
    const pagesOnDisk = htmlFiles(site).filter((f) => {
      const rel = path.relative(site, f).replaceAll("\\", "/");
      return (
        /^(docs|learn|calculators|calculator-)/.test(path.basename(f)) ||
        rel.startsWith("calculators/") ||
        rel.includes("/calculators/")
      );
    });
    expect(pagesOnDisk.length).toBeGreaterThanOrEqual(74);
    const missing: string[] = [];
    for (const file of pagesOnDisk) {
      const html = readFileSync(file, "utf8");
      for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
        if (/^(?:[a-z]+:|\/\/|#)/i.test(href)) continue;
        const clean = href.split("#")[0].split("?")[0];
        if (!clean) continue;
        const target = path.resolve(path.dirname(file), decodeURIComponent(clean));
        if (!existsSync(target)) missing.push(`${path.relative(root, file)} -> ${href}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("marks documentation pages as TechArticle and links a correction", () => {
    for (const dir of ["", "en"] as const) {
      const html = readFileSync(
        path.join(site, dir, "docs-how-numbers-are-calculated.html"),
        "utf8",
      );
      expect(html).toContain('"@type":"TechArticle"');
      expect(html).toContain('"@type":"FAQPage"');
      expect(html).toContain("github.com/Sergey-Bar/Penny/issues/new/choose");
      expect(html).not.toContain("undefined");
    }
  });

  it("links each feature page to its deep documentation", () => {
    for (const feature of features) {
      if (!feature.docs?.length) continue;
      for (const dir of ["", "en"] as const) {
        const html = readFileSync(path.join(site, dir, `feature-${feature.slug}.html`), "utf8");
        for (const slug of feature.docs)
          expect(html, `${feature.slug} -> ${slug}`).toContain(`docs-${slug}.html`);
      }
    }
  });
});
