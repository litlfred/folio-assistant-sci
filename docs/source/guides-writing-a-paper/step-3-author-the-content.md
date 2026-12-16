Now ask Claude Web or Google Antigravity in plain mathematical English to write
both the human-readable mathematics (`.md`) and the machine-checked Lean 4
formalization (`.lean`):

> **You:** Define an even integer *n* = 2*k* (*k* ∈ ℤ), then state and
> prove in both clear mathematical prose and Lean 4 (with zero `sorry`) that the
> sum of two even integers is even. Explain each line of the Lean proof for a
> first-day student.

The agent drafts the narrative siblings in clean Markdown + TeX. First, the
definition (`even-integer.md`):

```markdown
An integer $n \in \mathbb{Z}$ is *even* if there exists an integer
$k \in \mathbb{Z}$ such that
$$
n = 2k.
$$
```

Next, the proposition and its three-sentence inline narrative proof
(`sum-of-evens.md`):

```markdown
Let $m, n \in \mathbb{Z}$. If $m$ and $n$ are even integers, then $m + n$ is
an even integer.

**Proof.** Assume $m$ and $n$ are even integers. By Definition
`def:even-integer`, there exist integers $k \in \mathbb{Z}$ with $m = 2k$ and
$\ell \in \mathbb{Z}$ with $n = 2\ell$. Adding the two equalities gives
$$
m + n = 2k + 2\ell = 2(k + \ell),
$$
and since $k + \ell \in \mathbb{Z}$, $m + n$ is even. $\square$
```

Finally, the concrete arithmetic check (`six-plus-ten.md`):

```markdown
Take $m = 6 = 2 \cdot 3$ and $n = 10 = 2 \cdot 5$. Both are even with witnesses
$k = 3$ and $\ell = 5$, and Proposition `prop:sum-of-evens` gives the witness
$k + \ell = 8$ for their sum: $6 + 10 = 16 = 2 \cdot 8$.
```
