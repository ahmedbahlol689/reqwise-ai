import { expect, it, vi, beforeEach } from "vitest";
import { PATCH } from "@/app/api/projects/[id]/artifacts/[kind]/[artifactId]/route";
import { refresh } from "next/cache";
import { saveArtifact } from "./save-artifact";

vi.mock("@/app/api/projects/[id]/artifacts/[kind]/[artifactId]/route", () => ({PATCH: vi.fn()}));
vi.mock("next/cache", () => ({refresh: vi.fn()}));
beforeEach(() => vi.clearAllMocks());

it("includes the fresh workspace in the authenticated save response", async () => {
  vi.mocked(PATCH).mockResolvedValue(Response.json({artifact:{id:"row"}}) as Awaited<ReturnType<typeof PATCH>>);
  expect(await saveArtifact("project","stories","row",{story:"Saved",expectedStory:"Before"})).toEqual({saved:true});
  const [request,context] = vi.mocked(PATCH).mock.calls[0];
  expect(await request.json()).toEqual({story:"Saved",expectedStory:"Before"});
  expect(await context.params).toEqual({id:"project",kind:"stories",artifactId:"row"});
  expect(refresh).toHaveBeenCalledTimes(1);
});

it.each([[401,{}],[409,{error:"The story changed. Refresh before editing."}],[200,{artifact:{id:"wrong"}}]])(
  "does not refresh or announce success for an invalid save (%i)",async(status,body)=>{
    vi.mocked(PATCH).mockResolvedValue(Response.json(body,{status}) as Awaited<ReturnType<typeof PATCH>>);
    expect((await saveArtifact("project","stories","row",{})).error).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });
