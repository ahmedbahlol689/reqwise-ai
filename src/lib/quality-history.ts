import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function currentQualityFilter(projectId: string, db: Prisma.TransactionClient = prisma) {
  const latest = await db.generation.findFirst({
    where: { projectId, kind: "quality", status: "COMPLETED", qualityVersion: 1 },
    orderBy: [{ completedAt: "desc" }, { id: "desc" }], select: { id: true },
  });
  return { generationId: latest?.id ?? null };
}
