import { toolFactory } from "@litlfred/cat-harness-tools/schemas/tools/tool-folders.js";
import { defineTool } from "@litlfred/cat-harness-tools/schemas/tools/tool.js";

// General text audits for Lean hygiene: unconstrained data fields, real sorries,
// local classical use, and dead library pointers (skill `lean-proof-vacuity-audit`).
export default toolFactory((t) =>
  defineTool({
    id: "lean-hygiene-audits",
    title: "Lean hygiene audits",
    description:
      "List and grade four general Lean hygiene signals without invoking Lake: unconstrained structure/class data fields not mentioned by any law, real `sorry`/`admit` tokens outside comments and strings, local classical logic uses (`classical`, `open Classical`, `Classical.*`, `Exists.choose`), and dead relative `lean/<Lib>/.../*.lean` pointers in content-block Lean files. Report-only: exits 0 whatever it finds, and 2 when it read no Lean file.",
    install: { none: true },
    invoke: { shell: "python3 folio-assistant-sci/scripts/lean-hygiene-audits.py" },
    io: {
      inputs: [
        { name: "root", schema: t("RepoPath"), required: false, arg: { flag: "--root" }, description: "The directory to search for Lean files (default: the working directory)." },
        { name: "audit", schema: t("Slug"), required: false, arg: { flag: "--audit" }, description: "Run one audit only: unconstrained-data-field, real-sorry, local-classical, or dead-lean-pointer." },
        { name: "weak", schema: t("Flag"), required: false, arg: { flag: "--weak" }, description: "Also list the weak candidates, which are otherwise only counted." },
        { name: "json", schema: t("Flag"), required: false, arg: { flag: "--json" }, description: "Print the findings as JSON." },
      ],
      outputs: [
        { name: "report", schema: t("Text"), description: "The number of files read, then the count of each grade and the candidates of each audit with file and line. A reader decides; none is a verdict." },
      ],
    },
    satisfies: ["lean-proof-vacuity-audit"],
    requires: { runtime: ["python3"], network: false },
  }),
);
