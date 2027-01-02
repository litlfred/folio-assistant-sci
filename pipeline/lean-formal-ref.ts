/**
 * The Lean formalism layer's implementation of core's formal-reference
 * injection point.
 *
 * ## Why this module exists
 *
 * 🟧 **Owner ruling, 2026-09-27**, verbatim across two messages:
 *
 * > *"f-a-sci __should__ have scehams for math/science papers."*
 * > *"field sits on shared kinds (remark, example, algorithm, simulator), so
 * > the grammar genuinely is  vocabulary that goes tp f-a-sci"*
 *
 * `schemas/lean-packages.ts` and `pipeline/lean-signature.ts` are the
 * science layer's, and core may not import them. Five core modules did:
 *
 * ```
 * schemas/constraints.ts        -> lean-packages      (grammar + package lookup)
 * adapters/document/resolver.ts -> lean-packages      (source resolution)
 * adapters/mcp-server/server.ts -> lean-packages      (source resolution)
 * adapters/manifest-entries.ts  -> lean-packages      (a parse helper)
 * pipeline/qa-utils.ts  -> lean-packages      (canonical resolution)
 * pipeline/qa-utils.ts  -> lean-signature     (statement hashing)
 * ```
 *
 * Six wrong-direction edges, measured twice — at `.folio-assistant-pin` and on
 * current `main` — so the figure is not a pin artifact. This module is the
 * other half of removing them: `schemas/formal-ref.ts` is the socket, and this
 * is the plug.
 *
 * **Nine core modules import `lean-packages`, not six, and the other three are
 * exempt BY DESIGN.** `pipeline/export-json.ts`,
 * `conjectural-propagation-audit.ts` and `conditional-class-banner-audit.ts`
 * are composition roots (`import.meta.main`), and `partition/engine.ts` exempts
 * a composition root from the direction rule because assembling layers is what
 * one is for — while still counting the edge in `totalEdges`, so it stays
 * visible. A reader who greps importers finds nine and must not read six as an
 * undercount; re-measure with `repo-partition.ts --edges` rather than by grep.
 *
 * ## What moved, and what stayed
 *
 * The canonical-resolution machinery below was `qa-utils.ts` lines 409-735 and
 * moved **verbatim**, comments and measured counts included. That is
 * deliberate: it is the single source of truth for `lean.ref` -> on-disk file,
 * three qou scripts hold a cache for it, and a rewrite during a move would
 * make a behaviour change indistinguishable from the move. Core keeps
 * `resolveCanonicalLean` and `listPackageLeanFiles` as one-line delegations at
 * their old names and arities, so no caller changes.
 *
 * ## Installation
 *
 * Importing this module installs the resolver, and {@link installLeanFormalRefResolver}
 * is exported for a caller that wants the act to be visible rather than a side
 * effect of an import. Both are needed: a bare `import` is what a composition
 * root can add in one line, and the named call is what a test can assert.
 *
 * **`configureLeanPackages` is re-exported from here, and that is the entry
 * point callers should use.** Installing the resolver and declaring the package
 * list are two halves of installing the same layer, and a caller that does one
 * without the other gets an unconfigured resolver that answers `undefined` to
 * everything — silently, which is the whole failure mode this module exists
 * downstream of. Re-exporting means one import does both: the install happens as
 * this module evaluates, and the list is declared by the function the caller
 * came for. `schemas/lean-packages.ts` stays the low-level module and its direct
 * importers (all science-layer or tests) are unaffected.
 *
 * Measured, when the re-export was not there: the four Lean-related platform
 * test files went **9 red**, every one of them a test that called
 * `configureLeanPackages` and never installed the resolver. That is not a test
 * defect, it is the footgun arriving on the first four consumers to try it.
 *
 * Unconfigured is not empty either way: core's getters return `undefined` / `[]`,
 * and a consumer that can proceed without resolution must ask
 * `formalRefResolverConfigured()` rather than read the empty answer as a clean
 * one. That conflation is qou bean `qou-i2ed`, whose whole content is a
 * predicate with zero callers.
 *
 * @module pipeline/lean-formal-ref
 * @graphNode pipeline
 */

import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, relative, resolve } from "path";

import {
  configureFormalRefResolver,
  type FormalRefResolution,
  type FormalRefResolverAPI,
  type FormalTreeCache,
} from "@litlfred/cat-harness-tools/schemas/formal-ref.js";
import {
  LEAN_PACKAGES,
  LEAN_REF_PATTERN,
  configureLeanPackages,
  leanPackageByName,
  leanPackagesConfigured,
  parseLeanRef,
  type LeanPackage,
} from "../schemas/lean-packages.ts";

// One import installs the layer. See the module docstring: declaring the
// package list and installing the resolver are two halves of one act, and a
// caller doing only the first gets `undefined` from every resolution with no
// diagnostic.
export { configureLeanPackages, leanPackagesConfigured } from "../schemas/lean-packages.ts";
export type { LeanPackage } from "../schemas/lean-packages.ts";
import { leanStatementHash } from "./lean-signature.js";

// ── Canonical lean.ref resolution (single source of truth) ──────
//
// This is THE resolver for `lean.ref` → on-disk Lean file. Every QA
// consumer — `walkBlocks` (used by qa-sweep), `q-usage-audit`,
// `qa-agent-write`, and orphan-coverage scans — routes through
// `resolveCanonicalLean` so the candidate-1 (sibling) → candidate-2
// (Lake/library tree) resolution can never drift between tools. Do not
// reimplement this walk anywhere else; pass a `LakeTreeCache` for bulk
// callers and reuse the same function.

/**
 * Per-package basename → first-path index for one Lake root, keyed by
 * the absolute Lake-root path. Bulk callers (walking many blocks) build
 * this once and reuse it so the library tree is scanned a single time
 * rather than once per ref.
 */
/** @deprecated Use {@link FormalTreeCache}; kept so the moved bodies below read unchanged. */
type LakeTreeCache = FormalTreeCache;

/** Walk one Lake root once, indexing `*.lean` basename → `\0`-delimited paths (excluding `.lake`). */
function buildLakeBasenameMap(absRoot: string): Map<string, string> {
  const map = new Map<string, string>();
  try {
    const stack: string[] = [absRoot];
    while (stack.length) {
      const dir = stack.pop()!;
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory() && e.name === ".lake") continue;
        const full = join(dir, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (e.isFile() && e.name.endsWith(".lean")) {
          const prev = map.get(e.name);
          map.set(e.name, prev ? `${prev}\0${full}` : full);
        }
      }
    }
  } catch {
    /* Lake root missing — empty map */
  }
  return map;
}

/** Fetch (or lazily build + cache) the basename index for a Lake root. */
function lakeBasenameMap(
  absRoot: string,
  cache?: LakeTreeCache,
): Map<string, string> {
  if (!cache) return buildLakeBasenameMap(absRoot);
  let m = cache.get(absRoot);
  if (!m) {
    m = buildLakeBasenameMap(absRoot);
    cache.set(absRoot, m);
  }
  return m;
}

/**
 * Locate an on-disk `MathlibContrib` source tree, if checked out.
 *
 * Mirrors `scripts/lib/mathlib_contrib_src.py` without spawning network/git
 * processes: checks `$MATHLIB_CONTRIB_SRC` and the standard `.lake/packages/`
 * checkout paths under both `repoRoot` and `absRoot`.
 */
function findMathlibContribDir(absRoot: string, repoRoot: string): string | undefined {
  const candidates: string[] = [];
  const envDir = process.env.MATHLIB_CONTRIB_SRC;
  if (envDir) candidates.push(resolve(envDir));
  const roots = [resolve(repoRoot), resolve(absRoot)];
  for (const r of roots) {
    candidates.push(
      join(r, ".lake", "packages", "mathlibContrib", "MathlibContrib"),
      join(r, ".lake", "packages", "mathlib-contrib-direct", "src", "MathlibContrib"),
      join(r, ".lake", "packages", "mathlib-contrib-src", "MathlibContrib"),
    );
  }
  for (const dir of candidates) {
    try {
      if (existsSync(dir) && statSync(dir).isDirectory()) return dir;
    } catch {
      /* ignore inaccessible path */
    }
  }
  return undefined;
}

/**
 * Resolve a content block's package-qualified `lean.ref` URI (e.g.
 * `qou:QOU.FluidDynamics.q_bkm_criterion`) to the **canonical compiled
 * declaration file** under the package's Lake tree, e.g.
 * `<repo>/content/quantum-observable-universe/lean/QOU/FluidDynamics/q_bkm_criterion.lean`.
 *
 * Tries, in strict priority order:
 *   (a1) direct module-path file declaring `parsed.name`;
 *   (a2) exact whole-module path file declaring at least one declaration (local or `MathlibContrib`);
 *   (c1) exact fully-qualified declaration lookup across the Lake tree (excluding `.lake`) plus `MathlibContrib`;
 *   (b)  basename fallback gated on `fileDeclaresAnything` AND namespace/module compatibility.
 *
 * Returns `undefined` if the ref is absent, malformed, the package is unknown,
 * or no namespace-compatible declaring file is found. Never falls back to an
 * unqualified cross-namespace bare name or a non-declaring import shim.
 */
/** Regex fragment listing every Lean top-level declaration keyword. */
const _DECL_KW =
  "theorem|lemma|def|abbrev|instance|structure|class|inductive|opaque|axiom|alias";

/**
 * Does `file` declare **anything at all**, or is it an import-only aggregator / shim?
 *
 * Used to keep whole-module and basename resolution from handing back a file
 * that declares nothing (such as `QOU.lean` or a 1-line `import MathlibContrib`
 * shim, beans `qou-cu0a` and `qou-f4ej`).
 */
function fileDeclaresAnything(file: string): boolean {
  let body: string;
  try {
    body = readFileSync(file, "utf-8");
  } catch {
    return false;
  }
  return new RegExp(
    `^\\s*(?:@\\[[^\\]]*\\]\\s*)*(?:(?:noncomputable|private|protected|scoped|local|partial|unsafe|nonrec)\\s+)*(?:${_DECL_KW})\\s`,
    "mu",
  ).test(body);
}

/**
 * Does `file` textually declare a top-level `name`? Exported for
 * `scripts/check-lake-targets.ts`, which carried a copy of this function, and
 * with it a sixth declaration pattern (`lean-decl-starts-are-shared.test.ts`).
 */
export function fileDeclaresName(file: string, name: string): boolean {
  let body: string;
  try {
    body = readFileSync(file, "utf-8");
  } catch {
    return false;
  }
  const short = name.includes(".") ? name.split(".").pop()! : name;
  const esc = short.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `\\b(?:${_DECL_KW})\\s+(?:[\\w'.\\u00C0-\\uFFFF]*\\.)?${esc}(?:\\.\\{[^}]*\\})?(?=[\\s:({\\[⦃⟨]|$)`,
    "u",
  ).test(body);
}

const _DECL_RE =
  /^(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|scoped|local|noncomputable|partial|unsafe|nonrec)\s+)*(?:theorem|lemma|def|abbrev|instance|structure|class|inductive|opaque|axiom|alias)\s+([A-Za-z_\u00C0-\uFFFF][^\s:({\[⦃⟨]*)/u;
const _NS_RE = /^namespace\s+([A-Za-z_\u00C0-\uFFFF][\w'.\u00C0-\uFFFF]*)/u;
const _END_RE = /^end\b/;
const _SEC_RE = /^section\b/;

/** Walk `rootDir` collecting all `*.lean` files while excluding any `.lake` directory. */
function collectLeanFiles(rootDir: string, out: string[]): void {
  try {
    const stack: string[] = [rootDir];
    while (stack.length) {
      const dir = stack.pop()!;
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory() && e.name === ".lake") continue;
        const full = join(dir, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (e.isFile() && e.name.endsWith(".lean")) out.push(full);
      }
    }
  } catch {
    /* directory missing */
  }
}

/** Collect all namespaces opened inside a Lean file (comment-stripped). */
function fileNamespaces(file: string): Set<string> {
  const out = new Set<string>();
  let body: string;
  try {
    body = readFileSync(file, "utf-8");
  } catch {
    return out;
  }
  const nsStack: string[] = [];
  const openKind: ("ns" | "sec")[] = [];
  let blockDepth = 0;
  for (const rawLine of body.split("\n")) {
    let line = "";
    let i = 0;
    while (i < rawLine.length) {
      if (blockDepth > 0) {
        if (rawLine.startsWith("-/", i)) {
          blockDepth--;
          i += 2;
        } else if (rawLine.startsWith("/-", i)) {
          blockDepth++;
          i += 2;
        } else i++;
      } else if (rawLine.startsWith("/-", i)) {
        blockDepth++;
        i += 2;
      } else if (rawLine.startsWith("--", i)) {
        break;
      } else {
        line += rawLine[i];
        i++;
      }
    }
    const t = line.trim();
    if (!t) continue;
    let m: RegExpMatchArray | null;
    if ((m = t.match(_NS_RE))) {
      nsStack.push(m[1]);
      openKind.push("ns");
      out.add(nsStack.join("."));
      continue;
    }
    if (_SEC_RE.test(t)) {
      openKind.push("sec");
      continue;
    }
    if (_END_RE.test(t)) {
      if (openKind.pop() === "ns") nsStack.pop();
    }
  }
  return out;
}

/**
 * Is a basename-matched file namespace/module-compatible with `parsed`?
 *
 * Rejects cross-library collisions (e.g. `MathlibExt/...` for `QOU.*`) and
 * unrelated sibling modules sharing only a leaf filename (e.g.
 * `QOU/InformationTheory/QBirchSwinnertonDyer.lean` for
 * `QOU.Observations.QBirchSwinnertonDyer`, or `MathlibExt/BostConnes/Elementary.lean`
 * for `MathlibExt.StrandsSplit.Elementary`).
 */
function isBasenameModuleCompatible(
  absRoot: string,
  candidateFile: string,
  parsed: ReturnType<typeof parseLeanRef>,
): boolean {
  const rel = relative(absRoot, candidateFile)
    .replace(/\\/g, "/")
    .replace(/\.lean$/, "");
  const fileSegs = rel.split("/").filter(Boolean);
  const dirSegs = new Set(fileSegs.slice(0, -1));
  const modSegs = parsed.module.split(".").filter(Boolean);
  if (modSegs.length === 0 || fileSegs.length === 0) return false;
  // Never cross top-level library roots (e.g. QOU vs MathlibExt).
  if (modSegs[0] !== fileSegs[0]) return false;
  // Every module segment present in the candidate's directory path (exact or moved subdir).
  if (modSegs.every((seg) => dirSegs.has(seg))) return true;
  // Or the file explicitly opens the requested module namespace.
  const namespaces = fileNamespaces(candidateFile);
  if (namespaces.has(parsed.module)) return true;
  return false;
}

/**
 * Walk one Lake root once (excluding `.lake`), plus any checked-out
 * `MathlibContrib` source tree, indexing **fully-qualified declaration name →
 * file** (namespace-aware). This is candidate (c1): it resolves a `lean.ref`
 * whose last segment is a declaration name living in a file whose basename
 * differs (or that moved to `MathlibContrib`). Unqualified cross-namespace
 * bare-name fallback is intentionally absent (bean `qou-f4ej`).
 */
function buildLakeDeclMap(absRoot: string, repoRoot: string): Map<string, string> {
  const map = new Map<string, string>();
  const files: string[] = [];
  collectLeanFiles(absRoot, files);
  const contribDir = findMathlibContribDir(absRoot, repoRoot);
  if (contribDir && resolve(contribDir) !== resolve(absRoot)) {
    collectLeanFiles(contribDir, files);
  }
  for (const file of files) {
    let body: string;
    try {
      body = readFileSync(file, "utf-8");
    } catch {
      continue;
    }
    const nsStack: string[] = [];
    const openKind: ("ns" | "sec")[] = [];
    let blockDepth = 0;
    for (const rawLine of body.split("\n")) {
      // Strip block comments (`/- … -/`, nesting) and `--` line comments.
      let line = "";
      let i = 0;
      while (i < rawLine.length) {
        if (blockDepth > 0) {
          if (rawLine.startsWith("-/", i)) {
            blockDepth--;
            i += 2;
          } else if (rawLine.startsWith("/-", i)) {
            blockDepth++;
            i += 2;
          } else i++;
        } else if (rawLine.startsWith("/-", i)) {
          blockDepth++;
          i += 2;
        } else if (rawLine.startsWith("--", i)) {
          break;
        } else {
          line += rawLine[i];
          i++;
        }
      }
      const t = line.trim();
      if (!t) continue;
      let m: RegExpMatchArray | null;
      if ((m = t.match(_NS_RE))) {
        nsStack.push(m[1]);
        openKind.push("ns");
        continue;
      }
      if (_SEC_RE.test(t)) {
        openKind.push("sec");
        continue;
      }
      if (_END_RE.test(t)) {
        if (openKind.pop() === "ns") nsStack.pop();
        continue;
      }
      if ((m = t.match(_DECL_RE))) {
        // Strip trailing `.` left when `theorem foo.{u}` stops before `{`.
        const declName = m[1].replace(/\.+$/, "");
        if (!declName) continue;
        const full = [nsStack.join("."), declName].filter(Boolean).join(".");
        if (!map.has(full)) map.set(full, file);
      }
    }
  }
  return map;
}

/** Fetch (or lazily build + cache) the decl-name index for a Lake root. */
function lakeDeclMap(
  absRoot: string,
  repoRoot: string,
  cache?: LakeTreeCache,
): Map<string, string> {
  const key = `${absRoot}|${resolve(repoRoot)}|decls`;
  if (!cache) return buildLakeDeclMap(absRoot, repoRoot);
  let m = cache.get(key);
  if (!m) {
    m = buildLakeDeclMap(absRoot, repoRoot);
    cache.set(key, m);
  }
  return m;
}

function resolveCanonicalLean(
  ref: string | undefined,
  repoRoot: string,
  cache?: LakeTreeCache,
): string | undefined {
  if (!ref) return undefined;
  let parsed: ReturnType<typeof parseLeanRef>;
  try {
    parsed = parseLeanRef(ref);
  } catch {
    return undefined;
  }
  const pkg = leanPackageByName(parsed.package);
  if (!pkg) return undefined;
  const lakeRootAbs = resolve(repoRoot, pkg.lakeRoot);
  // (a1) Direct module-path — trust ONLY if the file actually declares the
  //      decl. Rejects import-only aggregators (`QOU/BraidKnot.lean`) and
  //      files that do not declare `parsed.name`.
  const direct = resolve(
    lakeRootAbs,
    `${parsed.module.replace(/\./g, "/")}.lean`,
  );
  if (existsSync(direct) && fileDeclaresName(direct, parsed.name)) return direct;
  // (a2) Exact whole-module path (e.g. `qou:QOU.FluidDynamics.qBkm` ->
  //      `QOU/FluidDynamics/qBkm.lean`) — gated on `fileDeclaresAnything` so
  //      1-line `import MathlibContrib` shims never match here.
  const exactMod = resolve(
    lakeRootAbs,
    `${parsed.decl.replace(/\./g, "/")}.lean`,
  );
  if (existsSync(exactMod) && fileDeclaresAnything(exactMod)) return exactMod;
  const contribDir = findMathlibContribDir(lakeRootAbs, repoRoot);
  if (contribDir) {
    const contribDirect = resolve(
      contribDir,
      `${parsed.module.replace(/\./g, "/")}.lean`,
    );
    if (existsSync(contribDirect) && fileDeclaresName(contribDirect, parsed.name)) {
      return contribDirect;
    }
    const contribExactMod = resolve(
      contribDir,
      `${parsed.decl.replace(/\./g, "/")}.lean`,
    );
    if (existsSync(contribExactMod) && fileDeclaresAnything(contribExactMod)) {
      return contribExactMod;
    }
  }
  // (c1) Exact fully-qualified decl → file scan across the Lake tree
  //      (excluding `.lake`) plus `MathlibContrib`. Prioritized AHEAD of
  //      basename fallback so a local/MathlibContrib exact FQN beats any
  //      coincidental basename match (bean `qou-f4ej`).
  const declMap = lakeDeclMap(lakeRootAbs, repoRoot, cache);
  const byDecl = declMap.get(parsed.decl);
  if (byDecl) return byDecl;
  // (b) Namespace/module-compatible basename fallback under the Lake tree
  //     (excluding `.lake`), gated on `fileDeclaresAnything` so 1-line import
  //     shims and wrong-namespace files are never returned.
  const rawBasenameHits = lakeBasenameMap(lakeRootAbs, cache).get(
    `${parsed.name}.lean`,
  );
  if (rawBasenameHits) {
    for (const candidate of rawBasenameHits.split("\0")) {
      if (
        fileDeclaresAnything(candidate) &&
        isBasenameModuleCompatible(lakeRootAbs, candidate, parsed)
      ) {
        return candidate;
      }
    }
  }
  return undefined;
}

/**
 * Enumerate every `*.lean` file under every configured package's Lake
 * tree (absolute paths). Single source for "what library-tree files
 * exist", consumed by orphan-coverage scans that audit Lean files
 * reachable by **no** block's `lean.ref`. Returns `[]` when no packages
 * are configured (e.g. the framework repo with no content injected).
 */
function listPackageLeanFiles(repoRoot: string): string[] {
  const out: string[] = [];
  for (const pkg of LEAN_PACKAGES) {
    const absRoot = resolve(repoRoot, pkg.lakeRoot);
    try {
      const stack: string[] = [absRoot];
      while (stack.length) {
        const dir = stack.pop()!;
        for (const e of readdirSync(dir, { withFileTypes: true })) {
          // `.lake/` is Lake's BUILD DIRECTORY: vendored third-party sources
          // (Mathlib, Batteries, …) plus build output. Measured on qou
          // 2026-08-30: 8,013 of the 10,412 `.lean` files under the Lake root
          // live there — 77 %. Walking them makes every consumer audit its own
          // dependencies: the q-usage audit reported `wall-base-ring-minimal`
          // findings against `.lake/packages/mathlib/Mathlib/Algebra/CharP/*`,
          // "…and 1474 more".
          //
          // This function's own contract is why the exclusion is correct and
          // not merely convenient: it feeds "orphan-coverage scans that audit
          // Lean files reachable by NO block's `lean.ref`". A Mathlib file is
          // not an orphan of this corpus — it is not ours to cover.
          if (e.isDirectory() && e.name === ".lake") continue;
          const full = join(dir, e.name);
          if (e.isDirectory()) stack.push(full);
          else if (e.isFile() && e.name.endsWith(".lean")) out.push(full);
        }
      }
    } catch {
      /* Lake root missing — skip this package */
    }
  }
  return out;
}

// ── The injection ───────────────────────────────────────────────

/**
 * Candidate source paths for a `lean.ref`, repo-root-relative.
 *
 * Reproduces the conventions core used to build inline. They are NOT
 * interchangeable, and the three call sites did not agree — which is why the
 * record carries **two** lists rather than one merged one:
 *
 *  - **The decl-prefix ladder**, longest first down to two segments, is
 *    `candidatePaths`. Both resolvers walked exactly this, because a ref's last
 *    segment may be a declaration name rather than a module, in which case the
 *    file is a *prefix* of the ref.
 *  - **The direct module path** — `<lakeRoot>/<module-as-path>.lean` — is
 *    `fallbackPaths` when the ladder does not already contain it. That happens
 *    precisely when the decl has one dot (`qou:QOU.Foo` → module `QOU`), and the
 *    path is then the **library root**: a list of `import` lines. That is the
 *    `qou-cu0a` aggregator trap — 65 of 1220 qou blocks resolved onto it, where
 *    every checker passed vacuously. `schemas/constraints.ts` accepted it and
 *    still does; neither source resolver did and neither now does.
 *  - **A basename scan** under the Lake root is `basename` + `treeRoot`, not
 *    performed here, because the validator does it through its own injected
 *    `lakeTreeContainsBasename`.
 *
 * Merging the two lists would have been the obvious move and is a behaviour
 * change in the worse direction: it would put the aggregator in front of the
 * decl-path file for the two resolvers, so the MCP server would start showing
 * an import list as a block's Lean source. Keeping them separate is what makes
 * this a move rather than a rewrite — each caller gets back exactly the set it
 * had.
 */
function leanResolve(ref: string): FormalRefResolution | undefined {
  let parsed: ReturnType<typeof parseLeanRef>;
  try {
    parsed = parseLeanRef(ref);
  } catch {
    // Malformed — distinct from "parsed but the package is undeclared", which
    // resolves to a record with no candidates. A caller writing a diagnostic
    // needs to name which of the two it hit.
    return undefined;
  }
  const pkg = leanPackageByName(parsed.package);
  const basename = `${parsed.name}.lean`;
  if (!pkg) {
    return { candidatePaths: [], declName: parsed.name, basename };
  }
  // The decl-prefix ladder, longest first down to two segments.
  const candidates: string[] = [];
  const parts = parsed.decl.split(".");
  for (let i = parts.length; i >= 2; i--) {
    candidates.push(`${pkg.lakeRoot}/${parts.slice(0, i).join("/")}.lean`);
  }
  const modulePath = `${pkg.lakeRoot}/${parsed.module.replace(/\./g, "/")}.lean`;
  // A dotless decl (`qou:Foo`) gives an empty ladder, and `parseLeanRef` sets
  // `module === decl` there, so the module path IS the only candidate and is not
  // an aggregator. Every other case already has it in the ladder or demotes it.
  if (candidates.length === 0) candidates.push(modulePath);
  const fallbackPaths = candidates.includes(modulePath) ? [] : [modulePath];
  return {
    candidatePaths: candidates,
    fallbackPaths,
    declName: parsed.name,
    // The library subtree a grep fallback should search. `lib` is the module
    // root, so this is narrower than `lakeRoot` and excludes Lake's `.lake/`
    // build directory without needing a rule about it.
    searchDir: `${pkg.lakeRoot}/${pkg.lib}`,
    basename,
    treeRoot: pkg.lakeRoot,
  };
}

/** This layer's contract implementation. */
export const LEAN_FORMAL_REF_RESOLVER: FormalRefResolverAPI = {
  resolve: leanResolve,
  statementHash: leanStatementHash,
  refPattern: LEAN_REF_PATTERN,
  refPatternMessage:
    'Lean ref must be "<package>:<Decl.Path>" (e.g. "qou:QOU.Foo"). ' +
    "The older { decl, file } shape is no longer read: write its `decl` after the package name.",
  resolveCanonical: (ref: string, repoRoot: string, cache?: FormalTreeCache) =>
    resolveCanonicalLean(ref, repoRoot, cache),
  listSourceFiles: (repoRoot: string) => listPackageLeanFiles(repoRoot),
  packages: {
    configure: (list: readonly unknown[]) => configureLeanPackages(list as readonly LeanPackage[]),
    configured: leanPackagesConfigured,
  },
};

/**
 * Install the Lean resolver into core's injection point.
 *
 * Idempotent, and called once at import. Exported so a composition root can
 * make the installation explicit and a test can install without relying on
 * module-evaluation order.
 */
export function installLeanFormalRefResolver(): void {
  configureFormalRefResolver(LEAN_FORMAL_REF_RESOLVER);
}

installLeanFormalRefResolver();
