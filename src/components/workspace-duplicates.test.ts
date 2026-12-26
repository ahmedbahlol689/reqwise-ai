// @vitest-environment jsdom
import { createElement } from "react";
import { fireEvent, render, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WorkspaceClient, type WorkspaceProject } from "./workspace-client";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

it("shows every group member and opens the selected requirement for review", () => {
  const requirements = Array.from({ length: 11 }, (_, i) => ({
    id: `row-${i}`, identifier: `FR-${String(i + 1).padStart(3, "0")}`, title: "Send a receipt",
    description: "Send a receipt for an approved request.", priority: "HIGH", category: "Review",
    type: "FUNCTIONAL" as const, isApproved: false, acceptanceCriteria: [], assumptions: [],
  }));
  const project: WorkspaceProject = { id: "project", name: "Desk", description: "Demo", status: "ACTIVE",
    targetUsers: null, domain: null, requirements, actors: [], diagrams: [], userStories: [], useCases: [], traceabilityLinks: [],
    qualityIssues: [{ id: "issue", identifier: "QI-001", requirementId: requirements[0].id, issueType: "Exact duplicate group",
      severity: "MEDIUM", explanation: "11 requirements appear to contain identical content. Representative: FR-001.",
      suggestion: "Review all listed requirements and merge them manually if appropriate.", whyItMatters: "Copies can drift.",
      evidence: JSON.stringify(requirements.map(r => r.identifier)), improvedWording: null }],
  };
  const ui = render(createElement(WorkspaceClient, { project }));
  fireEvent.click(ui.getByRole("button", { name: "Quality analysis" }));
  expect(ui.getByText(/Representative: FR-001/)).toBeTruthy();
  expect(within(ui.getByText("Requirements flagged").parentElement!).getByText("11")).toBeTruthy();
  for (const r of requirements) expect(ui.getByRole("button", { name: r.identifier })).toBeTruthy();
  fireEvent.click(ui.getByRole("button", { name: "FR-011" }));
  expect(document.activeElement?.id).toBe("requirement-row-10");
  ui.unmount();
});
