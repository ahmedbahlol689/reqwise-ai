import { composeStory, hasStoryOverride } from "@/lib/story-wording";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ id: string; kind: string; artifactId: string }> };
const editableFields: Record<string, string[]> = {
  requirements: ["title", "description", "category", "priority", "acceptanceCriteria", "rationale", "assumptions", "isApproved"],
  stories: ["role", "feature", "benefit", "story", "priority", "acceptanceCriteria"],
  "use-cases": ["name", "primaryActor", "secondaryActors", "description", "preconditions", "mainFlow", "alternativeFlows", "exceptionFlows", "postconditions"],
  diagrams: ["name", "source"],
};

async function owns(projectId: string, userId: string) {
  return Boolean(await prisma.project.findFirst({ where: { id: projectId, ownerId: userId }, select: { id: true } }));
}

export async function PATCH(request: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id, kind, artifactId } = await params;
  if (!(await owns(id, user.id))) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const accepted = editableFields[kind];
  if (!accepted) return NextResponse.json({ error: "Unknown artifact type." }, { status: 400 });
  const raw: unknown = await request.json().catch(() => null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return NextResponse.json({ error: "Provide a change object." }, { status: 400 });
  const data = Object.fromEntries(Object.entries(raw).filter(([key]) => accepted.includes(key)));
  if (!Object.keys(data).length) return NextResponse.json({ error: "No editable fields were provided." }, { status: 400 });
  if (kind === "requirements" && "title" in data && (typeof data.title !== "string" || !data.title.trim())) {
    return NextResponse.json({ error: "Enter a requirement title." }, { status: 400 });
  }
  if (kind === "stories") {
    for (const field of ["role", "feature", "benefit", "story"]) {
      if (field in data && (typeof data[field] !== "string" || !data[field].trim())) {
        return NextResponse.json({error:"Story wording and clauses must contain text."}, {status:400});
      }
    }
    return prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM "UserStory" WHERE id = ${artifactId}::uuid AND "projectId" = ${id}::uuid FOR UPDATE`;
      const current = await db.userStory.findFirst({where:{id:artifactId,projectId:id}});
      if (!current) return NextResponse.json({error:"Artifact not found."}, {status:404});
      if ("expectedStory" in raw && raw.expectedStory !== current.story) {
        return NextResponse.json({error:"The story changed. Refresh before editing."}, {status:409});
      }
      if (!("story" in data) && ["role","feature","benefit"].some(field => field in data) && !hasStoryOverride(current)) {
        data.story = composeStory({...current,...data},current.story.startsWith("بصفتي ")?"ar":"en");
      }
      const artifact = await db.userStory.update({where:{id:artifactId},data});
      return NextResponse.json({artifact});
    });
  }
  const existing = kind === "requirements" ? await prisma.requirement.findFirst({ where: { id: artifactId, projectId: id } })
      : kind === "use-cases" ? await prisma.useCase.findFirst({ where: { id: artifactId, projectId: id } })
        : await prisma.diagram.findFirst({ where: { id: artifactId, projectId: id } });
  if (!existing) return NextResponse.json({ error: "Artifact not found." }, { status: 404 });
  if (kind === "diagrams" && "source" in data) {
    const { validMermaidSource } = await import("@/lib/validate-mermaid");
    if (!await validMermaidSource(data.source)) {
      return NextResponse.json({ error: "Enter valid Mermaid diagram source." }, { status: 400 });
    }
  }
  const record = kind === "requirements" ? await prisma.requirement.update({ where: { id: artifactId }, data })
      : kind === "use-cases" ? await prisma.useCase.update({ where: { id: artifactId }, data })
        : await prisma.diagram.update({ where: { id: artifactId }, data });
  return NextResponse.json({ artifact: record });
}

export async function DELETE(_: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id, kind, artifactId } = await params;
  if (!(await owns(id, user.id))) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (kind === "requirements") await prisma.requirement.deleteMany({ where: { id: artifactId, projectId: id } });
  else if (kind === "stories") await prisma.userStory.deleteMany({ where: { id: artifactId, projectId: id } });
  else if (kind === "use-cases") await prisma.useCase.deleteMany({ where: { id: artifactId, projectId: id } });
  else if (kind === "diagrams") await prisma.diagram.deleteMany({ where: { id: artifactId, projectId: id } });
  else return NextResponse.json({ error: "Unknown artifact type." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
