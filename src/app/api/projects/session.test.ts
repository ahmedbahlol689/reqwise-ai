import { beforeEach, expect, it, vi } from "vitest";
import { GET as list, POST as create } from "./route";
import * as project from "./[id]/route";
import * as artifacts from "./[id]/artifacts/[kind]/[artifactId]/route";
import { POST as generate } from "./[id]/generate/route";
import { POST as approve } from "./[id]/reviews/route";
import { GET as download } from "./[id]/export/route";
import { requireUser } from "@/lib/auth";

const cookie=vi.hoisted(()=>vi.fn());
vi.mock("server-only",()=>({}));
vi.mock("next/headers",()=>({cookies:async()=>({get:cookie})}));
vi.mock("next/navigation",()=>({redirect:()=>{throw new Error("page redirect");}}));
beforeEach(()=>cookie.mockClear());
it.each([undefined,{value:"invalid-session"}])("returns JSON 401 before any protected action for unavailable sessions",async token=>{
  cookie.mockReturnValue(token);
  const ctx={params:Promise.resolve({id:"fixture",kind:"stories",artifactId:"fixture-story"})};
  for(const action of [list,create,project.GET,project.PATCH,project.DELETE,artifacts.PATCH,artifacts.DELETE,generate,approve,download]){
    const response=await action(new Request("http://localhost/api/projects"),ctx);
    expect(response.status).toBe(401);
    expect(response.headers.get("location")).toBeNull();
    expect(await response.json()).toMatchObject({code:"SESSION_EXPIRED"});
  }
  await expect(requireUser()).rejects.toThrow("page redirect");
});
