Ask the agent to push its branch and open a Pull Request (or click **Create PR**
in Claude Web). Your instructor, classmate, or co-author can now review the
rendered draft, narrative proof block, and Lean 4 proof right on GitHub.

Suppose a reviewer leaves a comment on your Pull Request:

> **Reviewer comment on PR #1:** *"Nice proof! Could you add a quick corollary
> showing that for every integer $n \in \mathbb{Z}$, $n + n$ is even?"*

You do **not** need to hand-edit chapter manifests or Lean files. Just relay
the reviewer's request — together with a one-sentence **proof sketch** — to
Claude Web or Google Antigravity in plain English:

> **You:** A reviewer on PR #1 asked for a quick corollary showing that $n + n$
> is even for every integer $n \in \mathbb{Z}$. Please add it using this
> **proof sketch**: rewrite $n + n = 2n$ in $\mathbb{Z}$ and supply $k = n$
> directly as the witness. Formalize it in Lean with zero sorries, re-run all
> checks, and push the update to PR #1.

**What you check:** review the agent's summary and the updated PR diff (or
branch preview URL) to verify the corollary, its proof, and green CI checks.

<details markdown="1"><summary><strong>Do it yourself — add the lemma and re-validate manually</strong></summary>

The agent adds the schema-compliant `corollary` + `proof` block pair, appends
`"double-sum-even"` and `"double-sum-even-proof"` to `section.blocks[]` in
`parity.ts`, and adds `EvenIntegers.self_add_even` to `Parity.lean`:

```ts
// folio/even-integers/parity/double-sum-even.ts
import { corollary } from "../../schema/builders.ts";

export default corollary({
  label: "cor:double-sum-even",
  title: "Self-sum of any integer is even",
  uses: ["def:even-integer"],
  proofs: ["prf:double-sum-even"],
  lean: {
    ref: "even-integers:EvenIntegers.self_add_even",
    sorryFree: true,
    validation: "leanok",
  },
});
```

```markdown
<!-- folio/even-integers/parity/double-sum-even.md -->
For every integer $n \in \mathbb{Z}$, the sum $n + n$ is an even integer
([Definition 1](#def:even-integer)).
```

```ts
// folio/even-integers/parity/double-sum-even-proof.ts
import { proof } from "../../schema/builders.ts";

export default proof({
  label: "prf:double-sum-even",
  of: "cor:double-sum-even",
  title: "Proof of Corollary 1",
  uses: ["cor:double-sum-even", "def:even-integer"],
  lean: {
    ref: "even-integers:EvenIntegers.self_add_even",
    sorryFree: true,
    validation: "leanok",
  },
});
```

```markdown
<!-- folio/even-integers/parity/double-sum-even-proof.md -->
Let $n \in \mathbb{Z}$. Since $n + n = 2n$ in $\mathbb{Z}$, choosing $k = n$ in
[Definition 1](#def:even-integer) witnesses directly that $n + n$ is even.
```

```lean
-- appended inside namespace EvenIntegers in folio/even-integers/lean/EvenIntegers/Parity.lean
/-- For every integer `n`, `n + n` is even. -/
theorem self_add_even (n : Int) : IsEven (n + n) :=
  ⟨n, by omega⟩
```

It re-runs `lean` (`0 sorry`, axioms `[propext, Quot.sound]`), regenerates the
`.jsonld` knowledge-graph nodes, re-validates all 7 blocks in `parity.ts`, and
pushes the commit to your PR branch. If your PR carries the `preview` label (or
the agent runs `stage-local.ts` on the branch), GitHub Pages also publishes an
isolated branch preview at:

```text
https://<your-github-username>.github.io/even-integers-note/branches/<branch-name>/
```

(for example, `https://example-math-student.github.io/even-integers-note/branches/add-double-sum-corollary/`) without touching `main` until you approve and merge!

</details>
