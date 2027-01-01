Once all PR checks are green and you (and any reviewers) are happy with the
paper, click **Merge pull request** on GitHub.

Merging into `main` automatically triggers `.github/workflows/site-publish.yml`,
which builds your site with `--links refuse` (refusing broken internal links),
updates your QA reports, and deploys your paper to **GitHub Pages**:

- **Live paper website:** `https://<your-github-username>.github.io/even-integers-note/` (for example, `https://example-math-student.github.io/even-integers-note/`)
- **English reader route:** `https://<your-github-username>.github.io/even-integers-note/en/even-integers/` (for example, `https://example-math-student.github.io/even-integers-note/en/even-integers/`)
- **Typeset PDF:** `https://<your-github-username>.github.io/even-integers-note/papers/even-integers.pdf` (for example, `https://example-math-student.github.io/even-integers-note/papers/even-integers.pdf`)

Finally, tell the agent that the PR is merged so it closes out the
[work item](https://litlfred.github.io/cat-harness/v0/ns/WorkItem) on your work
plan:

> **You:** PR #1 is merged and the live site is up — please mark the work item
> resolved.

<details markdown="1"><summary><strong>Do it yourself — close the work item and merge manually</strong></summary>

The agent closes the [work item](https://litlfred.github.io/cat-harness/v0/ns/WorkItem)
in the `beans/` store with:

```sh
beans <id> --status resolved
```

> **Next tutorial — GitHub Pages setup & complete URL map:** Follow
> **[Publishing your paper to GitHub Pages]({{ '/folio-assistant-sci/guides/publishing-to-github-pages.html' | relative_url }})**
> for step-by-step screenshots of GitHub Actions permissions, `gh-pages` branch
> setup, `site-publish.yml`, every published URL route (including PR previews
> and custom domains), and first-time troubleshooting.

</details>
