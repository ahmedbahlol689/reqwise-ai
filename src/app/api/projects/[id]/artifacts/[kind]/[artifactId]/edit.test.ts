import { beforeEach, expect, it, vi } from "vitest";
import { PATCH } from "./route";
const { update } = vi.hoisted(() => ({ update: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({id:"owner"}) }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  project: {findFirst: async () => ({id:"project"})},
  requirement: { findFirst: async () => ({id:"requirement", title:"Original"}), update },
} }));
beforeEach(() => update.mockReset());
function patch(body: object) {
  return PATCH(new Request("http://localhost/edit", {method:"PATCH",body:JSON.stringify(body)}),
    {params:Promise.resolve({id:"project",kind:"requirements",artifactId:"requirement"})});
}
it.each(["", " \t\n ", null, 7])("rejects invalid titles before writing (%j)", async title => {
  expect((await patch({ title, description:"Another change" })).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});
it.each([{title:"Valid edited title"}, {isApproved:true}])("accepts valid partial edits", async data => {
  update.mockResolvedValue({id:"requirement", ...data});
  expect((await patch(data)).status).toBe(200);
  expect(update).toHaveBeenCalledWith({where:{id:"requirement"},data});
});
