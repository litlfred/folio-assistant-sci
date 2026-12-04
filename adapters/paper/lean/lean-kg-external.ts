#!/usr/bin/env bun
/**
 * lean-kg-external — doc-gen4 declaration data for declarations a folio cites
 * from an EXTERNAL Lean library, read from that library's published doc-gen4
 * site, so they render in the Lean KG like the folio's own.
 *
 * Owner, 2026-12-04, on the mathlib4 volumes: *"this was all supposed to be
 * rendered nice lean"*. A block whose `lean.ref` is `mathlib:<Decl>` names a
 * declaration of upstream Mathlib, which the folio does not build. Building
 * doc-gen4 over Mathlib is hours; the community already publishes it. This
 * reads it:
 *
 * 1. every `<package>:<Decl>` lean.ref under `--content-root` for the given
 *    `--package`;
 * 2. the site's `declarations/declaration-data.bmp` (name → kind, docLink),
 *    which names each declaration's module page;
 * 3. each module page, from which the declaration's `<div class="decl">` gives
 *    what doc-gen4 would have written to `declaration-data-<Module>.bmp`: the
 *    `decl_header` HTML, the doc comment, the kind and the source link.
 *
 * The result is a doc-gen4 doc-data directory, one `declaration-data-<Module>.bmp`
 * per module holding only the cited declarations, plus doc-gen4's `style.css`
 * at `<out>/../doc/style.css` where `lean-kg-publish --doc-data` looks for it.
 * Feed it to `lean-kg-publish.ts --doc-data <out> --content-root <root>` with no
 * `--modules`: every signature link then goes to the external site.
 *
 *   bun run folio-assistant-sci/adapters/paper/lean/lean-kg-external.ts \
 *     --content-root folio --package mathlib --out _lean/doc-data \
 *     [--docs https://leanprover-community.github.io/mathlib4_docs]
 *
 * Stated limit: the external site documents ITS library's current revision,
 * not the revision the folio pins; a declaration renamed since is reported
 * missing, and nothing is invented for it.
 *
 * Exit 0 written (missing declarations are listed, not fatal); 1 nothing could
 * be read from the site; 2 usage.
 *
 * @module folio-assistant-sci/adapters/paper/lean/lean-kg-external
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { DocGenDecl, DocGenModule } from "./lean-kg-ingest.ts";
import { moduleOfDocPath } from "./lean-kg-ingest.ts";
import { DEFAULT_EXTERNAL_BASE } from "./lean-render.ts";

/** Every declaration named by a `<pkg>:<Decl>` lean.ref under `root`, for `pkg`. Reads JS-object and JSON-style manifests. */
export function citedDeclarations(root: string, pkg: string): string[] {
  const out = new Set<string>();
  const re = new RegExp(`(?:\\bref|"ref")\\s*:\\s*"${pkg.replace(/[^a-z0-9-]/g, "")}:([^"]+)"`, "g");
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (e.name.endsWith(".ts")) for (const m of readFileSync(abs, "utf-8").matchAll(re)) out.add(m[1]!.trim());
    }
  };
  walk(root);
  return [...out].sort();
}

/** The end index (exclusive) of the element whose `<div` opens at `start`, counting nested divs. */
export function divEnd(html: string, start: number): number {
  const tag = /<(\/?)div\b[^>]*>/gi;
  tag.lastIndex = start;
  let depth = 0;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index + m[0].length;
  }
  return html.length;
}

const decodeAttr = (s: string): string =>
  s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]!);

/**
 * Rewrite a scraped page's hrefs: with `docsBase`, a link into the docs site
 * becomes root-relative (`./Mathlib/X.html#y`), as doc-gen4 writes it in
 * declaration data; every other link (and every link, without `docsBase`)
 * becomes absolute.
 */
export function rootRelative(html: string, pageUrl: string, docsBase: string | undefined): string {
  const base = docsBase === undefined ? undefined : docsBase.endsWith("/") ? docsBase : `${docsBase}/`;
  return html.replace(/\bhref="([^"]*)"/g, (whole, href: string) => {
    let abs: string;
    try {
      abs = new URL(decodeAttr(href), pageUrl).href;
    } catch {
      return whole;
    }
    return `href="${base !== undefined && abs.startsWith(base) ? `./${abs.slice(base.length)}` : abs}"`;
  });
}

/**
 * One declaration's doc-gen4 data, from its module page: the `decl_header`
 * (doc-gen4's `docInfoHeader`), the doc comment (the HTML between the header
 * and the first structural section after it), the kind (the class of the
 * declaration's inner div) and the source link. Undefined when the page does
 * not hold the declaration.
 */
export function extractDecl(html: string, name: string, pageUrl: string, docsBase: string): DocGenDecl | undefined {
  const id = name.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const open = new RegExp(`<div class="decl(?: sorried)?" id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">`).exec(html);
  if (!open) return undefined;
  const decl = html.slice(open.index, divEnd(html, open.index));
  const kind = /^<div[^>]*>\s*<div class="([^"]+)"/.exec(decl)?.[1] ?? "other";
  const source = /<div class="gh_link">\s*<a href="([^"]+)"/.exec(decl)?.[1];
  const h = decl.indexOf('<div class="decl_header"');
  if (h < 0) return undefined;
  const hEnd = divEnd(decl, h);
  const header = rootRelative(decl.slice(h, hEnd), pageUrl, docsBase);
  // The doc comment is the run of nodes after the header, up to the first
  // structural part doc-gen4 appends (fields, constructors, equations, instances).
  const rest = decl.slice(hEnd, decl.lastIndexOf("</div>", decl.lastIndexOf("</div>") - 1));
  const stop = /<(?:ul class="(?:structure_fields|constructors|inductive_ctors)"|details\b|div class="(?:equations|instances|structure_fields|decl_extends)")/.exec(rest);
  const docHtml = (stop ? rest.slice(0, stop.index) : rest).trim();
  const sourceLink = source ? decodeAttr(source) : undefined;
  const line = sourceLink ? Number(/#L(\d+)/.exec(sourceLink)?.[1]) || undefined : undefined;
  const pagePath = pageUrl.startsWith(docsBase) ? pageUrl.slice(docsBase.replace(/\/?$/, "/").length) : undefined;
  return {
    header,
    info: {
      name,
      kind,
      // The doc comment's links stay absolute: the KG rewrites signature links
      // only, and the renderer resolves a relative one against the node file.
      ...(docHtml ? { doc: rootRelative(docHtml, pageUrl, undefined) } : {}),
      ...(pagePath ? { docLink: `./${pagePath.replace(/#.*$/, "")}#${name}` } : {}),
      ...(sourceLink ? { sourceLink } : {}),
      ...(line ? { line } : {}),
    },
  };
}

/** The module a declaration-data.bmp `docLink` names (`./Mathlib/A/B.html#x` → `Mathlib.A.B`). */
export function moduleOfLink(docLink: string): string | undefined {
  return moduleOfDocPath(docLink.replace(/^\.\//, ""))?.module;
}

async function fetchText(url: string): Promise<string | undefined> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.text();
      if (r.status === 404) return undefined;
    } catch {
      // retried below
    }
    await new Promise((s) => setTimeout(s, 1000 * (attempt + 1)));
  }
  return undefined;
}

export async function main(argv: string[]): Promise<number> {
  const at = (k: string) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const root = at("--content-root");
  const pkg = at("--package");
  const out = at("--out");
  if (!root || !pkg || !out) {
    console.error("usage: lean-kg-external.ts --content-root <dir> --package <pkg> --out <doc-data dir> [--docs <doc-gen4 site>]");
    return 2;
  }
  const docs = (at("--docs") ?? DEFAULT_EXTERNAL_BASE).replace(/\/+$/, "");
  const wanted = citedDeclarations(resolve(root), pkg);
  console.log(`lean-kg-external: ${wanted.length} ${pkg} declaration(s) cited under ${root}`);
  if (wanted.length === 0) return 0;
  const indexText = await fetchText(`${docs}/declarations/declaration-data.bmp`);
  if (!indexText) {
    console.error(`? could not read ${docs}/declarations/declaration-data.bmp`);
    return 1;
  }
  const index = JSON.parse(indexText) as { declarations?: Record<string, { docLink?: string }> };
  const byModule = new Map<string, string[]>();
  const missing: string[] = [];
  for (const name of wanted) {
    const m = index.declarations?.[name]?.docLink ? moduleOfLink(index.declarations[name]!.docLink!) : undefined;
    if (!m) {
      missing.push(name);
      continue;
    }
    byModule.set(m, [...(byModule.get(m) ?? []), name]);
  }
  const dir = resolve(out);
  mkdirSync(dir, { recursive: true });
  const queue = [...byModule.entries()];
  let found = 0;
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [mod, names] = job;
      const url = `${docs}/${mod.split(".").join("/")}.html`;
      const html = await fetchText(url);
      const decls: DocGenDecl[] = [];
      for (const n of names) {
        const d = html ? extractDecl(html, n, url, docs) : undefined;
        if (d) decls.push(d);
        else missing.push(n);
      }
      if (!decls.length) continue;
      found += decls.length;
      const m: DocGenModule = { name: mod, imports: [], declarations: decls, instances: [] };
      writeFileSync(join(dir, `declaration-data-${mod}.bmp`), JSON.stringify(m));
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  const style = await fetchText(`${docs}/style.css`);
  if (style) {
    const docDir = join(dirname(dir), "doc");
    if (!existsSync(docDir)) mkdirSync(docDir, { recursive: true });
    writeFileSync(join(docDir, "style.css"), style);
  }
  console.log(`  ${found} rendered from ${byModule.size} module page(s) of ${docs}`);
  if (missing.length) console.log(`  not on the site (renamed upstream, or a namespace rather than a declaration): ${missing.sort().join(", ")}`);
  return found > 0 ? 0 : 1;
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
