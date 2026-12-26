-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

CREATE TYPE "ProjectStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');
CREATE TYPE "RequirementType" AS ENUM ('FUNCTIONAL', 'NON_FUNCTIONAL');
CREATE TYPE "Priority" AS ENUM ('HIGH', 'MEDIUM', 'LOW');
CREATE TYPE "Severity" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
CREATE TYPE "GenerationStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

CREATE TABLE "User" (
  "id" UUID NOT NULL, "name" TEXT NOT NULL, "email" TEXT NOT NULL, "passwordHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Project" (
  "id" UUID NOT NULL, "ownerId" UUID NOT NULL, "name" TEXT NOT NULL, "description" TEXT NOT NULL,
  "objectives" TEXT, "scope" TEXT, "targetUsers" TEXT, "domain" TEXT, "technologyPreferences" TEXT,
  "status" "ProjectStatus" NOT NULL DEFAULT 'DRAFT', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Requirement" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "identifier" TEXT NOT NULL, "type" "RequirementType" NOT NULL,
  "title" TEXT NOT NULL, "description" TEXT NOT NULL, "category" TEXT NOT NULL,
  "priority" "Priority" NOT NULL DEFAULT 'MEDIUM', "acceptanceCriteria" JSONB NOT NULL DEFAULT '[]',
  "rationale" TEXT, "assumptions" JSONB NOT NULL DEFAULT '[]', "isApproved" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Requirement_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "UserStory" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "identifier" TEXT NOT NULL, "role" TEXT NOT NULL,
  "feature" TEXT NOT NULL, "benefit" TEXT NOT NULL, "story" TEXT NOT NULL,
  "acceptanceCriteria" JSONB NOT NULL DEFAULT '[]', "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserStory_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "UseCase" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "identifier" TEXT NOT NULL, "name" TEXT NOT NULL,
  "primaryActor" TEXT NOT NULL, "secondaryActors" JSONB NOT NULL DEFAULT '[]', "description" TEXT NOT NULL,
  "preconditions" JSONB NOT NULL DEFAULT '[]', "mainFlow" JSONB NOT NULL DEFAULT '[]',
  "alternativeFlows" JSONB NOT NULL DEFAULT '[]', "exceptionFlows" JSONB NOT NULL DEFAULT '[]',
  "postconditions" JSONB NOT NULL DEFAULT '[]', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "UseCase_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Actor" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "name" TEXT NOT NULL, "responsibility" TEXT NOT NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Actor_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Diagram" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "name" TEXT NOT NULL, "type" TEXT NOT NULL DEFAULT 'USE_CASE',
  "source" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Diagram_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "QualityIssue" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "requirementId" UUID, "identifier" TEXT NOT NULL,
  "issueType" TEXT NOT NULL, "severity" "Severity" NOT NULL, "explanation" TEXT NOT NULL,
  "whyItMatters" TEXT NOT NULL, "suggestion" TEXT NOT NULL, "improvedWording" TEXT, "evidence" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "QualityIssue_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Generation" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "kind" TEXT NOT NULL, "provider" TEXT NOT NULL, "model" TEXT,
  "status" "GenerationStatus" NOT NULL DEFAULT 'PENDING', "error" TEXT, "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3), CONSTRAINT "Generation_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TraceabilityLink" (
  "id" UUID NOT NULL, "projectId" UUID NOT NULL, "requirementId" UUID NOT NULL, "userStoryId" UUID,
  "useCaseId" UUID, "relation" TEXT NOT NULL DEFAULT 'IMPLEMENTS', "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TraceabilityLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_createdAt_idx" ON "User"("createdAt");
CREATE INDEX "Project_ownerId_updatedAt_idx" ON "Project"("ownerId", "updatedAt");
CREATE INDEX "Project_ownerId_status_idx" ON "Project"("ownerId", "status");
CREATE INDEX "Requirement_projectId_type_isApproved_idx" ON "Requirement"("projectId", "type", "isApproved");
CREATE UNIQUE INDEX "Requirement_projectId_identifier_key" ON "Requirement"("projectId", "identifier");
CREATE INDEX "UserStory_projectId_priority_idx" ON "UserStory"("projectId", "priority");
CREATE UNIQUE INDEX "UserStory_projectId_identifier_key" ON "UserStory"("projectId", "identifier");
CREATE INDEX "UseCase_projectId_primaryActor_idx" ON "UseCase"("projectId", "primaryActor");
CREATE UNIQUE INDEX "UseCase_projectId_identifier_key" ON "UseCase"("projectId", "identifier");
CREATE UNIQUE INDEX "Actor_projectId_name_key" ON "Actor"("projectId", "name");
CREATE INDEX "Diagram_projectId_type_idx" ON "Diagram"("projectId", "type");
CREATE INDEX "QualityIssue_projectId_severity_idx" ON "QualityIssue"("projectId", "severity");
CREATE INDEX "QualityIssue_requirementId_idx" ON "QualityIssue"("requirementId");
CREATE INDEX "Generation_projectId_kind_startedAt_idx" ON "Generation"("projectId", "kind", "startedAt");
CREATE INDEX "TraceabilityLink_projectId_requirementId_idx" ON "TraceabilityLink"("projectId", "requirementId");
CREATE INDEX "TraceabilityLink_userStoryId_idx" ON "TraceabilityLink"("userStoryId");
CREATE INDEX "TraceabilityLink_useCaseId_idx" ON "TraceabilityLink"("useCaseId");

ALTER TABLE "Project" ADD CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Requirement" ADD CONSTRAINT "Requirement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserStory" ADD CONSTRAINT "UserStory_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UseCase" ADD CONSTRAINT "UseCase_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Actor" ADD CONSTRAINT "Actor_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Diagram" ADD CONSTRAINT "Diagram_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QualityIssue" ADD CONSTRAINT "QualityIssue_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "QualityIssue" ADD CONSTRAINT "QualityIssue_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Generation" ADD CONSTRAINT "Generation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TraceabilityLink" ADD CONSTRAINT "TraceabilityLink_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TraceabilityLink" ADD CONSTRAINT "TraceabilityLink_requirementId_fkey" FOREIGN KEY ("requirementId") REFERENCES "Requirement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TraceabilityLink" ADD CONSTRAINT "TraceabilityLink_userStoryId_fkey" FOREIGN KEY ("userStoryId") REFERENCES "UserStory"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TraceabilityLink" ADD CONSTRAINT "TraceabilityLink_useCaseId_fkey" FOREIGN KEY ("useCaseId") REFERENCES "UseCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
