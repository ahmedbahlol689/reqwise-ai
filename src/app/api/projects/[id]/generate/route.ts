import { highestIdentifier, storyKey, scenarioKey } from "@/lib/generated-artifact-identity";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { allowRequest } from "@/lib/rate-limit";
import { generationRequestSchema } from "@/lib/validation";
import { composeStory } from "@/lib/story-wording";
import { nextIdentifier } from "@/lib/utils";
import { exactRequirementKey } from "@/lib/requirement-identity";
import {
  AiServiceError,
  analyzeQuality,
  createUseCaseMermaid,
  generateRequirements,
  generateUseCases,
  generateUserStories,
  getAiMode,
  getAiModel,
} from "@/services/ai/service";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const language=/(?:^|;\s*)rq-language=ar(?:;|$)/.test(request.headers.get("cookie")??"")?"ar":"en";
  const { id } = await params;
  if (!allowRequest(`generation:${user.id}`)) return NextResponse.json({ error: "Generation limit reached. Please wait before trying again." }, { status: 429 });
  const parsed = generationRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid generation task." }, { status: 400 });

  const project = await prisma.project.findFirst({
    where: { id, ownerId: user.id },
    include: { requirements: parsed.data.kind !== "requirements" && parsed.data.kind !== "diagram" && { orderBy: { identifier: "asc" } } },
  });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const generation = await prisma.generation.create({ data: { projectId: project.id, kind: parsed.data.kind, provider: getAiMode(), model: getAiModel() } });
  try {
    let created = 0;
    let skippedDuplicates: number | undefined;
    if (parsed.data.kind === "requirements") {
      const output = await generateRequirements(project,language);
      created = await prisma.$transaction(async (db) => {
        // Serialize generators for this project and read the baseline after acquiring the lock.
        await db.$queryRaw`SELECT id FROM "Project" WHERE id = ${project.id}::uuid FOR UPDATE`;
        const existing = await db.requirement.findMany({ where: { projectId: project.id } });
        const keys = new Set(existing.map(exactRequirementKey));
        const highest = { FR: 0, NFR: 0 };
        for (const row of existing) {
          const match = /^(N?FR)-(\d+)$/.exec(row.identifier);
          if (match) {
            const prefix = match[1] === "FR" ? "FR" : "NFR";
            highest[prefix] = Math.max(highest[prefix], Number(match[2]));
          }
        }
        const additions = [];
        for (const [type, prefix, items] of [
          ["FUNCTIONAL", "FR", output.functional], ["NON_FUNCTIONAL", "NFR", output.nonFunctional],
        ] as const) {
          for (const item of items) {
            const key = exactRequirementKey({ ...item, type });
            if (key !== undefined && keys.has(key)) continue;
            keys.add(key);
            additions.push({ ...item, type, projectId: project.id, identifier: nextIdentifier(prefix, highest[prefix]++) });
          }
        }
        return additions.length ? (await db.requirement.createMany({ data: additions })).count : 0;
      }, { isolationLevel: "ReadCommitted" });
      skippedDuplicates = output.functional.length + output.nonFunctional.length - created;
    }

    if (parsed.data.kind === "stories") {
      const output = await generateUserStories(project, project.requirements,language);
      created = await prisma.$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM "Project" WHERE id = ${project.id}::uuid FOR UPDATE`;
        const existing = await db.userStory.findMany({ where: { projectId: project.id } });
        const keys = new Set(existing.map(storyKey));
        let highest = highestIdentifier("US", existing);
        let added = 0;
        for (const item of output.stories) {
          const key = storyKey(item);
          if (keys.has(key)) continue;
          keys.add(key);
          added++;
          const story = await db.userStory.create({ data: { projectId: project.id, identifier: nextIdentifier("US", highest++), role: item.role, feature: item.feature, benefit: item.benefit, story: composeStory(item,language), priority: item.priority, acceptanceCriteria: item.acceptanceCriteria } });
          const ids = (item.relatedRequirementIds ?? []).filter((requirementId) => project.requirements.some((requirement) => requirement.id === requirementId));
          if (ids.length) await db.traceabilityLink.createMany({ data: ids.map((requirementId) => ({ projectId: project.id, requirementId, userStoryId: story.id })) });
        }
        return added;
      }, { isolationLevel: "ReadCommitted" });
      skippedDuplicates = output.stories.length - created;
    }

    if (parsed.data.kind === "use-cases") {
      const output = await generateUseCases(project, project.requirements,language);
      created = await prisma.$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM "Project" WHERE id = ${project.id}::uuid FOR UPDATE`;
        const existing = await db.useCase.findMany({ where: { projectId: project.id } });
        const keys = new Set(existing.map(scenarioKey));
        let highest = highestIdentifier("UC", existing);
        let added = 0;
        for (const actor of output.actors) {
          await db.actor.upsert({ where: { projectId_name: { projectId: project.id, name: actor.name } }, create: { projectId: project.id, ...actor }, update: {} });
        }
        for (const item of output.useCases) {
          const key = scenarioKey(item);
          if (keys.has(key)) continue;
          keys.add(key);
          added++;
          const useCase = await db.useCase.create({ data: { projectId: project.id, identifier: nextIdentifier("UC", highest++), name: item.name, primaryActor: item.primaryActor, secondaryActors: item.secondaryActors, description: item.description, preconditions: item.preconditions, mainFlow: item.mainFlow, alternativeFlows: item.alternativeFlows, exceptionFlows: item.exceptionFlows, postconditions: item.postconditions } });
          const ids = (item.relatedRequirementIds ?? []).filter((requirementId) => project.requirements.some((requirement) => requirement.id === requirementId));
          if (ids.length) await db.traceabilityLink.createMany({ data: ids.map((requirementId) => ({ projectId: project.id, requirementId, useCaseId: useCase.id })) });
        }
        return added;
      }, { isolationLevel: "ReadCommitted" });
      skippedDuplicates = output.useCases.length - created;
    }

    if (parsed.data.kind === "diagram") {
      const useCases = await prisma.useCase.findMany({
        where: { projectId: project.id }, orderBy: { identifier: "asc" },
        select: { name: true, primaryActor: true, secondaryActors: true },
      });
      await prisma.diagram.create({ data: { projectId: project.id, name: language==="ar"?"مخطط حالات الاستخدام":"UML Use Case Diagram", type: "USE_CASE", source: createUseCaseMermaid(project, useCases,language) } });
      created = 1;
    }

    if (parsed.data.kind === "quality") {
      const output = await analyzeQuality(project, project.requirements,language);
      const byIdentifier = new Map(project.requirements.map((requirement) => [requirement.identifier, requirement.id]));
      await prisma.$transaction([
        prisma.generation.update({ where: { id: generation.id }, data: { qualityVersion: 1, status: "COMPLETED", completedAt: new Date() } }),
        prisma.qualityIssue.createMany({ data: output.issues.map((issue, index) => ({ generationId: generation.id, relatedIdentifiers: issue.matchingIdentifiers ?? issue.relatedIdentifiers ?? (byIdentifier.has(issue.requirementIdentifier) ? [issue.requirementIdentifier] : []), projectId: project.id, requirementId: byIdentifier.get(issue.requirementIdentifier), identifier: nextIdentifier("QI", index), issueType: issue.issueType, severity: issue.severity, explanation: issue.explanation, whyItMatters: issue.whyItMatters, suggestion: issue.suggestion, improvedWording: issue.improvedWording, evidence: issue.matchingIdentifiers ? JSON.stringify(issue.matchingIdentifiers) : issue.evidence })) }),
      ]);
      created = output.issues.length;
    }

    if (parsed.data.kind !== "quality") await prisma.generation.update({ where: { id: generation.id }, data: { status: "COMPLETED", completedAt: new Date() } });
    return NextResponse.json({ ok: true, created, skippedDuplicates, mode: getAiMode() });
  } catch (error) {
    const message = error instanceof AiServiceError ? error.message : "The generation could not be completed. Please try again.";
    await prisma.generation.update({ where: { id: generation.id }, data: { status: "FAILED", error: message, completedAt: new Date() } });
    return NextResponse.json({ error: message }, { status: error instanceof AiServiceError ? error.status : 500 });
  }
}
