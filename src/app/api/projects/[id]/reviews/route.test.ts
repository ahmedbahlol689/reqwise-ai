import { pdfText } from "../export/export-fixture.test-utils";
import { reviewOptions } from "@/lib/specification-review";
import { beforeEach, expect, it, vi } from "vitest";
import { reviewVersion } from "@/lib/review-version";
import type { LoadedProject } from "@/lib/load-specification";
import { POST } from "./route";
import { GET } from "../export/route";

const { load, save, read, user } = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn(), read: vi.fn(), user: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireUser: user }));
vi.mock("@/lib/load-specification", () => ({ loadSpecification: load }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  $transaction: (fn: (db: unknown) => unknown) => fn({ specificationReview: { create: save } }),
  specificationReview: { findFirst: read },
} }));
const id = "11111111-1111-4111-8111-111111111111";
const base = { type:"FUNCTIONAL", title:"Send receipt", description:"Send a signed receipt.", acceptanceCriteria:["A receipt is sent."] };
const story = { role:"student", feature:"to register", benefit:"so that I can attend", story:"As a student, I want to register so that so that I can attend." };
const source = { name:"Test", description:"Review test project", requirements:["FR-1","FR-2"].map(identifier=>({...base,identifier})),
  userStories:[{ ...story, identifier:"US-1" },{...story,identifier:"US-2",story:"A manual edit."}],
  qualityIssues:[{identifier:"QI-1",issueType:"Exact duplicate group", evidence:'["FR-1","FR-2"]',explanation:"Matching content",suggestion:"Review",severity:"MEDIUM"}],
  useCases:[],diagrams:[] } as unknown as LoadedProject;
const selection = { included:["FR-1","FR-2"], merged:["FR-1"], corrected:["US-1"] };
const params = Promise.resolve({id});
function approve(body: unknown) {
  return POST(new Request("http://localhost/reviews",{method:"POST",body:JSON.stringify(body)}),{params});
}
beforeEach(()=>{vi.clearAllMocks();user.mockResolvedValue({id:"owner"});load.mockResolvedValue(source);save.mockResolvedValue({id});});

it("requires explicit approval, rejects stale selections and excludes manual story edits",async()=>{
  expect((await approve({version:reviewVersion(source),selection})).status).toBe(400);
  expect((await approve({version:"a".repeat(64),approved:true,selection})).status).toBe(409);
  expect((await approve({version:reviewVersion(source),approved:true,selection:{...selection,corrected:["US-2"]}})).status).toBe(400);
  load.mockResolvedValue(null);
  expect((await approve({version:reviewVersion(source),approved:true,selection})).status).toBe(404);
  expect(save).not.toHaveBeenCalled();
});

it("saves original content, reviewer and decisions and exports the frozen edition",async()=>{
  const original = structuredClone(source);
  expect((await approve({version:reviewVersion(source),approved:true,selection})).status).toBe(201);
  const {data} = save.mock.calls[0][0];
  expect(data.source).toEqual(original);
  expect(data.decisions).toEqual(selection);
  expect(data.reviewerId).toBe("owner");
  expect(data.edition.requirements).toHaveLength(1);
  expect(data.edition.userStories[0].story).toBe("As a student, I want to register so that I can attend.");
  expect(data.edition.userStories[1].story).toBe("A manual edit.");
  expect(source).toEqual(original);
  read.mockResolvedValue({ ...data, createdAt: new Date() });
  for (const format of ["markdown","pdf"]) {
    const res=await GET(new Request(`http://localhost/export?review=${id}&format=${format}`),{params});
    expect(res.status).toBe(200);
    if (format==="markdown") {
      const text=await res.text();
      expect(text).not.toContain("Affected requirements: FR-1, FR-2.");
      expect(text).not.toContain("### FR-2:");
      expect(text).not.toContain("so that so that");
    } else expect(Buffer.from(await res.arrayBuffer()).subarray(0,5).toString()).toBe("%PDF-");
  }
  expect(read).toHaveBeenCalledWith(expect.objectContaining({where:{id,projectId:id,project:{ownerId:"owner"}}}));
});

it("identifies independent wording for review and exports its frozen sentence and reference clauses", async () => {
  expect(reviewOptions(source).overrides).toEqual([{identifier:"US-2",story:"A manual edit."}]);
  await approve({version:reviewVersion(source),approved:true,selection});
  read.mockResolvedValue({...save.mock.calls[0][0].data,createdAt:new Date()});
  const working = structuredClone(source);
  working.userStories[1].story = "A later manual edit.";
  load.mockResolvedValue(working);
  for (const reviewed of [true,false]) {
    for (const format of ["pdf","markdown"]) {
      const response = await GET(new Request("http://localhost/export?format="+format+(reviewed?"&review="+id:"")),{params});
      expect(response.status).toBe(200);
      const text = format === "pdf" ? pdfText(Buffer.from(await response.arrayBuffer())) : await response.text();
      expect(text).toContain(reviewed ? "A manual edit." : "A later manual edit.");
      expect(text).toContain("Wording override: the saved sentence is authoritative.");
      expect(text).toContain("Feature: to register");
    }
  }
});

it("keeps only edition-local dependencies in new and historical PDF and Markdown exports", async () => {
  const first="20000000-0000-4000-8000-000000000001";
  const second="20000000-0000-4000-8000-000000000002";
  const requirements=source.requirements.map((r,i)=>({...r,id:i===0?first:second}));
  const userStories=source.userStories.map((s,i)=>({...s,id:"story-"+i}));
  const useCases=[{id:"case-0",identifier:"UC-1",name:"Track request"}];
  const traceabilityLinks=[first,second].flatMap(requirementId=>[
    {requirementId,userStoryId:"story-0",useCaseId:null,relation:"VERIFIES"},
    {requirementId,userStoryId:null,useCaseId:"case-0",relation:"IMPLEMENTS"}]);
  const fixture={...source,requirements,userStories,useCases,traceabilityLinks,
    qualityIssues:[{...source.qualityIssues[0],requirementId:second}] } as unknown as LoadedProject;
  const original=structuredClone(fixture);
  load.mockResolvedValue(fixture);
  const result=await approve({version:reviewVersion(fixture),approved:true,selection});
  expect(result.status).toBe(201);
  const {data}=save.mock.calls[0][0];
  expect(data.edition.traceabilityLinks).toEqual(traceabilityLinks.slice(0,2));
  expect(data.source).toEqual(original);
  expect(fixture).toEqual(original);
  // Previously saved editions can still contain all of the original dependencies.
  read.mockResolvedValue({...data,edition:{...data.edition,traceabilityLinks,qualityIssues:fixture.qualityIssues},createdAt:new Date()});
  for(const format of ["pdf","markdown"]) {
    const res=await GET(new Request(`http://localhost/export?review=${id}&format=${format}`),{params});
    expect(res.status).toBe(200);
    const text=format==="pdf"?pdfText(Buffer.from(await res.arrayBuffer())):await res.text();
    expect(text).toContain("FR-1 · VERIFIES · US-1");
    expect(text).toContain("FR-1 · IMPLEMENTS · UC-1");
    expect(text).not.toContain(second);
    expect(text).not.toContain("FR-2");
  }
});
