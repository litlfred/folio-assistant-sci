Click **Create PR** in Claude Web (or ask Antigravity to push the branch and
open a Pull Request with `gh pr create`). Your instructor, classmate, or
co-author can now review the prose and Lean proof right on GitHub.

Suppose a reviewer leaves a comment on your Pull Request:

> **Reviewer comment on PR #1:** *"Nice proof! Could you add a quick corollary
> showing that for every integer n ∈ ℤ, n + n is even?"*

You simply relay that request to Claude Web or Google Antigravity in the same
session:

> **You:** Address the PR comment: add a corollary `cor:double-sum-even` proving
> that for every integer *n* ∈ ℤ, *n* + *n* is even, verify `0 sorry`
> in Lean 4, and push to the PR.

The agent adds `double-sum-even.{ts,md,lean}` to `parity/`, registers it in
`parity.ts`, and proves the one-line Lean 4 theorem:

```lean
/-- For every integer `n`, `n + n` is even. -/
theorem self_add_even (n : Int) : IsEven (n + n) :=
  ⟨n, by omega⟩
```

It re-runs `lean` (`0 sorry`, axioms `[propext, Quot.sound]`), re-validates all
5 blocks, and pushes the commit to your PR branch. If your PR carries the
`preview` label (or you run `stage-local.ts` on the branch), GitHub Pages also
publishes an isolated branch preview at:

```text
https://<your-github-username>.github.io/even-integers-note/branches/<branch-name>/
```

(for example, `https://example-math-student.github.io/even-integers-note/branches/add-double-sum-corollary/`) without touching `main` until you approve and merge!
