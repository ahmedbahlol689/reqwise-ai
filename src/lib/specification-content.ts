import { hasStoryOverride } from "./story-wording";
import type { LoadedProject } from "./load-specification";
import { artifactOrigin } from "./artifact-origin";
import { qualityReferences } from "./quality-references";
import { asStringList } from "./utils";

export type Block = { kind: "title" | "section" | "heading" | "paragraph" | "code"; text: string };

export function specificationContent(project: LoadedProject, edition: string) {
  const blocks: Block[] = [];
  const add = (kind: Block["kind"], text: string) => { blocks.push({ kind, text }); };
  const paragraph = (text: string) => add("paragraph", text);
  const field = (label: string, value: string | undefined | null) => { if (value) paragraph(label + ": " + value); };
  const list = (label: string, values: unknown, numbered = false) => {
    const items = asStringList(values);
    if (items.length) paragraph(label + ":\n" + items.map((v, i) => (numbered ? (i + 1) + ". " : "- ") + v).join("\n"));
  };
  function origin(kind: string, item: { createdAt: Date }) {
    const note = artifactOrigin(kind, item.createdAt, project.generations);
    if (note) paragraph(note + ".");
  }
  add("title", project.name + " — Requirements Specification");
  paragraph(edition);
  add("section", "Project overview");
  paragraph(project.description);
  field("Status", project.status);
  field("Domain", project.domain);
  field("Target users", project.targetUsers);
  field("Objectives", project.objectives);
  field("Scope", project.scope);
  field("Technology preferences", project.technologyPreferences);
  for (const type of ["FUNCTIONAL", "NON_FUNCTIONAL"]) {
    add("section", type === "FUNCTIONAL" ? "Functional requirements" : "Non-functional requirements");
    for (const item of project.requirements.filter(r => r.type === type)) {
      add("heading", item.identifier + ": " + item.title);
      paragraph(item.description);
      origin("requirements", item);
      field("Category", item.category);
      field("Rationale", item.rationale);
      list("Assumptions", item.assumptions);
      if (typeof item.isApproved === "boolean") field("Approved", item.isApproved ? "Yes" : "No");
      field("Priority", item.priority);
      list("Acceptance criteria", item.acceptanceCriteria);
    }
  }
  add("section", "User stories");
  for (const item of project.userStories) {
    add("heading", item.identifier);
    paragraph(item.story);
    origin("stories", item);
    if (hasStoryOverride(item)) paragraph("Wording override: the saved sentence is authoritative. Structured fields are reference information.");
    field("Role", item.role);
    field("Feature", item.feature);
    field("Benefit", item.benefit);
    field("Priority", item.priority);
    list("Acceptance criteria", item.acceptanceCriteria);
  }
  if (project.actors?.length) {
    add("section", "Actors");
    for (const actor of project.actors) {
      add("heading", actor.name);
      paragraph(actor.responsibility);
      field("Primary actor", actor.isPrimary ? "Yes" : "No");
    }
  }
  add("section", "Use cases");
  for (const item of project.useCases) {
    add("heading", item.identifier + ": " + item.name);
    field("Primary actor", item.primaryActor);
    paragraph(item.description);
    origin("use-cases", item);
    list("Secondary actors", item.secondaryActors);
    list("Preconditions", item.preconditions);
    list("Main success scenario", item.mainFlow, true);
    list("Alternative flows", item.alternativeFlows, true);
    list("Exception flows", item.exceptionFlows, true);
    list("Postconditions", item.postconditions);
  }
  const identifiers = new Map([...project.requirements, ...project.userStories, ...project.useCases].map(artifact => [artifact.id, artifact.identifier]));
  if (project.traceabilityLinks?.length) {
    add("section", "Traceability");
    for (const link of project.traceabilityLinks) {
      const targets = [link.userStoryId, link.useCaseId].filter((id): id is string => !!id);
      paragraph([identifiers.get(link.requirementId) || link.requirementId, link.relation, ...targets.map(id => identifiers.get(id) || id)].join(" · "));
    }
  }
  add("section", "Quality analysis");
  if (!project.qualityIssues.length) paragraph("No quality issues have been recorded yet.");
  for (const item of project.qualityIssues) {
    add("heading", [item.identifier, item.severity, item.issueType].join(" · "));
    paragraph(item.explanation);
    field("Why it matters", item.whyItMatters);
    field("Evidence", item.evidence);
    field("Improved wording", item.improvedWording);
    const refs = qualityReferences(item);
    if (item.requirementId) {
      const ref = identifiers.get(item.requirementId) || item.requirementId;
      if (!refs.includes(ref)) refs.unshift(ref);
    }
    if (refs.length) paragraph("Affected requirements: " + refs.join(", ") + ".");
    field("Suggested improvement", item.suggestion);
  }
  add("section", "UML use case diagram source");
  if (!project.diagrams.length) paragraph("No diagram generated yet.");
  for (const diagram of project.diagrams) {
    add("heading", diagram.name);
    field("Diagram type", diagram.type);
    add("code", diagram.source);
  }
  paragraph("AI-generated artifacts are suggestions. Human review and approval are required before use.");
  return blocks;
}
