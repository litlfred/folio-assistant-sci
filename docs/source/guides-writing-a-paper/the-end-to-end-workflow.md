Every step in the BPMN diagram above is executed *with you in the loop* by an AI
coding agent following `folio-assistant-sci` skills:

1. **You** steer the mathematical ideas, definitions, and proof strategy in
   natural language.
2. **The authoring agent** (in Claude Web or Google Antigravity) writes typed
   block triples (`.ts` manifest + `.md` prose + `.lean` formalization).
3. **The Lean 4 kernel & mechanical build pipeline** verify that every `.lean`
   file compiles with `0 sorry`, a clean `#print axioms` footprint, valid
   `uses[]` links, non-vacuous hypotheses, and clean KaTeX/LaTeX math.
4. **Independent blind-translation reviewers** translate Lean → prose and
   prose → formal specification without seeing the other half, verifying that
   your English theorem and your Lean theorem prove the **exact same claim**.

Every change lands on a **GitHub Pull Request** so you (and your instructor,
classmates, or co-authors) can inspect the diff, check CI, and merge to publish.
See the [publication workflow](https://litlfred.github.io/folio-assistant/folio-assistant-core/process/publication-workflow.html)
for how the review and release gates fit together.
