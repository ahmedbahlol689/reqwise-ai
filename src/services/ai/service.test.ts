import { randomUUID } from "node:crypto";
import { composeStory } from "@/lib/story-wording";
import { ApiError } from "@google/genai";
import { afterEach, expect, it, vi } from "vitest";
import { analyzeQuality, createUseCaseMermaid, generateRequirements, generateUseCases, generateUserStories } from "./service";

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@google/genai", async (importOriginal) => ({
  ...await importOriginal<typeof import("@google/genai")>(),
  GoogleGenAI: class { models = { generateContent }; },
}));

const project = {
  name: "private project", description: "private prompt", objectives: null, scope: null,
  targetUsers: null, domain: null, technologyPreferences: null,
};
const secret = randomUUID();

function qualityRequirements(count: number) {
  // Each fixture produces just the local missing-criteria finding.
  return Array.from({ length: count }, (_, index) => ({
    id: String(index), identifier: `FR-${index}`, type: "FUNCTIONAL" as const, priority: "HIGH" as const,
    title: "Review request", description: `Workflow ${index} shall record the time of each review.`, acceptanceCriteria: [],
  }));
}

it("marks mock drafts and grounds Gemini requests in the supplied scope", async () => {
  vi.stubEnv("AI_PROVIDER", "mock");
  const brief = { ...project, description: "Track telescope reservations.", scope: "Scheduling only." };
  const demo = await generateRequirements(brief);
  expect(demo.functional).toHaveLength(1);
  expect(demo.functional[0]).toMatchObject({ category: "Demo draft", description: "Brief excerpt: Track telescope reservations." });
  expect(demo.nonFunctional).toEqual([]);
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", secret);
  generateContent.mockResolvedValueOnce({ text: JSON.stringify(demo) });
  await generateRequirements(brief);
  const prompt = generateContent.mock.lastCall?.[0].contents;
  expect(prompt).toContain("Respect explicit exclusions");
  expect(prompt).toContain("Scheduling only.");
});

it("cancels the SDK transport on timeout and preserves the retry message", async () => {
  vi.useFakeTimers();
  try {
    vi.stubEnv("AI_PROVIDER","gemini");
    vi.stubEnv("GEMINI_API_KEY",secret);
    generateContent.mockImplementationOnce(({config}) => new Promise((_,reject) =>
      config.abortSignal.addEventListener("abort", () => reject(new Error("aborted")))));
    const result = expect(generateRequirements(project)).rejects.toThrow("The AI request timed out. Please try again.");
    const signal = generateContent.mock.lastCall?.[0].config.abortSignal;
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(30_000);
    await result;
    expect(signal.aborted).toBe(true);
  } finally { vi.useRealTimers(); }
});

function analyzeWithResponse(localCount: number, text: string) {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", secret);
  generateContent.mockResolvedValueOnce({ text });
  return analyzeQuality(project, qualityRequirements(localCount));
}

it.each(["The member shall receive a receipt for every approved request.",
  "يجب أن يحصل المستخدم على إيصال لكل طلب تمت الموافقة عليه."])(
  "groups eleven matching requirements and retains every identifier: %s", async description => {
    vi.stubEnv("AI_PROVIDER", "mock");
    const rows = qualityRequirements(11).map((r, i) => ({ ...r,
      description: i % 2 ? description : description.replace(" ", "   "), acceptanceCriteria: ["Receipt issued."],
    }));
    const { issues } = await analyzeQuality(project, rows);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ issueType: "Exact duplicate group", requirementIdentifier: rows[0].identifier,
      matchingIdentifiers: rows.map(r => r.identifier), explanation: expect.stringContaining("11 requirements") });
  },
);

it("distinguishes different endings, operators, types and acceptance criteria", async () => {
  vi.stubEnv("AI_PROVIDER", "mock");
  const prefix = "When the reviewer submits the decision after checking all required documents for the application, the system shall ";
  const base = { ...qualityRequirements(1)[0], description: prefix + "approve if score > 1.", acceptanceCriteria: ["Create a receipt."] };
  const rows = [base, { ...base, description: prefix + "reject the application." },
    { ...base, description: prefix + "approve if score < 1." }, { ...base, type: "NON_FUNCTIONAL" as const },
    { ...base, acceptanceCriteria: ["Create a signed receipt."] }].map((r, i) => ({ ...r, identifier: `R-${i}` }));
  expect((await analyzeQuality(project, rows)).issues).toEqual([]);
});

const aiFinding = {
  requirementIdentifier: "FR-0", issueType: "Ambiguity", severity: "HIGH",
  explanation: "The review deadline has two meanings.", whyItMatters: "Reviewers could miss the deadline.",
  suggestion: "Specify a deadline in elapsed hours.",
};

it("keeps review categories and validates all project requirement references", async () => {
  const issues = [
    { ...aiFinding, issueType: "Conflict", relatedIdentifiers: ["FR-1"], evidence: "Same deadline has incompatible limits." },
    { ...aiFinding, issueType: "Inconsistency" },
    { ...aiFinding, issueType: "Out of scope" },
    { ...aiFinding, issueType: "Duplicate" },
  ];
  const result = await analyzeWithResponse(2, JSON.stringify({ issues }));
  expect(result.issues.slice(-4).map(i => i.issueType)).toEqual(["Potential conflict", "Needs clarification", "Out of scope", "Possible near-duplicate"]);
  expect(result.issues.at(-4)?.relatedIdentifiers).toEqual(["FR-0", "FR-1"]);
  await expect(analyzeWithResponse(2, JSON.stringify({ issues: [{ ...aiFinding, relatedIdentifiers: ["FR-999"] }] }))).rejects.toThrow("did not identify");
});

it.each([2, 3])("fits 58 local findings and the highest-priority additions from %i AI findings", async (count) => {
  const critical = { ...aiFinding, severity: "CRITICAL", explanation: "Two mandatory deadlines conflict." };
  const low = { ...aiFinding, severity: "LOW", explanation: "The display format is unspecified." };
  const issues = count === 2 ? [aiFinding, critical] : [low, aiFinding, critical];
  const result = await analyzeWithResponse(58, JSON.stringify({ issues }));
  expect(generateContent.mock.lastCall?.[0].contents).toContain("at most 2 additional findings");
  expect(result.issues).toHaveLength(60);
  expect(result.issues.filter(issue => issue.issueType === "Missing measurable criteria")).toHaveLength(58);
  expect(result.issues).toEqual(expect.arrayContaining([aiFinding, critical]));
});

it("validates and ranks even an AI response larger than the final report limit", async () => {
  const issues = Array.from({ length: 60 }, (_, i) => ({
    ...aiFinding, severity: "LOW", explanation: `Distinct observation number ${i}.`,
  }));
  const critical = { ...aiFinding, severity: "CRITICAL" };
  const result = await analyzeWithResponse(1, JSON.stringify({ issues: [...issues, critical] }));
  expect(result.issues).toHaveLength(60);
  expect(result.issues[0]).toEqual(critical);
});

it.each([60, 61])("handles %i local findings without calling Gemini at zero capacity", async (count) => {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", secret);
  const calls = generateContent.mock.calls.length;
  expect((await analyzeQuality(project, qualityRequirements(count))).issues).toHaveLength(60);
  expect(generateContent).toHaveBeenCalledTimes(calls);
});

it("merges duplicate reports while keeping distinct findings for the same requirement", async () => {
  const requirements = qualityRequirements(1);
  vi.stubEnv("AI_PROVIDER", "mock");
  const [local] = (await analyzeQuality(project, requirements)).issues;
  const issues = [{ ...local, explanation: local.explanation.toUpperCase() }, aiFinding, aiFinding,
    { ...aiFinding, explanation: "The scope of review is unspecified." }];
  expect((await analyzeWithResponse(1, JSON.stringify({ issues }))).issues).toEqual([local, aiFinding, issues[3]]);
});

it.each(["{", '{"issues":{}}', JSON.stringify({ issues: [aiFinding, { severity: "UNKNOWN" }] })])(
  "rejects invalid AI output before merging", async text => {
    await expect(analyzeWithResponse(58, text)).rejects.toThrow("The AI response did not match the expected structure.");
  },
);

it("draws one boundary and links only the distinct participants saved on each use case", () => {
  const diagram = createUseCaseMermaid({ name: "Portal" }, [
    { name: "Submit request", primaryActor: "Student", secondaryActors: [] },
    { name: "Manage ticket", primaryActor: " Support  Staff ", secondaryActors: ["support staff", "Supervisor"] },
    { name: "Review ticket", primaryActor: "Supervisor", secondaryActors: ["SUPPORT\tSTAFF", " ", null] },
  ]);
  expect(diagram.split("\n").map(line => line.trim())).toEqual([
    "flowchart LR", 'subgraph System["Portal"]',
    'case0(["Submit request"])', 'case1(["Manage ticket"])', 'case2(["Review ticket"])', "end",
    'actor0["Student"]', 'actor1["Support Staff"]', 'actor2["Supervisor"]',
    "actor0 --- case0", "actor1 --- case1", "actor2 --- case1", "actor2 --- case2", "actor1 --- case2",
  ]);
});

it("adds no actors or associations when there are no participants", () => {
  for (const cases of [[], [{ name: "Review", primaryActor: "", secondaryActors: null }]]) {
    expect(createUseCaseMermaid(project, cases)).not.toMatch(/actor\d| --- /);
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function checkFailure(error: Error, expected: Record<string, string | number>) {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", secret);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  generateContent.mockRejectedValueOnce(error);
  await expect(generateRequirements(project)).rejects.toMatchObject({
    status: 502, message: "The AI service is temporarily unavailable. Please retry shortly.",
  });
  expect(log.mock.calls).toEqual([["Gemini generation failed", expected]]);
}

it("logs only recognized SDK metadata from a Google error envelope", async () => {
  const message = JSON.stringify({ error: {
    status: "PERMISSION_DENIED", message: project.description,
    details: [{ reason: "API_KEY_SERVICE_BLOCKED", metadata: { authorization: secret } }],
  } });
  await checkFailure(new ApiError({ status: 403, message }), {
    errorClass: "ApiError", httpStatus: 403, googleStatus: "PERMISSION_DENIED", googleReason: "API_KEY_SERVICE_BLOCKED",
  });
});

it("omits unrecognized values even in diagnostic fields", async () => {
  const message = JSON.stringify({ error: { status: secret, details: [{ reason: secret }] } });
  await checkFailure(new ApiError({ status: 400, message }), { errorClass: "ApiError", httpStatus: 400 });
});

it("handles a non-JSON SDK message without logging its contents", async () => {
  await checkFailure(new ApiError({ status: 503, message: secret }), { errorClass: "ApiError", httpStatus: 503 });
});

it("extracts a known network code without logging the cause, stack, or exception name", async () => {
  const error = new TypeError(project.description, { cause: { code: "ECONNRESET", authorization: secret } });
  error.name = secret;
  await checkFailure(error, { errorClass: "TypeError", networkCauseCode: "ECONNRESET" });
});

const useCase = {
  name: "Reserve equipment", primaryActor: "Member", secondaryActors: [],
  description: "The member reserves an item.", mainFlow: ["Select the item.", "Confirm the reservation."],
  preconditions: ["Available", "Signed in"], postconditions: ["Reserved", "Confirmed"],
  alternativeFlows: [], exceptionFlows: [], relatedRequirementIds: [],
};

function generateFromResponse(text: string) {
  vi.stubEnv("AI_PROVIDER", "gemini");
  vi.stubEnv("GEMINI_API_KEY", secret);
  generateContent.mockResolvedValueOnce({ text });
  return generateUseCases(project, []);
}

it("normalizes each use case independently and preserves valid and empty arrays", async () => {
  const empty = { ...useCase, preconditions: [], postconditions: [] };
  const input = { actors: [], useCases: [
    { ...useCase, preconditions: "Available", postconditions: "Reserved" }, useCase, empty,
  ] };
  await expect(generateFromResponse(JSON.stringify(input))).resolves.toEqual({
    actors: [], useCases: [{ ...useCase, preconditions: ["Available"], postconditions: ["Reserved"] }, useCase, empty],
  });
});

it.each([
  ["null preconditions", { preconditions: null }],
  ["numeric postconditions", { postconditions: 1 }],
  ["mixed condition array", { preconditions: ["Available", false] }],
  ["oversized condition string", { postconditions: "x".repeat(501) }],
  ["scalar main flow", { mainFlow: "Select the item." }],
])("rejects %s", async (_, overrides) => {
  const text = JSON.stringify({ actors: [], useCases: [{ ...useCase, ...overrides }] });
  await expect(generateFromResponse(text)).rejects.toThrow("The AI response did not match the expected structure.");
});

it.each(["{", '{"actors":[],"useCases":{}}', '{"actors":[],"useCases":[null]}'])(
  "rejects malformed use-case response %s", async (text) => {
    await expect(generateFromResponse(text)).rejects.toThrow("The AI response did not match the expected structure.");
  },
);

it("composes mock combined-audience and Gemini bare-verb output as readable sentences", async () => {
  vi.stubEnv("AI_PROVIDER","mock");
  const mock = await generateUserStories({...project,targetUsers:"Students and support staff"},qualityRequirements(1));
  expect(composeStory(mock.stories[0])).toBe("As a student or a support staff member, I want to complete the “Review request” workflow so that I can make informed progress without losing track of important work.");
  vi.stubEnv("AI_PROVIDER","gemini");
  vi.stubEnv("GEMINI_API_KEY",secret);
  generateContent.mockResolvedValueOnce({text:JSON.stringify({stories:[{...mock.stories[0],role:"administrator",feature:"approve a reservation",benefit:"I can confirm the booking"}]})});
  const gemini = await generateUserStories(project,qualityRequirements(1));
  expect(composeStory(gemini.stories[0])).toBe("As an administrator, I want to approve a reservation so that I can confirm the booking.");
  expect(generateContent.mock.lastCall?.[0].contents).toContain("Choose one evidenced persona");
});

it.each(["ar","en"] as const)("passes %s to every Gemini prompt and preserves technical references",async language=>{
  vi.stubEnv("AI_PROVIDER","mock");
  const reqs=qualityRequirements(1);
  const outputs=[await generateRequirements(project,language),await generateUserStories(project,reqs,language),await generateUseCases(project,reqs,language),{issues:[]}];
  const original=JSON.stringify(reqs);
  vi.stubEnv("AI_PROVIDER","gemini");vi.stubEnv("GEMINI_API_KEY",secret);
  for(const output of outputs)generateContent.mockResolvedValueOnce({text:JSON.stringify(output)});
  await generateRequirements(project,language);
  const story=await generateUserStories(project,reqs,language);
  const useCases=await generateUseCases(project,reqs,language);
  const quality=await analyzeQuality(project,reqs,language);
  for(const [req] of generateContent.mock.calls.slice(-4))expect(req.contents).toContain("Write all generated prose in "+(language==="ar"?"Arabic":"English"));
  expect(story.stories[0].relatedRequirementIds).toEqual([reqs[0].id]);
  expect(useCases.useCases[0].relatedRequirementIds).toEqual([reqs[0].id]);
  expect(quality.issues[0].requirementIdentifier).toBe(reqs[0].identifier);
  expect(quality.issues[0].explanation).toBe(language==="ar"?"لا توجد معايير قبول لهذا المتطلب.":"The requirement has no acceptance criteria.");
  expect(JSON.stringify(reqs)).toBe(original);
});
