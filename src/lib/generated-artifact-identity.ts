import { benefitClause } from "./story-wording";

const text = (value: string) => value.normalize("NFC").trim().replace(/\s+/gu, " ");
function list(value: unknown, ordered = false) {
  if (!Array.isArray(value) || !value.every(item => typeof item === "string")) return null;
  const items = value.map(text);
  return ordered ? items : items.sort();
}

export function storyKey(item: { role: string; feature: string; benefit: string; acceptanceCriteria: unknown }) {
  // The independently editable display sentence and priority are not story identity.
  // Older demo drafts stored the requirement title alone for this same workflow.
  let feature = text(item.feature);
  const demoTitle = /^complete the “(.+)” workflow$/u.exec(feature)?.[1];
  if (demoTitle && Array.isArray(item.acceptanceCriteria) &&
      item.acceptanceCriteria.includes(`The user can complete the ${demoTitle.toLowerCase()} workflow.`)) {
    feature = text(demoTitle.toLowerCase());
  }
  return JSON.stringify([text(item.role), feature, text(benefitClause(item.benefit)), list(item.acceptanceCriteria)]);
}

type Scenario = { name: string; primaryActor: string; description: string; secondaryActors: unknown;
  preconditions: unknown; mainFlow: unknown; alternativeFlows: unknown; exceptionFlows: unknown; postconditions: unknown };

export function scenarioKey(item: Scenario) {
  return JSON.stringify([text(item.name), text(item.primaryActor), text(item.description), list(item.secondaryActors),
    list(item.preconditions), list(item.mainFlow, true), list(item.alternativeFlows, true),
    list(item.exceptionFlows, true), list(item.postconditions)]);
}

export function highestIdentifier(prefix: string, rows: {identifier: string}[]) {
  const pattern = new RegExp("^" + prefix + "-(\\d+)$");
  return rows.reduce((max, row) => Math.max(max, Number(pattern.exec(row.identifier)?.[1] ?? 0)), 0);
}
