import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { citedDeclarations, divEnd, extractDecl, moduleOfLink, rootRelative } from "./lean-kg-external.ts";

const DOCS = "https://docs.example/mathlib4_docs";
const PAGE = `${DOCS}/Mathlib/Analysis/Calculus/FDeriv/Basic.html`;

// The shape doc-gen4's docInfoToHtml writes (DocGen4/Output/Module.lean).
const HTML = `<html><body><main>
<div class="mod_doc"><p>The Fréchet derivative.</p></div>
<div class="decl" id="fderiv"><div class="def">
<div class="gh_link"><a href="https://github.com/leanprover-community/mathlib4/blob/abc/Mathlib/Analysis/Calculus/FDeriv/Defs.lean#L210-L215">source</a></div>
<div class="attributes">@[irreducible]</div>
<div class="decl_header"><span class="decl_kind">def</span> <span class="decl_name"><a href="../../../../Mathlib/Analysis/Calculus/FDeriv/Basic.html#fderiv">fderiv</a></span> <span class="impl_arg">{<span class="fn">𝕜</span> : <a href="../../../../Mathlib/Order/Basic.html#X">X</a>}</span><span class="decl_args"> :</span><div class="decl_type"><span class="fn">E</span> → <span class="fn">F</span></div></div>
<p>If <code>f</code> has a derivative, then <a href="../../../../Mathlib/A.html#y">y</a>.</p>
<ul><li>a list in the doc</li></ul>
<details><summary>Equations</summary><ul class="equations"><li>x</li></ul></details>
</div></div>
<div class="decl" id="other"><div class="theorem"><div class="decl_header">o</div></div></div>
</main></body></html>`;

describe("lean-kg-external", () => {
  test("citedDeclarationsReadsBothManifestStyles", () => {
    const root = mkdtempSync(join(tmpdir(), "lkx-"));
    mkdirSync(join(root, "v"), { recursive: true });
    writeFileSync(join(root, "v", "a.ts"), `definition({ "label": "def:f", "lean": { "ref": "mathlib:fderiv", "validation": "external" } })`);
    writeFileSync(join(root, "v", "b.ts"), `theorem({ label: "thm:g", lean: { ref: "mathlib:Complex.I_sq" } })`);
    writeFileSync(join(root, "v", "c.ts"), `theorem({ label: "thm:h", lean: { ref: "qou:QOU.X" } })`);
    expect(citedDeclarations(root, "mathlib")).toEqual(["Complex.I_sq", "fderiv"]);
  });

  test("divEndCountsNestedDivs", () => {
    const s = `<div a><div b></div><div c><div d></div></div></div>tail`;
    expect(s.slice(0, divEnd(s, 0))).toBe(`<div a><div b></div><div c><div d></div></div></div>`);
  });

  test("rootRelativeRewritesDocsLinksAndAbsolutisesOthers", () => {
    expect(rootRelative(`<a href="../../X/Y.html#z">`, `${DOCS}/A/B/C.html`, DOCS)).toBe(`<a href="./X/Y.html#z">`);
    expect(rootRelative(`<a href="https://github.com/o/r">`, PAGE, DOCS)).toBe(`<a href="https://github.com/o/r">`);
  });

  test("extractDeclGivesHeaderDocKindAndSource", () => {
    const d = extractDecl(HTML, "fderiv", PAGE, DOCS)!;
    expect(d.info.kind).toBe("def");
    expect(d.info.line).toBe(210);
    expect(d.info.sourceLink).toContain("FDeriv/Defs.lean#L210");
    expect(d.info.docLink).toBe("./Mathlib/Analysis/Calculus/FDeriv/Basic.html#fderiv");
    expect(d.header.startsWith('<div class="decl_header">')).toBe(true);
    expect(d.header).toContain('href="./Mathlib/Order/Basic.html#X"');
    expect(d.header.endsWith("</div></div>")).toBe(true);
    expect(d.info.doc).toContain(`<a href="${DOCS}/Mathlib/A.html#y">`);
    expect(d.info.doc).toContain("a list in the doc");
    expect(d.info.doc).not.toContain("Equations");
    expect(extractDecl(HTML, "other", PAGE, DOCS)!.info.kind).toBe("theorem");
    expect(extractDecl(HTML, "absent", PAGE, DOCS)).toBeUndefined();
  });

  test("moduleOfLinkReadsTheIndexDocLink", () => {
    expect(moduleOfLink("./Mathlib/Analysis/Calculus/FDeriv/Basic.html#fderiv")).toBe("Mathlib.Analysis.Calculus.FDeriv.Basic");
  });
});
