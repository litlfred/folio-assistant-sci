A compiling `.lean` file alone only proves that *some* formal theorem holds —
it does not yet guarantee that the formal statement matches your English claim!
In `folio-assistant-sci`, validation runs **two complementary layers** on every
block triple (modeled in
[`formalized-publication-authoring.bpmn`](https://github.com/litlfred/folio-assistant-sci/blob/main/processes/content/formalized-publication-authoring.bpmn)):

1. **Mechanical checks (deterministic programs, run on every edit):**
   - **Manifest & reference integrity:** every `.ts` manifest passes Zod schema
     validation, every `uses[]` label resolves (`prop:sum-of-evens` declares
     `uses: ["def:even-integer"]`, matching `EvenIntegers.IsEven` in Lean), and
     every `lean.ref` resolves to an actual declaration.
   - **Zero `sorry` & clean `#print axioms` audit:** the Lean 4 kernel confirms
     `0 sorry` and prints the exact axiom footprint:
     ```text
     'EvenIntegers.sum_of_evens' depends on axioms: [propext, Quot.sound]
     ```
     (no `sorryAx` and no undeclared custom `axiom`).
   - **Lean vacuity guard:** [QA checkers]({{ '/en/cat-harness/qa-checkers/' | relative_url }})
     reject theorems that conclude `True`, assume their own conclusion, or carry
     contradictory hypotheses.
   - **Math rendering check:** KaTeX and LaTeX math envelopes parse cleanly with
     balanced delimiters.
2. **Blind two-way semantic equivalence (`RT1` / `RT2`):**
   - **Round-trip 1 (`Lean → Prose`):** an independent reviewer agent reads
     *only* `EvenIntegers.sum_of_evens` (never seeing `sum-of-evens.md`) and
     translates what it asserts into mathematical English.
   - **Round-trip 2 (`Prose → Formal spec`):** a second independent agent reads
     *only* `sum-of-evens.md` (never seeing `sum-of-evens.lean`) and writes down
     the formal hypotheses, quantifiers, and conclusion required.
   - **Equivalence judge:** a third agent compares both blind translations
     against the originals — checking quantifier order, types (ℤ vs
     ℕ), hypotheses, conclusion, and proof skeleton (`k + l` witness)
     — and records hash-pinned verdicts in `sum-of-evens.qa.json`.

![The .ts, .md, and .lean block triple for prop:sum-of-evens alongside folio-assistant-sci's green mechanical and blind narrative-Lean RT1/RT2 equivalence QA checklist]({{ '/folio-assistant-sci/assets/img/tutorial/04-block-triple-and-qa.png' | relative_url }})
*Figure 4 — The `.ts` + `.md` + `.lean` block triple for `prop:sum-of-evens` beside `folio-assistant-sci`'s green mechanical + blind narrative-↔-Lean (`RT1`/`RT2`) QA verdicts.*
