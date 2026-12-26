import { EXACT_DUPLICATE_GROUP } from "./requirement-identity";

export function qualityReferences(issue: { relatedIdentifiers?: unknown; evidence?: string | null; issueType: string }) {
  let refs = issue.relatedIdentifiers;
  if (!Array.isArray(refs) && issue.issueType === EXACT_DUPLICATE_GROUP && issue.evidence) {
    try { refs = JSON.parse(issue.evidence); } catch { return []; }
  }
  return Array.isArray(refs) ? refs.filter((ref): ref is string => typeof ref === "string") : [];
}
