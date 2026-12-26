type RequirementContent = {
  type: string;
  title: string;
  description: string;
  acceptanceCriteria: unknown;
  assumptions?: unknown;
  category?: string;
};

function normalizedText(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

// Keep punctuation, case, numbers, units and list order: each can change an obligation.
export function exactRequirementKey(item: RequirementContent) {
  const criteria = item.acceptanceCriteria;
  const assumptions = item.assumptions === undefined ? [] : item.assumptions;
  if (!normalizedText(item.description) || !Array.isArray(criteria) || !criteria.every(v => typeof v === "string") ||
      !Array.isArray(assumptions) || !assumptions.every(v => typeof v === "string")) return undefined;
  return JSON.stringify([item.type, normalizedText(item.title), normalizedText(item.description),
    criteria.map(normalizedText), assumptions.map(normalizedText), normalizedText(item.category ?? "")]);
}

export const EXACT_DUPLICATE_GROUP = "Exact duplicate group";
