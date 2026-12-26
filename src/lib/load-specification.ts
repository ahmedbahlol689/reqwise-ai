import { completedRunSelection } from "@/lib/artifact-origin";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { currentQualityFilter } from "./quality-history";

export async function loadSpecification(id: string, ownerId: string, db: Prisma.TransactionClient = prisma) {
  return db.project.findFirst({
    where: { id, ownerId },
    include: { actors: { orderBy: { name: "asc" } }, traceabilityLinks: { orderBy: { id: "asc" } }, generations: completedRunSelection, requirements: { orderBy: { identifier: "asc" } }, userStories: { orderBy: { identifier: "asc" } }, useCases: { orderBy: { identifier: "asc" } }, qualityIssues: { where: await currentQualityFilter(id, db), orderBy: [{ severity: "asc" }, { identifier: "asc" }, { id: "asc" }] }, diagrams: { orderBy: [{ updatedAt: "desc" }, { id: "asc" }] } },
  });
}

export type LoadedProject = NonNullable<Awaited<ReturnType<typeof loadSpecification>>>;
