ALTER TABLE "Generation" ADD COLUMN "qualityVersion" INTEGER;
ALTER TABLE "QualityIssue" ADD COLUMN "generationId" UUID, ADD COLUMN "relatedIdentifiers" JSONB;
CREATE INDEX "QualityIssue_projectId_generationId_idx" ON "QualityIssue"("projectId","generationId");
