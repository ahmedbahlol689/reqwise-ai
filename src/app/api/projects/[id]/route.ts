import { currentQualityFilter } from "@/lib/quality-history";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {z} from "zod";
import { projectSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

async function ownedProject(id: string, ownerId: string) {
  return prisma.project.findFirst({ where: { id, ownerId } });
}

export async function GET(_: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id } = await params;
  const project = await prisma.project.findFirst({
    where: { id, ownerId: user.id },
    include: { requirements: { orderBy: { identifier: "asc" } }, userStories: { orderBy: { identifier: "asc" } }, useCases: { orderBy: { identifier: "asc" } }, actors: true, diagrams: { orderBy: { updatedAt: "desc" } }, qualityIssues: { where: await currentQualityFilter(id), orderBy: { createdAt: "desc" } } },
  });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  return NextResponse.json({ project });
}

export async function PATCH(request: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!(await ownedProject(id, user.id))) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const parsed = projectSchema.partial().extend({status:z.enum(["DRAFT","ACTIVE","ARCHIVED"]).optional()}).safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data).length === 0) return NextResponse.json({ error: "Provide valid project changes." }, { status: 400 });
  const project = await prisma.project.update({ where: { id,ownerId:user.id }, data: parsed.data });
  return NextResponse.json({ project });
}

export async function DELETE(_: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!(await ownedProject(id, user.id))) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  await prisma.project.delete({ where: { id,ownerId:user.id } });
  return NextResponse.json({ ok: true });
}
