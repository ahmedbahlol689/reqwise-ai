import { describe, expect, it } from "vitest";
import { projectSchema, requirementsOutputSchema, userStoriesOutputSchema } from "@/lib/validation";

describe("project input validation", () => {
  it("accepts a bounded project brief", () => {
    expect(projectSchema.safeParse({ name:"Campus portal", description:"A portal lets students submit and monitor university support requests." }).success).toBe(true);
  });
  it("rejects an underspecified project description", () => {
    expect(projectSchema.safeParse({ name:"X", description:"too short" }).success).toBe(false);
  });
});

describe("AI response contracts", () => {
  it("rejects a requirement without verification criteria", () => {
    expect(requirementsOutputSchema.safeParse({ functional:[{ title:"Save record",description:"The system shall save a complete record for an authorized user.",priority:"HIGH",category:"Data",acceptanceCriteria:[],assumptions:[] }], nonFunctional:[], assumptions:[] }).success).toBe(false);
  });
  it("requires user stories to map valid fields", () => {
    expect(userStoriesOutputSchema.safeParse({ stories:[{ role:"Student",feature:"submit a request",benefit:"get support",priority:"HIGH",acceptanceCriteria:["The student receives a reference number."],relatedRequirementIds:["requirement-id"] }] }).success).toBe(true);
  });
});
