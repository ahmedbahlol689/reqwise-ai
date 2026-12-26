import { expect, it, vi } from "vitest";
import { checkFixtureFields, fixture, pdfText } from "./export-fixture.test-utils";
import { GET } from "./route";

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("@/lib/auth", () => ({ requireUser: async () => ({ id: "owner" }) }));
vi.mock("@/lib/load-specification", () => ({ loadSpecification: lookup }));

const base = { name: "Sample", description: "Overview", status: "ACTIVE", generations: [], requirements: [], userStories: [], useCases: [], qualityIssues: [], diagrams: [] };
async function exported(project: object, format: string) {
  lookup.mockResolvedValue(project);
  const response = await GET(new Request("http://localhost/export?format=" + format), { params: Promise.resolve({ id: "sample" }) });
  expect(response.status).toBe(200);
  if (format === "markdown") return response.text();
  return pdfText(Buffer.from(await response.arrayBuffer()));
}

it("preserves extractable Arabic phrases, punctuation, and bilingual identifiers", async () => {
  const text = await exported({ ...base, name: "خدمة الدعم", description: "Ticket FR-017\nمرحبا، بالعالم!\nرقم الطلب ١٢٣" }, "pdf");
  for (const phrase of ["خدمة الدعم", "FR-017", "مرحبا", "،", "بالعالم", "!", "رقم الطلب", "١٢٣"]) expect(text).toContain(phrase);
}, 60000);

it.each(["pdf","markdown"])("exports the specification fields in %s", async format => {
  const text = await exported(fixture, format);
  checkFixtureFields(text);
}, 60000);

it.each(["pdf","markdown"])("preserves valid and malformed Mermaid as source in %s", async format => {
  const invalid = "broken\n```\n<unclosed";
  const project = { ...base, diagrams: [...fixture.diagrams, {name:"Unfinished", type:"USE_CASE", source:invalid}] };
  const text = await exported(project,format);
  for (const diagram of project.diagrams) {
    expect(text).toContain(diagram.name);
    for (const line of diagram.source.split("\n")) expect(text).toContain(line);
  }
  if (format === "markdown") expect(text).toContain("````mermaid\n" + invalid + "\n````");
});

it("identifies the working Markdown edition and separates list labels from their items", async () => {
  const text=await exported(fixture,"markdown");
  expect(text).toMatch(/^# .+Requirements Specification/m);
  expect(text).toContain("Working specification (includes unapproved suggestions) · Prepared ");
  expect(text).toContain("## Functional requirements");
  expect(text).toContain("### FR-001: Open ticket");
  expect(text).toContain("Acceptance criteria:\n\n- Ticket is visible.");
});

it("keeps the closing advisory with preceding content in the bilingual release fixture",async()=>{
  const description="يسجّل الموظف نتيجة المراجعة ويتابع الطالب حالة الطلب في بوابة الدعم. Ticket FR-017 · رقم الطلب ١٢٣. ".repeat(3);
  const requirements=Array.from({length:12},(_,i)=>({...fixture.requirements[0],identifier:"FR-"+String(i+1).padStart(3,"0"),title:"مراجعة طلب الدعم",description,category:"Support",priority:"MEDIUM",isApproved:i%2===0,rationale:null,assumptions:[],acceptanceCriteria:[]}));
  lookup.mockResolvedValue({...base,status:"DRAFT",name:"خدمات الحرم الجامعي",description:"تتيح المنصة متابعة طلب الدعم من تقديمه إلى إغلاقه.",requirements});
  const res=await GET(new Request("http://localhost/export?format=pdf"),{params:Promise.resolve({id:"sample"})});
  expect(res.status).toBe(200);
  const pages=pdfText(Buffer.from(await res.arrayBuffer()),true).split("\f").filter(p=>p.trim());
  const last=pages.at(-1)!;
  expect(last).toContain("No diagram generated yet");
  expect(last).toContain("Human review and approval");
},60000);
