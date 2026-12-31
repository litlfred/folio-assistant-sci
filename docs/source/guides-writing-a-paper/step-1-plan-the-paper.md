Start by telling the agent **what your paper is about** — its topic, audience,
and main mathematical claims — in plain English. Your job here is to review and
steer the outline (add a section, drop a detour, clarify which results should
be formalized in Lean 4); the agent translates your intent into a structured
knowledge graph and records the agreed plan as
[work items](https://litlfred.github.io/cat-harness/v0/ns/WorkItem).

> **You:** I'm on Day 1 of my proofs class and want a short paper,
> *"A First Note on Even Integers"*. It should introduce parity, define an even
> integer $n = 2k$ ($k \in \mathbb{Z}$), state and prove that the sum of two
> even integers is even, and include a concrete example ($6 + 10 = 16$).
> Propose a structure and work plan before writing files.
>
> **Assistant:** *(loads [`content-plan`]({{ '/en/cat-harness/processes/skills/content-plan.html' | relative_url }}))*
> Here is a 5-block plan under Chapter 1 (*Parity of Integers* → *Closure under
> addition*), separating the proposition statement from its dedicated narrative
> proof block:
>
> 1. **Opening prose** (`intro-parity`) — Motivation for parity closure on $\mathbb{Z}$
> 2. **Definition** (`def:even-integer`) — Even integer ($n = 2k$ for some $k \in \mathbb{Z}$), formalized as `EvenIntegers.IsEven`
> 3. **Proposition** (`prop:sum-of-evens`) — Statement that the sum of two even integers is even, formalized as `EvenIntegers.sum_of_evens`
> 4. **Narrative proof** (`prf:sum-of-evens`) — Dedicated `proof` block proving `prop:sum-of-evens` and paired with `EvenIntegers.sum_of_evens`
> 5. **Example** (`ex:six-plus-ten`) — Concrete arithmetic check on $6 + 10 = 16$
>
> Both formal declarations will live in a self-contained Lean 4 Lake package
> with `0 sorry`, and each block gets a generated knowledge-graph node. Shall I
> open a work item for this plan and scaffold the repository?
>
> **You:** Yes, looks right — go ahead.

<details markdown="1"><summary><strong>Do it yourself — create and track the work item manually</strong></summary>

Once you approve the plan, the agent follows
[`bean-coordination`]({{ '/en/cat-harness/processes/skills/bean-coordination.html' | relative_url }})
and [`todo-manager`]({{ '/en/cat-harness/processes/skills/todo-manager.html' | relative_url }})
to record it as a [work item](https://litlfred.github.io/cat-harness/v0/ns/WorkItem)
in the repository's work-item store (`beans/`) so any resumed session or
collaborator can see what is in progress (you never have to run these commands
yourself, though you can run them manually to inspect the work plan):

```sh
beans create "Draft even-integers paper: definition, sum-of-evens proposition + proof block + Lean 4 proofs"
beans <id> --status in-progress
```

</details>
