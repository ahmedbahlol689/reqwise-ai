import { randomUUID } from "node:crypto";
import { PrismaClient, type Prisma } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { GET } from "./route";
import { PATCH } from "../artifacts/[kind]/[artifactId]/route";
import { checkFixtureFields, fixture, pdfText } from "./export-fixture.test-utils";

let tx: Prisma.TransactionClient;
const ownerId = randomUUID();
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ id: ownerId }) }));
vi.mock("@/lib/prisma", () => ({ get prisma() { return tx; } }));

it.skipIf(process.env.REQWISE_DB_TEST !== "1")("exports a stored bilingual fixture and validates edits inside a rolled-back transaction", async () => {
  const db = new PrismaClient();
  const id = randomUUID();
  const rollback = new Error("Fixture verified");
  try {
    await expect(db.$transaction(async transaction => {
      tx = transaction;
      const { requirements, actors, userStories, useCases, diagrams, qualityIssues, ...brief } = fixture;
      await tx.user.create({ data: { id: ownerId, name: "Synthetic", email: ownerId + "@example.invalid", passwordHash: "fixture" } });
      await tx.project.create({ data: { ...brief, id, ownerId, requirements: { create: requirements }, actors: { create: actors },
        userStories: { create: userStories }, useCases: { create: useCases }, diagrams: { create: diagrams }, qualityIssues: { create: qualityIssues } } });
      const req = await tx.requirement.findFirstOrThrow({ where: { projectId:id } });
      const story = await tx.userStory.findFirstOrThrow({ where: { projectId:id } });
      await tx.traceabilityLink.create({ data: { projectId:id, requirementId:req.id, userStoryId:story.id, relation:"VERIFIES" } });
      for (const format of ["pdf","markdown"]) {
        const res = await GET(new Request("http://localhost/export?format=" + format), {params:Promise.resolve({id})});
        expect(res.status).toBe(200);
        const text = format === "pdf" ? pdfText(Buffer.from(await res.arrayBuffer())) : await res.text();
        checkFixtureFields(text);
        expect(text).toContain("FR-001 · VERIFIES · US-001");
        for (const line of diagrams[0].source.split("\n")) expect(text).toContain(line);
      }
      const edit = (title: string) => PATCH(new Request("http://localhost/edit", {method:"PATCH",body:JSON.stringify({title})}),
        {params:Promise.resolve({id, artifactId:req.id, kind:"requirements"})});
      for (const title of ["", "   "]) {
        expect((await edit(title)).status).toBe(400);
        expect(await tx.requirement.findUnique({where:{id:req.id}})).toEqual(req);
      }
      expect((await edit("Updated synthetic title")).status).toBe(200);
      expect((await tx.requirement.findUniqueOrThrow({where:{id:req.id}})).title).toBe("Updated synthetic title");
      throw rollback;
    }, {timeout:60000})).rejects.toBe(rollback);
    expect(await db.project.count({where:{id}})).toBe(0);
    expect(await db.user.count({where:{id:ownerId}})).toBe(0);
  } finally { await db.$disconnect(); }
}, 70000);
