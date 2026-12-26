import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { projectSchema } from "@/lib/validation";

export async function GET() {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const projects = await prisma.project.findMany({
    where: { ownerId: user.id },
    orderBy: { updatedAt: "desc" },
    select: { id: true, name: true, status: true, domain: true, updatedAt: true, _count: { select: { requirements: true, userStories: true, useCases: true } } },
  });
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const body: unknown = await request.json().catch(() => null);
  const parsed = projectSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid project details." }, { status: 400 });
  const data = parsed.data;
  const key = z.string().uuid().safeParse(request.headers.get("Idempotency-Key"));
  if (!key.success) return NextResponse.json({ error: "A valid Idempotency-Key is required." }, { status: 400 });
  const ownerId = user.id;
  const payloadHash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
  return prisma.$transaction(async db => {
    const projectId = randomUUID();
    const claim = await db.projectCreationIntent.createMany({
      data: [{ownerId, key:key.data, payloadHash, projectId}], skipDuplicates:true,
    });
    if (claim.count === 1) {
      const project = await db.project.create({data:{...data,id:projectId,ownerId}});
      return NextResponse.json({project}, {status:201});
    }
    const receipt = await db.projectCreationIntent.findUniqueOrThrow({where:{ownerId_key:{ownerId,key:key.data}}});
    if (receipt.payloadHash !== payloadHash) {
      return NextResponse.json({error:"This form already created a different project. Check your projects or open a new form."}, {status:409});
    }
    const project = await db.project.findFirst({where:{id:receipt.projectId,ownerId}});
    if (!project) return NextResponse.json({error:"The project created by this request has been deleted."}, {status:410});
    return NextResponse.json({project});
  }, {isolationLevel:"ReadCommitted"});
}
