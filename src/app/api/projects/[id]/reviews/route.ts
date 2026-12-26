import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loadSpecification } from "@/lib/load-specification";
import { reviewVersion } from "@/lib/review-version";
import { applyReview, reviewSelectionSchema } from "@/lib/specification-review";

const approval = z.object({ version: z.string().regex(/^[a-f0-9]{64}$/), selection: reviewSelectionSchema, approved: z.literal(true) });
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id } = await params;
  const result = approval.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ error: "Invalid approval." }, { status: 400 });
  const { version, selection } = result.data;
  return prisma.$transaction(async db => {
    const source = await loadSpecification(id, user.id, db);
    if (!source) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    if (reviewVersion(source) !== version) return NextResponse.json({ error: "Project changed. Reload and review the new preview." }, { status: 409 });
    let edition;
    try { edition = applyReview(source, selection); } catch {
      return NextResponse.json({ error: "Invalid selection. Reload the preview." }, { status: 400 });
    }
    const review = await db.specificationReview.create({ data: { projectId: id, reviewerId: user.id, version,
      source: JSON.parse(JSON.stringify(source)), edition: JSON.parse(JSON.stringify(edition)), decisions: selection }, select: { id: true } });
    return NextResponse.json(review, { status: 201 });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
