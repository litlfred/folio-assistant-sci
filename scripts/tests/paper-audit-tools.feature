Feature: the paper adapter's audit and QA tools

  @test:scripts/tests/paper-audit-tools.test.ts::the_paper_adapter's_audit_and_QA_tools::registersPaperAudits
  Scenario: the audits that read .tex, .lean or a math kind are offered on a paper folio
    When the paper adapter registers its tools
    Then each of them is there, and each audit says it is read-only

  @test:scripts/tests/paper-audit-tools.test.ts::the_paper_adapter's_audit_and_QA_tools::scriptsResolve
  Scenario: every script those tools run is found
    When the paper adapter has registered its tools
    Then the pipeline script behind each tool resolves to a file
