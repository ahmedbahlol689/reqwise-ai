import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadSpecification } from "@/lib/load-specification";
import { reviewOptions } from "@/lib/specification-review";
import { reviewVersion } from "@/lib/review-version";
import { prisma } from "@/lib/prisma";
import { SpecificationReviewForm } from "@/components/specification-review-form";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const project = await loadSpecification(id, user.id);
  if (!project) notFound();
  const history = await prisma.specificationReview.findMany({ where: { projectId: id, project: { ownerId: user.id } },
    orderBy: { createdAt: "desc" }, select: { id: true, createdAt: true, reviewerId: true, decisions: true } });
  return <SpecificationReviewForm key={reviewVersion(project)} projectId={id} name={project.name}
    version={reviewVersion(project)} options={reviewOptions(project)}
    history={history.map(r => ({ ...r, createdAt: r.createdAt.toISOString() }))} />;
}
