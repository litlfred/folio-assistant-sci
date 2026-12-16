At the end of this first-day workflow, your GitHub repository holds:

- **A structured paper knowledge graph** of typed `.ts` + `.md` + `.lean` block
  triples (`def:even-integer`, `prop:sum-of-evens`, `cor:double-sum-even`,
  `ex:six-plus-ten`) with explicit `uses[]` dependencies
- **A machine-checked Lean 4 formalization** (`EvenIntegers.IsEven`,
  `EvenIntegers.sum_of_evens`, `EvenIntegers.self_add_even`) with **zero
  `sorry`s** and a clean `[propext, Quot.sound]` axiom footprint
- **Mechanical + blind round-trip (`RT1`/`RT2`) QA verdicts** confirming your
  English proofs and Lean 4 proofs establish the exact same theorems
- **An automated GitHub Pages website and typeset LaTeX PDF** updated on every
  merged Pull Request
