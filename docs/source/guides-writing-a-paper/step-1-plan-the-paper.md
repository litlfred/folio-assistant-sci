Ask the agent to plan the structure of your paper before writing files. Behind
the scenes, the agent loads the document-planning skills and proposes a clean
tree of chapters, sections, and typed blocks.

> **You:** I'm on Day 1 of my proofs class and want to write a short paper,
> *"A First Note on Even Integers"*. It should introduce parity, define an even
> integer *n* = 2*k* (*k* ∈ ℤ), state and prove that the sum of two
> even integers is even, and include one concrete arithmetic example (6 + 10 = 16).
> Plan the blocks.
>
> **Assistant:** *(loads paper planning skills)* Here is a 4-block structure
> under one chapter, `parity`:
>
> 1. **`prose`** `sec:parity-intro` — Short motivation for closure properties on ℤ
> 2. **`definition`** `def:even-integer` — Even integer (*n* = 2*k* for some *k* ∈ ℤ), linked to Lean `EvenIntegers.IsEven`
> 3. **`proposition`** `prop:sum-of-evens` — If *m* and *n* are even integers, then *m* + *n* is even (`uses: ["def:even-integer"]`, linked to Lean `EvenIntegers.sum_of_evens`)
> 4. **`example`** `ex:six-plus-ten` — Concrete check with 6 = 2 · 3 and 10 = 2 · 5 (`uses: ["def:even-integer", "prop:sum-of-evens"]`)
>
> Both `def:even-integer` and `prop:sum-of-evens` will carry `.lean` siblings
> verified by Lean 4 with `0 sorry`. Shall I record a work item and scaffold
> these blocks?
>
> **You:** Yes, go ahead.

The agent also records the plan in the repository's `beans` work plan so later
sessions (or collaborators) can see exactly what is in progress:

```sh
beans create "Draft even-integers paper: definition, sum-of-evens proposition + Lean 4 proofs"
beans <id> --status in-progress
```
