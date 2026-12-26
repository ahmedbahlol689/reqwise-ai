import { join } from "node:path";
import { tmpdir } from "node:os";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { expect } from "vitest";

export function pdfText(bytes: Buffer, preservePages = false) {
  const gitPdfToText = "C:/Program Files/Git/mingw64/bin/pdftotext.exe";
  const dir = mkdtempSync(join(tmpdir(), "reqwise-test-"));
  try {
    const path = join(dir, "sample.pdf");
    writeFileSync(path, bytes);
    return execFileSync(existsSync(gitPdfToText) ? gitPdfToText : "pdftotext", ["-enc", "UTF-8", path, "-"], { encoding: "utf8" }).replace(/[\u202a-\u202e]/gu, "").replace(preservePages ? /[^\S\f]+/gu : /\s+/gu, " ");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
export const fixture = {
  name: "خدمة الدعم", description: "Campus brief", status: "ACTIVE" as const, scope: "Scope marker", objectives: "Objective marker",
  domain: "Domain marker", technologyPreferences: "Technology marker", targetUsers: "Audience marker",
  requirements: [{ identifier: "FR-001", type: "FUNCTIONAL" as const, title: "Open ticket", description: "Create a tracking ticket.",
    category: "Delivery", priority: "HIGH" as const, acceptanceCriteria: ["Ticket is visible."], assumptions: ["Student is enrolled."],
    rationale: "Preserve the submitted request.", isApproved: true }],
  actors: [{name: "Registrar", responsibility: "Review submissions.", isPrimary: true}],
  userStories: [{ identifier: "US-001", role: "Learner", feature: "track progress", benefit: "receive updates",
    story: "A manually written story.", priority: "MEDIUM" as const, acceptanceCriteria: ["Receipt arrives."] }],
  useCases: [{ identifier: "UC-001", name: "Track submission", primaryActor: "Student", secondaryActors: ["Advisor"],
    description: "Track the submitted ticket.", preconditions: ["Account active."], mainFlow: ["Open form.", "Send form."],
    alternativeFlows: ["Save draft."], exceptionFlows: ["Handle timeout."], postconditions: ["Record created."] }],
  qualityIssues: [{ identifier: "QI-001", issueType: "Ambiguity", severity: "LOW" as const, explanation: "Unclear wording.",
    whyItMatters: "Timing is unclear.", suggestion: "Specify a limit.", improvedWording: "Within one day.", evidence: "Timing unspecified.",
    relatedIdentifiers: ["FR-001"] }],
  diagrams: [{name:"Ticket flow", type:"USE_CASE", source:"flowchart LR\nStudent --> Submit"}],
};
export function checkFixtureFields(text: string) {
  const fields = [fixture, ...fixture.requirements, ...fixture.actors, ...fixture.userStories, ...fixture.useCases, ...fixture.qualityIssues];
  for (const row of fields) {
    for (const [key, value] of Object.entries(row)) {
      if (key === "type" || key === "isApproved" || key === "isPrimary") continue;
      if (typeof value === "string") expect(text, key).toContain(value);
      else if (Array.isArray(value)) for (const entry of value) if (typeof entry === "string") expect(text, key).toContain(entry);
    }
  }
  expect(text).toContain("Approved: Yes");
  expect(text).toContain("Primary actor: Yes");
}
