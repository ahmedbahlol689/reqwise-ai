import { afterEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { generateRequirements } from "@/services/ai/service";

const { project, baseline, insert, lock, lookup } = vi.hoisted(() => ({
  project: { id: "project", name: "Desk", description: "Handle service requests", objectives: null, scope: null,
    targetUsers: null, domain: null, technologyPreferences: null, requirements: [] },
  baseline: vi.fn(), insert: vi.fn(), lock: vi.fn(), lookup: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ id: "tester" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  project: { findFirst: lookup }, generation: { create: async () => ({ id: "gen" }), update: vi.fn() },
  $transaction: (run: (db: unknown) => unknown) => run({ $queryRaw: lock, requirement: { findMany: baseline, createMany: insert } }),
} }));
afterEach(() => vi.unstubAllEnvs());

it("preserves the baseline, inserts distinct obligations, then skips the repeated demo proposal", async () => {
  vi.stubEnv("AI_PROVIDER", "mock");
  lookup.mockResolvedValue(project);
  const output = await generateRequirements(project);
  const original = [
    { ...output.functional[0], title: "Existing record", identifier: "FR-009", type: "FUNCTIONAL", isApproved: true },
    { ...output.functional[0], identifier: "FR-010", type: "FUNCTIONAL", acceptanceCriteria: ["Require a signature."] },
  ];
  const snapshot = structuredClone(original);
  const rows = [...original];
  baseline.mockImplementation(async () => rows);
  insert.mockImplementation(async ({ data }) => { rows.push(...data); return { count: data.length }; });
  async function generate() {
    const request = new Request("http://localhost/generate", { method: "POST", body: JSON.stringify({ kind: "requirements" }) });
    const response = await POST(request, { params: Promise.resolve({ id: project.id }) });
    expect(response.status).toBe(200);
    return response.json();
  }
  expect(await generate()).toMatchObject({ created: 1, skippedDuplicates: 0 });
  expect(await generate()).toMatchObject({ created: 0, skippedDuplicates: 1 });
  expect(lookup).toHaveBeenCalledWith({where:{id:project.id,ownerId:"tester"},include:{requirements:false}});
  expect(baseline).toHaveBeenCalledTimes(2);
  expect(lock).toHaveBeenCalledTimes(2);
  expect(insert).toHaveBeenCalledTimes(1);
  expect(rows).toHaveLength(3);
  expect(rows.slice(0, 2)).toEqual(snapshot);
  expect(rows[2].identifier).toBe("FR-011");
});
