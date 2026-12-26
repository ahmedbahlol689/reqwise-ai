import { benefitClause } from "./story-wording";
import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(8, "Use at least 8 characters").max(128),
});

export const loginSchema = registerSchema.pick({ email: true, password: true });

export const projectSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().min(20, "Provide a more complete project description").max(12000),
  objectives: z.string().trim().max(6000).optional().or(z.literal("")),
  scope: z.string().trim().max(6000).optional().or(z.literal("")),
  targetUsers: z.string().trim().max(2000).optional().or(z.literal("")),
  domain: z.string().trim().max(120).optional().or(z.literal("")),
  technologyPreferences: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const generationRequestSchema = z.object({
  kind: z.enum(["requirements", "stories", "use-cases", "diagram", "quality"]),
});

export const requirementDraftSchema = z.object({
  title: z.string().min(3).max(160),
  description: z.string().min(10).max(2000),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]),
  category: z.string().min(2).max(80),
  acceptanceCriteria: z.array(z.string().min(3).max(500)).min(1).max(8),
  rationale: z.string().max(1200).optional(),
  assumptions: z.array(z.string().max(500)).max(5).default([]),
});

export const requirementsOutputSchema = z.object({
  functional: z.array(requirementDraftSchema).min(1).max(30),
  nonFunctional: z.array(requirementDraftSchema).max(20),
  assumptions: z.array(z.string().max(500)).max(10).default([]),
});

export const userStoryDraftSchema = z.object({
  role: z.string().min(2).max(100),
  feature: z.string().min(3).max(220),
  benefit: z.string().transform(benefitClause).pipe(z.string().min(3).max(220)),
  acceptanceCriteria: z.array(z.string().min(3).max(500)).min(1).max(8),
  priority: z.enum(["HIGH", "MEDIUM", "LOW"]),
  relatedRequirementIds: z.array(z.string().min(1)).max(8).default([]),
});

export const userStoriesOutputSchema = z.object({ stories: z.array(userStoryDraftSchema).min(1).max(30) });

export const useCaseDraftSchema = z.object({
  name: z.string().min(3).max(160),
  primaryActor: z.string().min(2).max(100),
  secondaryActors: z.array(z.string().max(100)).max(6).default([]),
  description: z.string().min(10).max(1600),
  preconditions: z.array(z.string().max(500)).max(8).default([]),
  mainFlow: z.array(z.string().min(3).max(600)).min(2).max(12),
  alternativeFlows: z.array(z.string().max(600)).max(8).default([]),
  exceptionFlows: z.array(z.string().max(600)).max(8).default([]),
  postconditions: z.array(z.string().max(500)).max(8).default([]),
  relatedRequirementIds: z.array(z.string().min(1)).max(8).default([]),
});

export const useCasesOutputSchema = z.object({
  actors: z.array(z.object({ name: z.string().min(2).max(100), responsibility: z.string().min(3).max(600), isPrimary: z.boolean().default(false) })).max(12),
  useCases: z.array(useCaseDraftSchema).min(1).max(25),
});

export const qualityIssueDraftSchema = z.object({
  requirementIdentifier: z.string().min(1),
  relatedIdentifiers: z.array(z.string().min(1)).optional(),
  issueType: z.string().min(3).max(80),
  severity: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]),
  explanation: z.string().min(10).max(1200),
  whyItMatters: z.string().min(10).max(1200),
  suggestion: z.string().min(10).max(1200),
  improvedWording: z.string().max(1800).optional(),
  evidence: z.string().max(1000).optional(),
});

export const MAX_QUALITY_ISSUES = 60;
export const qualityOutputSchema = z.object({ issues: z.array(qualityIssueDraftSchema.extend({
  matchingIdentifiers: z.array(z.string()).optional(),
})).max(MAX_QUALITY_ISSUES) });
