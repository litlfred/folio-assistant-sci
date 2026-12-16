import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, relative } from "node:path";

import {
  readGuideFrontMatter,
  renderGuideForwardHtml,
  runCli,
  stageOwnDocsSite,
  stageOwnDocsSource,
} from "./stage-own-docs.ts";

const TMP = mkdtempSync(join(tmpdir(), "stage-own-docs-"));
afterAll(() => rmSync(TMP, { recursive: true, force: true }));

function put(base: string, rel: string, body: string): string {
  const p = join(base, ...rel.split("/"));
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, body);
  return p;
}

describe("stageOwnDocsSource stages reader-facing docs into site-source", () => {
  test("copiesGuidesAndAssetsExcludesSourceAndMeta", () => {
    const inst = join(TMP, "inst-a");
    const siteSource = join(TMP, "site-source-a");
    put(inst, "folio-assistant-sci.json", JSON.stringify({ name: "folio-assistant-sci" }));
    put(inst, "docs/index.md", "# Landing\n");
    put(inst, "docs/docs.json", "{}\n");
    put(inst, "docs/README.md", "# Generated README\n");
    put(inst, "docs/_data/foo.json", "{}\n");
    put(inst, "docs/source/guides-writing-a-paper/overview.md", "Source block\n");
    put(inst, "docs/site/guides/writing-a-paper.jsonld", "{}\n");
    put(inst, "docs/wireframes/editor-checkers/as-is.html", "<html/>\n");
    put(
      inst,
      "docs/guides/writing-a-paper.md",
      "---\ntitle: Writing a paper with folio-assistant\nparent: Authoring guides\nnav_order: 1\n---\n# Tutorial\n",
    );
    put(
      inst,
      "docs/guides/publishing-to-github-pages.md",
      "---\ntitle: \"Publishing your paper to GitHub Pages\"\nparent: Authoring guides\nnav_order: 2\n---\n# Publishing\n",
    );
    put(inst, "docs/assets/img/tutorial/01-github-repo-setup.png", "PNG-BYTES");

    const res = stageOwnDocsSource(siteSource, inst);
    expect(res.instance).toBe("folio-assistant-sci");
    expect(res.copied).toEqual([
      "folio-assistant-sci/assets/img/tutorial/01-github-repo-setup.png",
      "folio-assistant-sci/guides/publishing-to-github-pages.md",
      "folio-assistant-sci/guides/writing-a-paper.md",
    ]);
    expect(res.guidesIndexWritten).toBe(true);

    expect(existsSync(join(siteSource, "folio-assistant-sci/guides/writing-a-paper.md"))).toBe(true);
    expect(existsSync(join(siteSource, "folio-assistant-sci/assets/img/tutorial/01-github-repo-setup.png"))).toBe(true);
    expect(existsSync(join(siteSource, "folio-assistant-sci/index.md"))).toBe(false);
    expect(existsSync(join(siteSource, "folio-assistant-sci/docs.json"))).toBe(false);
    expect(existsSync(join(siteSource, "folio-assistant-sci/source"))).toBe(false);
    expect(existsSync(join(siteSource, "folio-assistant-sci/site"))).toBe(false);
    expect(existsSync(join(siteSource, "folio-assistant-sci/wireframes"))).toBe(false);
    expect(existsSync(join(siteSource, "folio-assistant-sci/_data"))).toBe(false);

    const guidesIndex = readFileSync(join(siteSource, "folio-assistant-sci/guides/index.md"), "utf-8");
    expect(guidesIndex).toContain("title: Authoring guides");
    expect(guidesIndex).toContain("has_children: true");
    expect(guidesIndex).toContain("- [Writing a paper with folio-assistant](writing-a-paper.html)");
    expect(guidesIndex).toContain("- [Publishing your paper to GitHub Pages](publishing-to-github-pages.html)");
  });

  test("parsesGuideFrontMatterWithFallback", () => {
    expect(readGuideFrontMatter("---\ntitle: 'Hello World'\nnav_order: 3\n---\nBody", "fallback")).toEqual({
      title: "Hello World",
      navOrder: 3,
    });
    expect(readGuideFrontMatter("No front matter", "my-slug")).toEqual({
      title: "my-slug",
      navOrder: 999,
    });
  });
});

describe("stageOwnDocsSite writes guide forwarding pages and release-IRI library files", () => {
  test("writesForwardsWithoutOverwritingExistingPages", () => {
    const inst = join(TMP, "inst-b");
    const builtSite = join(TMP, "built-site-b");
    put(inst, "folio-assistant-sci.json", JSON.stringify({ name: "folio-assistant-sci" }));
    put(inst, "library/milnorlink/manifest.jsonld", '{"@id":"library/milnorlink"}\n');
    put(inst, "library/milnorlink/sections/page-195.md", "# References\n");

    put(builtSite, "folio-assistant-sci/guides/writing-a-paper.html", "<html>Canonical tutorial</html>\n");
    put(builtSite, "folio-assistant-sci/guides/publishing-to-github-pages.html", "<html>Canonical publishing</html>\n");
    put(builtSite, "folio-assistant-sci/guides/nested/deep.html", "<html>Nested guide</html>\n");
    put(builtSite, "guides/existing.html", "<html>Keep me</html>\n");
    put(builtSite, "folio-assistant-sci/guides/existing.html", "<html>Canonical existing</html>\n");

    const res = stageOwnDocsSite(builtSite, inst);
    expect(res.forwardsWritten).toEqual([
      "guides/nested/deep.html",
      "guides/publishing-to-github-pages.html",
      "guides/writing-a-paper.html",
    ]);
    expect(res.forwardsSkipped).toEqual(["guides/existing.html"]);

    const fwd = readFileSync(join(builtSite, "guides/writing-a-paper.html"), "utf-8");
    expect(fwd).toContain('<meta http-equiv="refresh" content="0; url=../folio-assistant-sci/guides/writing-a-paper.html">');
    expect(fwd).toContain('<link rel="canonical" href="../folio-assistant-sci/guides/writing-a-paper.html">');
    expect(fwd).toContain('<a href="../folio-assistant-sci/guides/writing-a-paper.html">');

    const nestedFwd = readFileSync(join(builtSite, "guides/nested/deep.html"), "utf-8");
    expect(nestedFwd).toContain("url=../../folio-assistant-sci/guides/nested/deep.html");

    expect(readFileSync(join(builtSite, "guides/existing.html"), "utf-8")).toBe("<html>Keep me</html>\n");
    expect(existsSync(join(builtSite, "v0/library/milnorlink/manifest.jsonld"))).toBe(true);
    expect(existsSync(join(builtSite, "v0/library/milnorlink/index.html"))).toBe(true);
    expect(existsSync(join(builtSite, "v0/folio-assistant-sci/library/milnorlink/sections/page-195.md"))).toBe(true);
  });

  test("cliValidatesArgumentsAndRunsBothModes", () => {
    const inst = join(TMP, "inst-cli");
    const srcOut = join(TMP, "cli-src");
    const siteOut = join(TMP, "cli-site");
    put(inst, "folio-assistant-sci.json", JSON.stringify({ name: "folio-assistant-sci" }));
    put(inst, "docs/guides/writing-a-paper.md", "---\ntitle: Guide\n---\nHi\n");
    mkdirSync(siteOut, { recursive: true });
    put(siteOut, "folio-assistant-sci/guides/writing-a-paper.html", "<html/>\n");

    expect(runCli([], inst)).toBe(2);
    expect(runCli(["--source", srcOut, "--site", siteOut], inst)).toBe(2);
    expect(runCli(["--unknown"], inst)).toBe(2);
    expect(runCli(["--source", srcOut, "--root", inst])).toBe(0);
    expect(runCli(["--site", siteOut, "--root", inst])).toBe(0);
    expect(renderGuideForwardHtml('../folio-assistant-sci/guides/a"b.html')).toContain("&quot;");
  });
});

const FORBIDDEN_TUTORIAL_HANDLE_RE =
  /(?:^|\/\/|[^A-Za-z0-9-])(?:alice|bob|student)\.github\.io\b|github\.com\/(?:alice|bob|student)(?:\/|$)/gi;

function findForbiddenTutorialHandles(text: string): string[] {
  return Array.from(text.matchAll(FORBIDDEN_TUTORIAL_HANDLE_RE), (m) => m[0]);
}

function walkFilesWithExts(dir: string, exts: ReadonlySet<string>, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFilesWithExts(full, exts, out);
    } else if (entry.isFile() && exts.has(extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

describe("tutorial handle and broken-link refusal guards", () => {
  test("enforcesLinksRefuseAndFictionalTutorialHandles", () => {
    const repoRoot = join(import.meta.dir, "..");
    const indexConfig = JSON.parse(readFileSync(join(repoRoot, "index.config.json"), "utf-8")) as {
      layers?: Array<{ name?: string; site?: { build?: { links?: string } } }>;
    };
    const sciLayer = indexConfig.layers?.find((l) => l.name === "folio-assistant-sci");
    expect(sciLayer?.site?.build?.links).toBe("refuse");

    expect(findForbiddenTutorialHandles("https://example-math-student.github.io/even-integers-note/")).toEqual([]);
    expect(findForbiddenTutorialHandles("https://github.com/example-math-student/even-integers-note")).toEqual([]);
    expect(findForbiddenTutorialHandles("https://alice.github.io/demo").length).toBe(1);
    expect(findForbiddenTutorialHandles("https://bob.github.io/demo").length).toBe(1);
    expect(findForbiddenTutorialHandles("https://student.github.io/demo").length).toBe(1);
    expect(findForbiddenTutorialHandles("https://github.com/alice/demo").length).toBe(1);
    expect(findForbiddenTutorialHandles("https://github.com/bob/demo").length).toBe(1);
    expect(findForbiddenTutorialHandles("https://github.com/student/demo").length).toBe(1);

    const docsSourceRoot = join(repoRoot, "docs", "source");
    const scanned = walkFilesWithExts(docsSourceRoot, new Set([".md", ".ts", ".html"])).sort();
    expect(scanned.length).toBeGreaterThan(0);

    const offenders: string[] = [];
    for (const file of scanned) {
      const hits = findForbiddenTutorialHandles(readFileSync(file, "utf-8"));
      if (hits.length > 0) {
        offenders.push(`${relative(repoRoot, file)}: ${hits.join(", ")}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
