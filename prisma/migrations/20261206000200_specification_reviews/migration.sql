CREATE TABLE "SpecificationReview" (
  "id" UUID PRIMARY KEY, "projectId" UUID NOT NULL REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "reviewerId" UUID NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "version" TEXT NOT NULL, "source" JSONB NOT NULL, "edition" JSONB NOT NULL, "decisions" JSONB NOT NULL
);
CREATE INDEX "SpecificationReview_projectId_createdAt_idx" ON "SpecificationReview"("projectId","createdAt");
