import { qualityReferences } from "./quality-references";
import { z } from "zod";
import { exactRequirementKey } from "./requirement-identity";
import { hasStoryOverride, proposedStoryCorrection } from "./story-wording";
import type { LoadedProject } from "./load-specification";

export const reviewSelectionSchema = z.object({
  included: z.array(z.string()), merged: z.array(z.string()), corrected: z.array(z.string()),
}).strict();
export type ReviewSelection = z.infer<typeof reviewSelectionSchema>;

export function reviewOptions(project: LoadedProject) {
  const groups = new Map<string, string[]>();
  for (const r of project.requirements) {
    const key = exactRequirementKey(r);
    if (key === undefined) continue;
    const group = groups.get(key);
    if (group) group.push(r.identifier);
    else groups.set(key, [r.identifier]);
  }
  return {
    requirements: project.requirements.map(r => ({ identifier: r.identifier, title: r.title, description: r.description,
      criteria: Array.isArray(r.acceptanceCriteria) ? r.acceptanceCriteria.filter((c): c is string => typeof c === "string") : [], approved: r.isApproved })),
    groups: [...groups.values()].filter(ids => ids.length > 1),
    overrides: project.userStories.filter(hasStoryOverride).map(s => ({identifier:s.identifier, story:s.story})),
    stories: project.userStories.flatMap(s => {
      const after = proposedStoryCorrection(s);
      return after ? [{ identifier: s.identifier, before: s.story, after }] : [];
    }),
  };
}

// Scope dependencies to the frozen edition, including snapshots saved before this policy.
export function scopeEditionDependencies(edition: LoadedProject): LoadedProject {
  const ids = new Set(edition.requirements.map(r => r.id));
  const identifiers = new Set(edition.requirements.map(r => r.identifier));
  return { ...edition,
    traceabilityLinks: (edition.traceabilityLinks ?? []).filter(link => ids.has(link.requirementId)),
    qualityIssues: edition.qualityIssues.filter(issue =>
      (!issue.requirementId || ids.has(issue.requirementId)) &&
      qualityReferences(issue).every(identifier => identifiers.has(identifier))),
  };
}

export function applyReview(project: LoadedProject, selection: ReviewSelection): LoadedProject {
  const options = reviewOptions(project);
  const included = new Set(selection.included);
  const corrections = new Map(options.stories.map(s => [s.identifier, s.after]));
  const merged = new Set(selection.merged);
  const corrected = new Set(selection.corrected);
  const known = new Set(options.requirements.map(r => r.identifier));
  if ([...included].some(id => !known.has(id)) || [...corrected].some(id => !corrections.has(id)) ||
      [...merged].some(id => !options.groups.some(group => group[0] === id) || !included.has(id))) {
    throw new Error("The selected items do not match this specification.");
  }
  for (const group of options.groups) {
    if (merged.has(group[0])) for (const member of group.slice(1)) included.delete(member);
  }
  return scopeEditionDependencies({ ...project, requirements: project.requirements.filter(r => included.has(r.identifier)),
    userStories: project.userStories.map(s => corrected.has(s.identifier) ? { ...s, story: corrections.get(s.identifier)! } : s) });
}
