CREATE TABLE "ProjectCreationIntent" (
  "ownerId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "key" UUID NOT NULL,
  "payloadHash" TEXT NOT NULL,
  "projectId" UUID NOT NULL,
  PRIMARY KEY ("ownerId", "key")
);
