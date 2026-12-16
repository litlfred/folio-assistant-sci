Alongside the `.md` prose, the agent writes the Lean 4 formalization
(`sum-of-evens.lean` / `lean/EvenIntegers/Parity.lean`) using core Lean 4
(`Int` and `omega` — zero external library imports required!) and compiles it
with `lean`:

```lean
namespace EvenIntegers

/-- An integer `n` is even if `n = 2 * k` for some integer `k`. -/
def IsEven (n : Int) : Prop :=
  ∃ k : Int, n = 2 * k

/-- The sum of two even integers is even. -/
theorem sum_of_evens {m n : Int} (hm : IsEven m) (hn : IsEven n) :
    IsEven (m + n) := by
  rcases hm with ⟨k, hk⟩
  rcases hn with ⟨l, hl⟩
  refine ⟨k + l, ?_⟩
  omega

end EvenIntegers
```

### How each English sentence maps to Lean 4

Even on Day 1, you can read every line of `sum_of_evens` directly alongside the
English proof in `sum-of-evens.md`:

| Step in the English proof (`sum-of-evens.md`) | Exact Lean 4 tactic (`sum-of-evens.lean`) | What Lean's proof state holds afterwards |
|---|---|---|
| *"By Definition `def:even-integer`, there exists k ∈ ℤ with m = 2k…"* | `rcases hm with ⟨k, hk⟩` | Unpacks witness `k : Int` and equality `hk : m = 2 * k` |
| *"…and ℓ ∈ ℤ with n = 2ℓ."* | `rcases hn with ⟨l, hl⟩` | Unpacks witness `l : Int` and equality `hl : n = 2 * l` |
| *"We exhibit the integer witness k + ℓ ∈ ℤ for m + n…"* | `refine ⟨k + l, ?_⟩` | Supplies `k + l : Int` for `∃ c, m + n = 2 * c`, leaving goal `m + n = 2 * (k + l)` |
| *"…since m + n = 2k + 2ℓ = 2(k + ℓ)."* | `omega` | Verified linear integer arithmetic closes `m + n = 2 * (k + l)` with **0 goals remaining** |

```mermaid
sequenceDiagram
    participant You as Student (Browser / IDE)
    participant Agent as Claude Web / Antigravity
    participant Lean as Lean 4 Kernel + QA
    You->>Agent: Define IsEven and prove sum_of_evens (0 sorry)
    Agent->>Agent: Write .ts + .md + .lean block triples
    Agent->>Lean: lean EvenIntegers/Parity.lean + #print axioms
    Lean-->>Agent: Exit 0, 0 sorry, axioms [propext, Quot.sound]
    Agent-->>You: Line-by-line explanation + green QA summary
```
