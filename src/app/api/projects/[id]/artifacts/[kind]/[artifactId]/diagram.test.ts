import { expect, it, vi } from "vitest";
import { PATCH } from "./route";
const original = "flowchart LR\n A[Student] --> B[Submit]";
const { update } = vi.hoisted(() => ({ update: vi.fn(async ({data}) => data) }));
vi.mock("@/lib/auth", () => ({requireUser: async () => ({id:"owner"})}));
vi.mock("@/lib/prisma", () => ({prisma:{project:{findFirst:async()=>({id:"p"})},
  diagram:{findFirst:async()=>({id:"d",source:original}),update}}}));
async function save(source: unknown) {
  update.mockClear();
  return PATCH(new Request("http://localhost/edit",{method:"PATCH",body:JSON.stringify({source})}),
    {params:Promise.resolve({id:"p",kind:"diagrams",artifactId:"d"})});
}
it.each(["", "  ", null, "unknown diagram", "flowchart LR\n A[unfinished", "flowchart LR\n A --> B\n C["])("rejects invalid diagram edits before writing (case %#)", async source => {
  expect((await save(source)).status).toBe(400);
  expect(update).not.toHaveBeenCalled();
});
it.each([original, "flowchart TD\n subgraph Portal\n UC1([\"طلب الدعم\"])\n end\n Student --> UC1", "sequenceDiagram\n Student->>Portal: Submit request"])("saves valid Mermaid source verbatim (case %#)", async source => {
  expect((await save(source)).status).toBe(200);
  expect(update).toHaveBeenCalledWith({where:{id:"d"},data:{source}});
});
