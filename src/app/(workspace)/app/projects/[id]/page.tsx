import { completedRunSelection } from "@/lib/artifact-origin";
import { currentQualityFilter } from "@/lib/quality-history";
import { getAiMode } from "@/services/ai/service";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { WorkspaceClient, type WorkspaceProject } from "@/components/workspace-client";

export default async function ProjectWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser(); const { id } = await params;
  const project = await prisma.project.findFirst({
    where: { id, ownerId: user.id },
    select: {
      id: true, name: true, description: true, status: true, targetUsers: true, domain: true,
      generations: {...completedRunSelection, where: {...completedRunSelection.where, kind: {in: ["requirements", "stories", "use-cases"]}}},
      requirements: {orderBy: {identifier: "asc"}, omit: {projectId: true, updatedAt: true, rationale: true}},
      userStories: {orderBy: {identifier: "asc"}, omit: {projectId: true, updatedAt: true}},
      useCases: {orderBy: {identifier: "asc"}, omit: {projectId: true, updatedAt: true}},
      actors: {orderBy: {name: "asc"}, select: {id: true, name: true, responsibility: true, isPrimary: true}},
      diagrams: {orderBy: {updatedAt: "desc"}, take: 1, select: {id: true, name: true, source: true}},
      qualityIssues: {where: await currentQualityFilter(id), orderBy: {createdAt: "desc"},
        omit: {projectId: true, generationId: true, createdAt: true}},
      traceabilityLinks: {select: {id: true, requirementId: true, userStoryId: true, useCaseId: true}},
    },
  });
  if (!project) notFound();
  return <WorkspaceClient generationMode={getAiMode()} project={JSON.parse(JSON.stringify(project)) as WorkspaceProject} />;
}
