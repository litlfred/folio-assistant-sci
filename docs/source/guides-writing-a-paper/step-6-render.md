Once validation is green, ask the agent to render both the **interactive web
edition** and the **typeset LaTeX PDF**:

> **You:** Render the web preview and the LaTeX PDF for *"A First Note on Even
> Integers"*.
>
> **Assistant:** *(runs the paper HTML + LaTeX build pipeline)* Built the
> interactive HTML pages (`en/even-integers/index.html`) and typeset
> `papers/even-integers.pdf` (2 pages, `0` LaTeX preflight warnings). Every
> formal block displays its green `Lean 4 ✓` badge and expandable declaration
> drawer.

**What you review:** read the rendered paper as a reader would — check
exposition, notation, equation layout, cross-references, and the PDF
typesetting, and click the **`Lean 4 ✓`** formalization drawer to confirm
`EvenIntegers.sum_of_evens`, its `uses[]` dependencies, and its QA verdict
badges look right. If anything reads awkwardly, tell the agent what to refine
before opening your Pull Request.

![Split view of the published folio-assistant-sci paper web page with rendered math, green Lean 4 badge, expanded EvenIntegers.sum_of_evens drawer, and QA badges alongside the typeset LaTeX PDF page]({{ '/folio-assistant-sci/assets/img/tutorial/05-rendered-paper-and-pdf.png' | relative_url }})
*Figure 5 — Left: the published `folio-assistant-sci` web paper with rendered math, green `Lean 4 ✓` badge, and expanded formalization drawer. Right: the typeset LaTeX PDF built from the same block triples.*
