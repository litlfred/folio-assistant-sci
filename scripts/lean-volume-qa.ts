#!/usr/bin/env bun
/**
 * lean-volume-qa — one QA report per volume of a folio narrating a Lean
 * library, and one summary across volumes (skill `lean-library-ingestion`,
 * step 8, "QA report").
 *
 * Owner, 2026-12-04: *"make sure qa reports for issues we are finding in the
 * mathlib4 lean -> paper process. we need to make sure all lean papers /
 * volumes / libraries are good"*, and *"all content in narrative should have
 * explicit provenance to results in source docs"*.
 *
 * Every defect class found while reviewing the mathlib4 volumes is a named
 * check here. A check reads the volume's source (`--folio`); the checks that
 * can only be seen in the built page read the site (`--site`) when given.
 *
 * | check                 | severity | what fails it |
 * |-----------------------|----------|---------------|
 * | stub-chapter          | fail     | a chapter with no formal block, or whose overview is the generated module digest |
 * | narrative-flow        | fail     | `lean-narrative-flow`: a formal block not bracketed by prose, a list-like prose block, a by-kind section |
 * | no-source             | fail     | a chapter whose overview cites no source (`\cite`), or says it "follows best practice" |
 * | bare-citation         | fail     | a source named in prose (author, *title* after "follows", EGA, SGA, Stacks) with no `\cite` in the same sentence |
 * | provenance            | fail     | a narrative paragraph (≥ 25 words) with no link to a result, no `\cite` and no glossary term |
 * | blank-subject         | fail     | a module-table row whose Subject cell is empty |
 * | lean-only-link        | fail     | prose that links straight to Lean documentation instead of the glossary entry or result |
 * | cross-volume-link     | fail     | a link to another volume that does not exist in the folio; advisory when it lands on that volume's front matter |
 * | duplicate-heading     | fail     | a block whose first heading repeats its section's title, or a section titled like its chapter |
 * | literature-for-result | advisory | a theorem or definition that names a Lean declaration but cites no literature |
 * | site-bibliography     | fail     | (`--site`) a built page with `\cite` text left unrendered, or a citation that links nowhere |
 * | site-toc-markers      | fail     | (`--site`) the contents card shows both list markers and its own numbers |
 *
 * The rail, header, panel icon, Lean viewer theme and stale-preview checks are
 * made on the deployed preview by `rendered-verification`; they are listed in
 * the report with status `manual` so a reader sees they were not machine-run.
 *
 * Usage:
 *   bun run lean-volume-qa.ts --repo <root> [--folio folio/<slug> ...]
 *       [--site <built site dir>] [--out <dir>] [--strict]
 *
 * Without --folio, every `folio/*` directory with a paper manifest is a
 * volume. --out writes `<slug>.qa.json` per volume, `summary.json`,
 * `summary.md` and `index.html`. --strict exits 1 when any volume fails.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

import { chaptersOf, judgeChapter, readChapter, words, type Section } from "./lean-narrative-flow.ts";

export type Severity = "fail" | "advisory";
export type Finding = { check: string; severity: Severity; file: string; problem: string };

export const CHECKS: { id: string; severity: Severity | "manual"; what: string }[] = [
  { id: "stub-chapter", severity: "fail", what: "chapter has no formal result, or its overview is the generated module digest" },
  { id: "narrative-flow", severity: "fail", what: "formal blocks bracketed by prose; no list-like prose; no by-kind sections" },
  { id: "no-source", severity: "fail", what: "every chapter cites the source its order of subjects follows" },
  { id: "bare-citation", severity: "fail", what: "every named source is a \\cite, linked to the bibliography" },
  { id: "provenance", severity: "fail", what: "every narrative paragraph links a result, a glossary term or a source" },
  { id: "blank-subject", severity: "fail", what: "every module-table row has a subject" },
  { id: "lean-only-link", severity: "fail", what: "prose links go to the glossary or the result, not straight to Lean docs" },
  { id: "cross-volume-link", severity: "fail", what: "links to other volumes resolve, and land on a chapter rather than front matter" },
  { id: "volume-cross-reference", severity: "fail", what: "a mention of another volume (\"the analysis volume\") links to it" },
  { id: "glossary-term", severity: "fail", what: "every defined term in prose links to its glossary entry (:refterm) at its first use in the block" },
  { id: "duplicate-heading", severity: "fail", what: "no heading repeats its section's or chapter's title" },
  { id: "literature-for-result", severity: "advisory", what: "results and definitions cite the literature as well as Lean" },
  { id: "site-bibliography", severity: "fail", what: "built pages render every \\cite as a linked citation" },
  { id: "site-toc-markers", severity: "fail", what: "contents card shows one numbering, not list markers as well" },
  { id: "rail-heading", severity: "manual", what: "left rail heading reads the library name (mathlib4)" },
  { id: "header-and-chrome", severity: "manual", what: "header 'mathlib4: Vol. <Name>', locale picker right, harness chrome" },
  { id: "one-icon-panel", severity: "manual", what: "one icon opens a combined panel (sources, bibliography, Lean)" },
  { id: "sidebar-matches-volume", severity: "manual", what: "the sidebar TOC is the open volume's own" },
  { id: "lean-viewer-theme", severity: "manual", what: "rendered Lean follows dark/light mode; library tree indented" },
  { id: "stale-preview", severity: "manual", what: "no other volume's stub served from this preview (redirects to its own)" },
];

const FORMAL = new Set(["definition", "theorem", "lemma", "proposition", "corollary", "conjecture"]);
const DIGEST = /principal modules describe themselves/i;
const BEST_PRACTICE = /follows best practice/i;
const NAMED_SOURCES = /\b(Bourbaki|Hartshorne|Grothendieck|EGA|SGA|Stacks Project|Vakil|Serre|Atiyah|Macdonald|Mac Lane|Lang|Rudin|Silverman|Hatcher|Diestel|Durrett|Walters|Milne|Leinster|Riehl|Marker|Goerss|Jardine|Etingof|Davey|Priestley|Scholze|Clausen)\b/;
const LEAN_DOCS = /\]\((https?:\/\/[^)]*mathlib4_docs[^)]*|[^)]*\/lean\/[^)]*)\)/;

/** Prose with code, math and citations removed, for matching names in running text. */
function prose(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$\n]*\$/g, " ")
    .replace(/`[^`\n]*`/g, " ");
}

/** Sentences of a paragraph (rough: split on . ! ? followed by space and a capital). */
function sentences(p: string): string[] {
  return p.split(/(?<=[.!?])\s+(?=[A-Z*_\[])/);
}

function paragraphs(md: string): string[] {
  return md.replace(/```[\s\S]*?```/g, "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

export function bareCitations(md: string): string[] {
  const out: string[] = [];
  for (const para of paragraphs(md)) {
    if (para.startsWith("|")) continue;
    for (const s of sentences(prose(para))) {
      if (/\\cite/.test(s)) continue;
      const stripped = s.replace(/\[[^\]]*\]\([^)]*\)/g, " ");
      const m = stripped.match(NAMED_SOURCES);
      if (m) out.push(`names ${m[1]} without a \\cite: "${s.trim().slice(0, 120)}"`);
      else if (/\bfollows?\b[^.]*\*[^*]+\*/.test(stripped)) out.push(`names a work after "follows" without a \\cite: "${s.trim().slice(0, 120)}"`);
    }
  }
  return out;
}

export function hasProvenance(para: string): boolean {
  return /\]\(#/.test(para) || /\\cite/.test(para) || /:(refterm|defterm)\[/.test(para) || /\\(refterm|defterm|hyperref)/.test(para);
}

function moduleRows(md: string): { module: string; subject: string }[] {
  const rows: { module: string; subject: string }[] = [];
  for (const line of md.split("\n")) {
    const c = line.split("|").map((x) => x.trim());
    if (c.length < 4 || !/^`?Mathlib\./.test(c[1])) continue;
    rows.push({ module: c[1].replace(/`/g, ""), subject: c[2] });
  }
  return rows;
}


/** Every term the folio defines (`defines` slugs, all volumes), slug → volume. */
export function glossaryOf(folioRoot: string): Map<string, string> {
  const terms = new Map<string, string>();
  const walk = (d: string, vol: string) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      if (statSync(p).isDirectory()) walk(p, vol);
      else if (e.endsWith(".ts")) {
        const m = readFileSync(p, "utf8").match(/["']?defines["']?\s*:\s*\[([^\]]*)\]/);
        if (m) for (const t of m[1].matchAll(/["']([^"']+)["']/g)) if (!terms.has(t[1])) terms.set(t[1], vol);
      }
    }
  };
  for (const v of readdirSync(folioRoot)) if (statSync(join(folioRoot, v)).isDirectory() && existsSync(join(folioRoot, v, `${v}.ts`))) walk(join(folioRoot, v), v);
  return terms;
}

/**
 * Terms that are also ordinary words of mathematical prose: they count as a use
 * of the glossary term only with the qualifier that makes them that term
 * ("a unique structure" is not a first-order structure).
 */
const QUALIFIED: Record<string, RegExp> = {
  structure: /(first-order|\bL-|\$L\$-|model-theoretic|\bsigma-)\s*structures?\b/i,
};

/**
 * Defined terms used in a block's running prose without a glossary link. One
 * link per block suffices: a term linked once (`:refterm`, or a cross-volume
 * `../<vol>/index.html#term-<slug>`) is not reported again in that block.
 */
export function unlinkedTerms(md: string, terms: Iterable<string>, own: Set<string>): string[] {
  const text = prose(md)
    .replace(/:(refterm|defterm)\[[^\]]*\](\{[^}]*\})?/g, " ")
    .replace(/\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\\cite(\[[^\]]*\])?\{[^}]*\}/g, " ")
    .replace(/^\s*\|.*$/gm, " ")
    // Subject names are not the terms inside them ("group theory", "linear algebra").
    .replace(/\b[\w-]+ (theory|algebra|geometry|topology|analysis|combinatorics)\b/gi, " ")
    // A Lean file and a Lean structure are not the mathematical module and structure.
    .replace(/\b(this|these|those|each|every|its|their|other|remaining|principal|Mathlib|Lean|\d+)\s+(modules?)\b/gi, " ")
    .replace(/\bmodules?\s+(of this|table|listed|in import order)\b/gi, " ")
    .replace(/\b(Lean|Mathlib|bundled|a|the)\s+structures?\s+(`|\[|carrying|with fields|whose fields)/gi, " ")
    .replace(/\b(Lean|Mathlib)\s+structures?\b/gi, " ");
  const out: string[] = [];
  for (const slug of terms) {
    if (own.has(slug) || slug.length < 4) continue;
    const words = slug.replace(/-/g, " ");
    const re = new RegExp(`(?<![\\w-])${words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?(?![\\w-])`, "i");
    const q = QUALIFIED[slug];
    if (q && !q.test(text)) continue;
    if (re.test(text) && !new RegExp(`\\{#${slug}\\}|#term-${slug}\\)|:(refterm|defterm)\\[${words}`, "i").test(md)) out.push(slug);
  }
  return out;
}

/** Mentions of another volume by name ("the analysis volume") in a sentence that does not link it. */
export function unlinkedVolumeMentions(md: string, volumes: Map<string, string>, self: string): string[] {
  const out: string[] = [];
  // Longest title first, and each match is blanked, so "linear algebra volume"
  // is not also read as "algebra volume".
  const byLength = [...volumes].filter(([slug, t]) => slug !== self && t).sort((a, b) => b[1].length - a[1].length);
  for (const para of paragraphs(md))
    for (const s of sentences(para)) {
      let rest = s;
      for (const [slug, title] of byLength) {
        const re = new RegExp(`(?<![\\w-])${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} volume\\b`, "gi");
        if (!re.test(rest)) continue;
        rest = rest.replace(re, (m) => " ".repeat(m.length));
        if (!s.includes(`](../${slug}/`)) out.push(`mentions the ${title} volume without linking it: "${s.trim().slice(0, 120)}"`);
      }
    }
  return out;
}

function chapterTitle(ts: string): string {
  return readFileSync(ts, "utf8").match(/title\s*:\s*"([^"]*)"/)?.[1] ?? "";
}

export function judgeVolume(repo: string, folio: string): Finding[] {
  const out: Finding[] = [];
  const root = join(repo, folio);
  const volumes = new Set(readdirSync(dirname(root)).filter((d) => statSync(join(dirname(root), d)).isDirectory()));
  const add = (check: string, file: string, problem: string, severity: Severity = "fail") =>
    out.push({ check, severity, file: relative(repo, file), problem });

  const terms = glossaryOf(dirname(root));
  const volTitles = new Map<string, string>();
  for (const v of volumes) {
    const m = join(dirname(root), v, `${v}.ts`);
    if (existsSync(m)) volTitles.set(v, (readFileSync(m, "utf8").match(/title\s*:\s*"([^"]*)"/)?.[1] ?? "").toLowerCase());
  }
  const self = basename(root);
  for (const ch of chaptersOf(root).sort()) {
    const dir = dirname(ch);
    const sections: Section[] = readChapter(ch);
    const items = sections.flatMap((s) => s.items);
    const overview = items.find((i) => /-overview$/.test(i.name) || i.name === "introduction");
    const isFront = /front-matter|back-matter/.test(dir);
    const ctitle = chapterTitle(ch);

    if (!isFront) {
      if (!items.some((i) => FORMAL.has(i.kind)))
        add("stub-chapter", ch, `no definition or theorem: the chapter states no result (${items.length} block(s))`);
      if (overview && DIGEST.test(overview.md))
        add("stub-chapter", join(dir, `${overview.name}.md`), "overview is the generated module digest, not an account of the subject");
      if (!overview || !/\\cite/.test(overview.md))
        add("no-source", overview ? join(dir, `${overview.name}.md`) : ch, "the chapter cites no source for its order of subjects");
      if (overview && BEST_PRACTICE.test(overview.md))
        add("no-source", join(dir, `${overview.name}.md`), "says it 'follows best practice': name and cite the textbook it follows");
    }

    for (const f of judgeChapter(sections)) add("narrative-flow", join(dir, `${f.block}.md`), f.problem);

    for (const s of sections) {
      if (ctitle && s.title.trim().toLowerCase() === ctitle.trim().toLowerCase() && sections.length > 1)
        add("duplicate-heading", ch, `section "${s.title}" repeats the chapter title`);
      for (const it of s.items) {
        const file = join(dir, `${it.name}.md`);
        const h = it.md.match(/^#{1,6}\s+(.+)$/m)?.[1]?.trim();
        if (h && h.toLowerCase() === s.title.trim().toLowerCase()) add("duplicate-heading", file, `heading "${h}" repeats its section title`);

        if (/-modules$/.test(it.name)) {
          for (const r of moduleRows(it.md)) if (!r.subject) add("blank-subject", file, `${r.module} has no subject`);
          continue;
        }
        for (const b of bareCitations(it.md)) add("bare-citation", file, b);
        for (const b of unlinkedVolumeMentions(it.md, volTitles, self)) add("volume-cross-reference", file, b);
        if (it.kind !== "proof") {
          const tsf = join(dir, `${it.name}.ts`);
          const own = new Set<string>([...(existsSync(tsf) ? readFileSync(tsf, "utf8") : "").matchAll(/["']?defines["']?\s*:\s*\[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/["']([^"']+)["']/g)].map((t) => t[1])));
          const un = unlinkedTerms(it.md, terms.keys(), own);
          if (un.length) add("glossary-term", file, `defined term(s) used without a glossary link: ${un.slice(0, 12).join(", ")}${un.length > 12 ? ` … (${un.length})` : ""}`);
        }
        if (!["proof"].includes(it.kind)) {
          for (const para of paragraphs(it.md)) {
            if (para.startsWith("|") || para.startsWith("*Lean:*") || para.startsWith("*Source:*")) continue;
            if (!FORMAL.has(it.kind) && !/^In Mathlib:/.test(para) && LEAN_DOCS.test(para)) add("lean-only-link", file, "links straight to Lean documentation; link the glossary entry or the result block");
            if ((it.kind === "prose" || it.kind === "remark") && words(para) >= 25 && !hasProvenance(para))
              add("provenance", file, `paragraph with no link to a result, glossary term or source: "${para.slice(0, 100)}…"`);
          }
        }
        for (const m of it.md.matchAll(/\]\(\.\.\/([^/)]+)\/[^)#]*(#[^)]*)?\)/g)) {
          if (!volumes.has(m[1])) add("cross-volume-link", file, `links to volume "${m[1]}", which is not in the folio`);
          else if (m[2] === "#chap:front-matter")
            add("cross-volume-link", file, `link to ${m[1]} lands on its front matter; point it at the chapter or result meant`, "advisory");
        }
        if (FORMAL.has(it.kind)) {
          const ts = join(dir, `${it.name}.ts`);
          const t = existsSync(ts) ? readFileSync(ts, "utf8") : "";
          if (/["']?lean["']?\s*:/.test(t) && !/\\cite/.test(it.md) && !/cites\s*:\s*\[\s*"/.test(t))
            add("literature-for-result", file, `${it.kind} cites Lean but no literature`, "advisory");
        }
      }
    }
  }
  return out;
}

/** The page less its script elements, for scanning text (not a sanitiser: nothing is rendered). */
function withoutScripts(html: string): string {
  const lower = html.toLowerCase();
  let out = "";
  let i = 0;
  for (;;) {
    const a = lower.indexOf("<script", i);
    if (a < 0) return out + html.slice(i);
    out += html.slice(i, a);
    const b = lower.indexOf("</script", a);
    if (b < 0) return out;
    const c = lower.indexOf(">", b);
    i = c < 0 ? html.length : c + 1;
  }
}

/** Checks that need the built page. */
export function judgeSite(site: string, slug: string): Finding[] {
  const out: Finding[] = [];
  for (const loc of readdirSync(site)) {
    const d = join(site, loc, slug);
    if (!existsSync(d)) continue;
    for (const f of ["index.hydrated.html", "index.html"]) {
      const p = join(d, f);
      if (!existsSync(p)) continue;
      const html = readFileSync(p, "utf8");
      const body = withoutScripts(html);
      if (/\\cite(\[[^\]]*\])?\{/.test(body)) out.push({ check: "site-bibliography", severity: "fail", file: relative(site, p), problem: "unrendered \\cite in the page" });
      for (const m of body.matchAll(/<span class="cite"[^>]*>([\s\S]*?)<\/span>/g))
        if (!/<a href=/.test(m[1])) out.push({ check: "site-bibliography", severity: "fail", file: relative(site, p), problem: `citation links nowhere: ${m[1].slice(0, 60)}` });
      const card = html.match(/class="fa-contents-card"[\s\S]*?<\/nav>/)?.[0] ?? "";
      if (/<ol(?![^>]*list-style:\s*none)/.test(card) && /class="fa-num"/.test(card) && !/\.fa-contents[^{]*\{[^}]*list-style:\s*none/.test(html))
        out.push({ check: "site-toc-markers", severity: "fail", file: relative(site, p), problem: "contents card has list markers and its own numbers" });
    }
  }
  return out;
}

export function volumesOf(repo: string): string[] {
  const f = join(repo, "folio");
  return readdirSync(f)
    .filter((d) => existsSync(join(f, d, `${d}.ts`)) && /export default paper\(/.test(readFileSync(join(f, d, `${d}.ts`), "utf8")))
    .map((d) => `folio/${d}`);
}

type Report = { volume: string; status: "pass" | "fail"; counts: Record<string, number>; advisories: number; findings: Finding[] };

function report(volume: string, findings: Finding[]): Report {
  const counts: Record<string, number> = {};
  for (const c of CHECKS) if (c.severity !== "manual") counts[c.id] = 0;
  for (const f of findings) counts[f.check] = (counts[f.check] ?? 0) + 1;
  const fails = findings.filter((f) => f.severity === "fail").length;
  return { volume, status: fails ? "fail" : "pass", counts, advisories: findings.length - fails, findings };
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function summaryMd(rs: Report[], blob?: string): string {
  const ids = CHECKS.filter((c) => c.severity !== "manual").map((c) => c.id);
  let s = `# Lean volume QA\n\n${rs.filter((r) => r.status === "pass").length} of ${rs.length} volume(s) pass.\n\n| volume | status | ${ids.join(" | ")} |\n|---|---|${ids.map(() => "---").join("|")}|\n`;
  for (const r of rs) s += `| ${basename(r.volume)} | ${r.status} | ${ids.map((i) => r.counts[i] || "").join(" | ")} |\n`;
  s += `\nChecks:\n\n${CHECKS.map((c) => `- \`${c.id}\` (${c.severity}): ${c.what}`).join("\n")}\n`;
  for (const r of rs.filter((r) => r.findings.length)) {
    s += `\n## ${basename(r.volume)}\n\n`;
    for (const f of r.findings.slice(0, 200)) s += `- \`${f.check}\` ${f.severity === "advisory" ? "(advisory) " : ""}${blob ? `[${f.file}](${blob}/${f.file})` : f.file}: ${f.problem}\n`;
    if (r.findings.length > 200) s += `- … ${r.findings.length - 200} more in \`${basename(r.volume)}.qa.json\`\n`;
  }
  return s;
}

function summaryHtml(rs: Report[]): string {
  const ids = CHECKS.filter((c) => c.severity !== "manual").map((c) => c.id);
  const rows = rs
    .map((r) => `<tr class="${r.status}"><td><a href="#${basename(r.volume)}">${basename(r.volume)}</a></td><td>${r.status}</td>${ids.map((i) => `<td>${r.counts[i] || ""}</td>`).join("")}</tr>`)
    .join("\n");
  const det = rs
    .filter((r) => r.findings.length)
    .map((r) => `<h2 id="${basename(r.volume)}">${basename(r.volume)}</h2><ul>${r.findings.map((f) => `<li><code>${f.check}</code> ${f.severity === "advisory" ? "<em>advisory</em> " : ""}<code>${esc(f.file)}</code>: ${esc(f.problem)}</li>`).join("")}</ul>`)
    .join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Lean volume QA</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{color-scheme:light dark}body{font:14px/1.5 system-ui,sans-serif;margin:1.5rem;max-width:80rem}table{border-collapse:collapse}td,th{border:1px solid #8884;padding:.2rem .5rem;text-align:center}td:first-child{text-align:left}tr.fail td:nth-child(2){color:#c33;font-weight:600}tr.pass td:nth-child(2){color:#2a2}th{writing-mode:vertical-rl;transform:rotate(180deg);font-weight:500}li{margin:.15rem 0}
</style></head><body><h1>Lean volume QA</h1><p>${rs.filter((r) => r.status === "pass").length} of ${rs.length} volume(s) pass. Checks: ${CHECKS.map((c) => `<code title="${esc(c.what)}">${c.id}</code> (${c.severity})`).join(", ")}.</p>
<table><tr><th>volume</th><th>status</th>${ids.map((i) => `<th>${i}</th>`).join("")}</tr>${rows}</table>${det}</body></html>`;
}

/** The groups of the shared QA page, by what the reader must do (chunk-capacity §QA reports). */
export const GROUPS: [string, string[]][] = [
  ["Sources and citations", ["no-source", "bare-citation", "site-bibliography", "literature-for-result"]],
  ["Provenance and glossary", ["provenance", "glossary-term"]],
  ["Links", ["cross-volume-link", "volume-cross-reference", "lean-only-link"]],
  ["Structure and narrative", ["stub-chapter", "narrative-flow", "duplicate-heading", "blank-subject", "site-toc-markers"]],
];

const FIX: Record<string, string> = {
  "stub-chapter": "Write the chapter: its formal results, each bracketed by prose, and an overview of your own words.",
  "narrative-flow": "Put prose before and after each formal block; turn list-like prose into sentences; order sections by subject, not by kind.",
  "no-source": "Cite, in the chapter overview, the source whose order of subjects the chapter follows.",
  "bare-citation": "Replace the named source with a \\cite{key} that the bibliography resolves.",
  "provenance": "Link the paragraph to the result it describes, a glossary term, or a \\cite of its source.",
  "blank-subject": "Fill in the Subject cell of the module-table row.",
  "lean-only-link": "Link the glossary entry or the result instead of the Lean documentation page.",
  "cross-volume-link": "Point the link at the chapter or result meant, not the volume's front matter.",
  "volume-cross-reference": "Make the mention of the other volume a link to it.",
  "glossary-term": "Wrap the first use of the term in the block as :refterm[term]{#slug}.",
  "duplicate-heading": "Rename or drop the heading that repeats its section's or chapter's title.",
  "literature-for-result": "Add a \\cite of the literature for the result beside its Lean name.",
  "site-bibliography": "Check the cited key exists in the bibliography and rebuild the site.",
  "site-toc-markers": "Drop the list markers or the generated numbers in the contents card.",
};

/** The shared QA page model (cat-harness-tools `pipeline/qa-report-page.ts`) for one or more volumes. */
export function qaPageModel(rs: Report[], opts: { title: string; crumb: string; axis: "chapter" | "volume"; blob?: string; report: (r: Report) => string }) {
  const group: Record<string, string> = Object.fromEntries(GROUPS.flatMap(([g, cs]) => cs.map((c) => [c, g])));
  const commit = opts.blob?.split("/").pop();
  const edit = opts.blob?.replace("/blob/", "/edit/");
  return {
    title: opts.title,
    crumb: opts.crumb,
    groups: GROUPS.map(([g]) => g),
    checks: CHECKS.filter((c) => c.severity !== "manual").map((c) => ({
      id: c.id,
      title: c.id.replace(/-/g, " "),
      what: c.what,
      severity: c.severity as "fail" | "advisory",
      group: group[c.id] ?? "Structure and narrative",
      tool: "folio-assistant-sci/scripts/lean-volume-qa.ts",
      skill: "lean-library-ingestion",
      fixProcess: "content-author (folio-assistant-core)",
      fixSkill: "lean-library-ingestion",
      fixHint: FIX[c.id],
    })),
    findings: rs.flatMap((r) =>
      r.findings.map((f) => {
        const p = f.file.split("/");
        const slug = basename(r.volume);
        return {
          check: f.check,
          severity: f.severity,
          where: p.slice(p[0] === "folio" ? 2 : 0).join(" › "),
          detail: f.problem,
          axes: { chapter: p[0] === "folio" && p.length > 3 ? p[2] : "(volume)", volume: slug },
          content: {
            path: f.file,
            rendered: `../${slug}/`,
            view: opts.blob && p[0] === "folio" ? `${opts.blob}/${f.file}` : undefined,
            edit: edit && p[0] === "folio" ? `${edit}/${f.file}` : undefined,
          },
          run: { report: opts.report(r), commit },
        };
      }),
    ),
    axes: [{ key: opts.axis, label: opts.axis }],
    run: commit ? `commit ${commit.slice(0, 8)}` : undefined,
    manual: CHECKS.filter((c) => c.severity === "manual").map((c) => c.what),
    contract: { label: "lean-volume-qa/v1" },
  };
}

async function main() {
  const a = process.argv.slice(2);
  const all = (k: string) => a.flatMap((x, i) => (x === k ? [a[i + 1]] : []));
  const get = (k: string) => all(k)[0];
  const repo = get("--repo") ?? process.cwd();
  const vols = all("--folio").length ? all("--folio") : volumesOf(repo);
  const site = get("--site");
  const reports = vols.map((v) => report(v, [...judgeVolume(repo, v), ...(site ? judgeSite(site, basename(v)) : [])]));
  for (const r of reports) console.log(`${r.status} ${r.volume}  ${Object.entries(r.counts).filter(([, n]) => n).map(([k, n]) => `${k}=${n}`).join(" ") || "clean"}`);
  const out = get("--out");
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const r of reports) writeFileSync(join(out, `${basename(r.volume)}.qa.json`), JSON.stringify({ $schema: "lean-volume-qa/v1", checks: CHECKS, ...r }, null, 2) + "\n");
    writeFileSync(join(out, "summary.json"), JSON.stringify({ $schema: "lean-volume-qa-summary/v1", checks: CHECKS, volumes: reports.map(({ findings: _findings, ...r }) => r) }, null, 2) + "\n");
    writeFileSync(join(out, "summary.md"), summaryMd(reports, get("--blob")));
    // The shared QA page (cat-harness-tools pipeline/qa-report-page.ts): one
    // page per volume, by chapter, and an index across volumes, by volume.
    // A platform older than that module keeps the plain summary table.
    const shared = await import("@litlfred/cat-harness-tools/pipeline/qa-report-page.ts").catch(() => null);
    if (shared) {
      const blob = get("--blob");
      for (const r of reports) {
        const slug = basename(r.volume);
        const m = qaPageModel([r], { title: `${slug} — QA report`, crumb: `Lean volumes › ${slug}`, axis: "chapter", blob, report: () => `${slug}.qa.json` });
        writeFileSync(join(out, `${slug}.html`), shared.renderQaReportPage({ ...m, rawHref: `${slug}.qa.json` }));
      }
      const all = qaPageModel(reports, { title: "Lean volumes — QA report", crumb: "Lean volumes", axis: "volume", blob, report: (r) => `${basename(r.volume)}.html` });
      writeFileSync(join(out, "index.html"), shared.renderQaReportPage({ ...all, rawHref: "summary.json", delta: `${reports.filter((r) => r.status === "pass").length} of ${reports.length} volume(s) pass` }));
    } else writeFileSync(join(out, "index.html"), summaryHtml(reports));
  }
  const failing = reports.filter((r) => r.status === "fail").length;
  console.log(`${reports.length - failing} of ${reports.length} volume(s) pass`);
  if (failing && a.includes("--strict")) process.exit(1);
}

if (import.meta.main) await main();
