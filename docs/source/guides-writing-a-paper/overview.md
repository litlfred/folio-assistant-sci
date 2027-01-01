> **How this workflow works — you direct the mathematics; the agent builds the paper.**
> You do **not** hand-author `.ts` manifests, JSON-LD nodes, LaTeX boilerplate,
> or Lean 4 syntax. You connect an AI coding agent (**Claude Web** at
> [`claude.ai/code`](https://claude.ai/code) or **Google Antigravity**) to a
> GitHub repository and talk to it in plain English — starting with *"I want a
> paper on topic X"*. You steer the thesis, definitions, claims, and proof
> sketches, review rendered drafts and QA verdicts, and approve the Pull
> Request; **the agent** plans the [work items](https://litlfred.github.io/cat-harness/v0/ns/WorkItem),
> scaffolds the repository, writes the narrative blocks and Lean 4 modules,
> runs mechanical + blind semantic-equivalence checks, renders the web site and
> PDF, and opens the Pull Request for your review.

This tutorial is designed for **Day 1 of an introduction-to-proofs or
formalized-mathematics course** — or any researcher starting a verified paper
with an AI coding agent. It teaches the **`folio-assistant-sci` human-with-agent
workflow**, not the Lean 4 language from first principles. You need zero prior
Lean syntax and zero local installation if you use Claude Web in your browser.

We walk from an empty GitHub repository to a live, machine-checked paper,
*"A First Note on Even Integers"*. At each step, you see **what to ask the
agent and what to check**, with the detailed files and CLI commands tucked into a consistent
collapsible **Do it yourself** panel so the main walkthrough stays focused on
steering the agent (while letting you inspect or run any step yourself).
