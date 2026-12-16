> **Scope — This is a `folio-assistant-sci` tutorial, not a Lean 4 tutorial.**
> In `folio-assistant-sci`, you author formalized mathematics by conversing with
> an AI coding agent (**Claude Web** at [`claude.ai/code`](https://claude.ai/code)
> or **Google Antigravity**) connected to **GitHub**: you state definitions,
> propositions, and proof ideas in plain mathematical English, and the agent
> writes the `.ts` + `.md` + `.lean` block triples, runs the Lean 4 compiler and
> mechanical + semantic-equivalence QA checks, and opens a GitHub Pull Request
> for you to review and merge.

This tutorial is designed for **Day 1 of an introduction-to-proofs or
formalized-mathematics course** (or a researcher starting their first verified
paper). You need zero prior Lean syntax and zero local installation if you use
Claude Web in your browser.

We walk from an empty GitHub repository to a live, machine-checked paper,
*"A First Note on Even Integers"*, proving that the sum of two even integers is
even (*m* = 2*k*, *n* = 2*ℓ* ⟹ *m* + *n* = 2(*k* + *ℓ*)) in both clear
mathematical prose and Lean 4 (`0 sorry`), responding to a reviewer comment on a
Pull Request, and publishing an interactive website and typeset PDF on GitHub
Pages.
