import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { bareCitations, hasProvenance, judgeVolume, unlinkedTerms, unlinkedVolumeMentions } from "./lean-volume-qa.ts";

const LONG = "This paragraph explains the subject at length, saying why the reader needs the next statement and how the threads of the chapter meet here before the formal block arrives in turn";

describe("lean-volume-qa", () => {
  test("namedSourcesNeedACite", () => {
    expect(bareCitations("Its order follows Bourbaki, *Algèbre*, chap. I.")).toHaveLength(1);
    expect(bareCitations("Its order follows *Algèbre* \\cite[chap. I]{bourbaki-alg}.")).toEqual([]);
    expect(bareCitations("Its order follows *Some Book*, chap. 2.")).toHaveLength(1);
  });

  test("provenanceIsALinkACiteOrAGlossaryTerm", () => {
    expect(hasProvenance("see [the theorem](#thm:x)")).toBe(true);
    expect(hasProvenance("as in \\cite{k}")).toBe(true);
    expect(hasProvenance("a :refterm[monoid]{#monoid}")).toBe(true);
    expect(hasProvenance("plain words")).toBe(false);
  });

  test("aStubChapterFailsEveryClass", () => {
    const repo = mkdtempSync(join(tmpdir(), "lvq-"));
    const ch = join(repo, "folio", "v", "01-c");
    mkdirSync(ch, { recursive: true });
    writeFileSync(join(repo, "folio", "v", "v.ts"), "export default paper({})");
    writeFileSync(join(ch, "01-c.ts"), `export default chapter({ title: "C", sections: [section({"title":"C","label":"sec:o","blocks":["01-c-overview","nar-a"]}), section({"title":"Modules","label":"sec:01-c-modules","blocks":["01-c-modules"]})] })`);
    for (const b of ["01-c-overview", "nar-a", "01-c-modules"]) writeFileSync(join(ch, `${b}.ts`), "export default prose({})");
    writeFileSync(join(ch, "01-c-overview.md"), "Its principal modules describe themselves as follows. It follows best practice.");
    writeFileSync(join(ch, "nar-a.md"), `${LONG}, as in [X](https://leanprover-community.github.io/mathlib4_docs/X.html) and [Y](../w/index.html#chap:front-matter).`);
    writeFileSync(join(ch, "01-c-modules.md"), "| Module | Subject | Lean |\n|---|---|---|\n| `Mathlib.X` |  | [docs](u) |\n");
    const checks = new Set(judgeVolume(repo, "folio/v").map((f) => f.check));
    for (const c of ["stub-chapter", "no-source", "blank-subject", "lean-only-link", "cross-volume-link", "duplicate-heading"]) expect(checks.has(c)).toBe(true);
  });

  test("volumeMentionsLinkTheVolume", () => {
    const vols = new Map([["mathlib-analysis", "analysis"]]);
    expect(unlinkedVolumeMentions("The norm is in the analysis volume.", vols, "mathlib-data")).toHaveLength(1);
    expect(unlinkedVolumeMentions("The norm is in the [analysis volume](../mathlib-analysis/index.html#chap:x).", vols, "mathlib-data")).toEqual([]);
    const two = new Map([["mathlib-algebra", "algebra"], ["mathlib-linear-algebra", "linear algebra"]]);
    expect(unlinkedVolumeMentions("See the [linear algebra volume](../mathlib-linear-algebra/index.html).", two, "mathlib-data")).toEqual([]);
  });

  test("definedTermsLinkTheGlossary", () => {
    expect(unlinkedTerms("Every monoid has a unit.", ["monoid"], new Set())).toEqual(["monoid"]);
    expect(unlinkedTerms("Every :refterm[monoid]{#monoid} has a unit.", ["monoid"], new Set())).toEqual([]);
    expect(unlinkedTerms("Every monoid has a unit.", ["monoid"], new Set(["monoid"]))).toEqual([]);
    expect(unlinkedTerms("This module proves it in group theory over finite-dimensional spaces; a Lean structure `X` carries it.", ["module", "group", "finite", "structure"], new Set())).toEqual([]);
    expect(unlinkedTerms("A [field](../mathlib-algebra/index.html#term-field) is a ring; every field has two elements.", ["field"], new Set())).toEqual([]);
    expect(unlinkedTerms("A finite group acts on a module.", ["module", "group", "finite"], new Set())).toEqual(["module", "group", "finite"]);
  });
});
