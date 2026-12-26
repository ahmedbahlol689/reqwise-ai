import { PATCH as editProject, DELETE as deleteProject } from "../route";
import { POST as register } from "@/app/api/auth/register/route";
import { POST as createProject } from "../../route";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { expect, it, vi } from "vitest";
import { POST } from "./route";
import { PATCH } from "../artifacts/[kind]/[artifactId]/route";

let db: PrismaClient;
const owner = randomUUID();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({requireUser:async()=>({id:owner}),hashPassword:async()=>"qa-only",createSession:vi.fn()}));
vi.mock("@/lib/prisma", () => ({ get prisma() { return db; } }));

it.skipIf(process.env.REQWISE_DB_TEST !== "1")("serializes parallel saves and preserves edited artifacts in a fresh PostgreSQL schema", async () => {
  const admin = new PrismaClient();
  const schema = "reqwise_qa_" + randomUUID().replaceAll("-","");
  let createdSchema = false;
  vi.stubEnv("AI_PROVIDER","mock");
  try {
    // CREATE without IF NOT EXISTS guarantees teardown only targets this run's schema.
    await admin.$executeRawUnsafe('CREATE SCHEMA "' + schema + '"');
    createdSchema = true;
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set("schema",schema);
    db = new PrismaClient({datasourceUrl:url.toString()});
    execFileSync(process.execPath, [require.resolve("prisma/build/index.js"),"migrate","deploy"], {
      env:{...process.env,DATABASE_URL:url.toString(),DIRECT_URL:url.toString()},stdio:"pipe",
    });
    await db.user.create({data:{id:owner,name:"Tester",email:owner+"@example.invalid",passwordHash:"fixture"}});
    const email=randomUUID()+"@example.invalid";
    const registration=()=>register(new Request("http://localhost/api/auth/register",{method:"POST",
      body:JSON.stringify({name:"QA registration",email,password:"synthetic-password"})}));
    const registrations=await Promise.all([registration(),registration()]);
    expect(registrations.map(r=>r.status).sort()).toEqual([201,409]);
    expect(await registrations.find(r=>r.status===409)!.json()).toEqual({error:"An account with this email already exists."});
    expect((await registration()).status).toBe(409);
    expect(await db.user.count({where:{email}})).toBe(1);
    const key = randomUUID();
    async function create(intent: string, name = "Same name") {
      return createProject(new Request("http://localhost/api/projects",{method:"POST",
        headers:{"Idempotency-Key":intent},body:JSON.stringify({name,description:"A synthetic project creation intent."})}));
    }
    const pair = await Promise.all([create(key),create(key)]);
    expect(pair.map(r=>r.status).sort()).toEqual([200,201]);
    const ids = await Promise.all(pair.map(async r=>(await r.json()).project.id));
    expect(ids[0]).toBe(ids[1]);
    expect((await (await create(key)).json()).project.id).toBe(ids[0]);
    expect((await create(key,"Different payload")).status).toBe(409);
    expect((await create("invalid")).status).toBe(400);
    expect((await create(randomUUID())).status).toBe(201);
    expect(await db.project.count({where:{ownerId:owner,name:"Same name"}})).toBe(2);
    const project = await db.project.create({data:{ownerId:owner,name:"QA",description:"Synthetic service desk"}});
    const projectId = project.id;
    const params = {params:Promise.resolve({id:projectId})};
    const req = {projectId,type:"FUNCTIONAL" as const,category:"Service",description:"Track a synthetic service request."};
    await db.requirement.create({data:{...req,identifier:"FR-001",title:"Open ticket"}});
    async function generate(kind:string) {
      const response = await POST(new Request("http://localhost/generate",{method:"POST",body:JSON.stringify({kind})}),params);
      expect(response.status).toBe(200);
      return response.json() as Promise<{created:number;skippedDuplicates:number}>;
    }
    for (const kind of ["stories","use-cases"]) {
      const pair = await Promise.all([generate(kind),generate(kind)]);
      expect(pair.map(item=>item.created).sort()).toEqual([0,1]);
      expect(pair.map(item=>item.skippedDuplicates).sort()).toEqual([0,1]);
    }
    const story = await db.userStory.findFirstOrThrow({where:{projectId}});
    const scenario = await db.useCase.findFirstOrThrow({where:{projectId}});
    const edit = (body: object) => PATCH(new Request("http://localhost/edit",{method:"PATCH",body:JSON.stringify(body)}),
      {params:Promise.resolve({id:projectId,kind:"stories",artifactId:story.id})});
    expect((await edit({story:"Manually edited wording",expectedStory:story.story})).status).toBe(200);
    expect((await edit({story:"Stale edit",expectedStory:story.story})).status).toBe(409);
    const editedStory = await db.userStory.update({where:{id:story.id},data:{identifier:"US-010"}});
    const editedActor = await db.actor.update({where:{projectId_name:{projectId,name:"System"}},data:{responsibility:"Manually reviewed responsibility."}});
    for (const kind of ["stories","use-cases"]) expect(await generate(kind)).toMatchObject({created:0,skippedDuplicates:1});
    expect(await db.traceabilityLink.count({where:{projectId}})).toBe(2);
    await db.requirement.create({data:{...req,identifier:"FR-002",title:"Close ticket"}});
    for (const kind of ["stories","use-cases"]) expect(await generate(kind)).toMatchObject({created:1,skippedDuplicates:1});
    expect(await db.userStory.findUnique({where:{id:story.id}})).toEqual(editedStory);
    expect(await db.userStory.count({where:{projectId,identifier:"US-011"}})).toBe(1);
    expect(await db.useCase.findUnique({where:{id:scenario.id}})).toEqual(scenario);
    expect(await db.actor.findUnique({where:{id:editedActor.id}})).toEqual(editedActor);
    expect(await db.traceabilityLink.count({where:{projectId}})).toBe(4);
    expect((await (await edit({benefit:"I know the decision"})).json()).artifact.story).toBe("Manually edited wording");
    const structured = await db.userStory.findFirstOrThrow({where:{projectId,identifier:"US-011"}});
    const revised = await PATCH(new Request("http://localhost/edit",{method:"PATCH",body:JSON.stringify({role:"administrator",feature:"approve a ticket",benefit:"I can release the decision"})}),
      {params:Promise.resolve({id:projectId,kind:"stories",artifactId:structured.id})});
    expect((await revised.json()).artifact.story).toBe("As an administrator, I want to approve a ticket so that I can release the decision.");
    // The concurrency checks used the fixture user's eight generation slots.
    const nextWindow = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3_600_001);
    const quality = await generate("quality").finally(() => nextWindow.mockRestore());
    expect(quality.created).toBeGreaterThan(0);
    const run = await db.generation.findFirstOrThrow({where:{projectId,kind:"quality",status:"COMPLETED",qualityVersion:1}});
    const issues = await db.qualityIssue.findMany({where:{generationId:run.id},orderBy:{identifier:"asc"}});
    expect(issues).toHaveLength(quality.created);
    expect(issues.every(issue => issue.projectId === projectId && issue.requirementId)).toBe(true);
    const diagram = await db.diagram.create({data:{projectId,name:"Desk",source:"flowchart LR\n A --> B"}});
    const save = (source:string) => PATCH(new Request("http://localhost/edit",{method:"PATCH",body:JSON.stringify({source})}),
      {params:Promise.resolve({id:projectId,kind:"diagrams",artifactId:diagram.id})});
    expect((await save("flowchart LR\nA[")).status).toBe(400);
    expect(await db.diagram.findUnique({where:{id:diagram.id}})).toEqual(diagram);
    const valid = "flowchart LR\nA[Student] --> B[Help]";
    expect((await save(valid)).status).toBe(200);
    expect((await db.diagram.findUniqueOrThrow({where:{id:diagram.id}})).source).toBe(valid);
    const patchProject=(fields:object,paramsId=projectId)=>editProject(new Request("http://localhost/project",{method:"PATCH",body:JSON.stringify(fields)}),{params:Promise.resolve({id:paramsId})});
    const beforeLifecycle=await db.userStory.findUniqueOrThrow({where:{id:story.id}});
    const before=await db.traceabilityLink.findMany({where:{projectId},orderBy:{id:"asc"}});
    for(const status of ["ACTIVE","ARCHIVED","ACTIVE"]){
      expect((await patchProject({name:"Reviewed desk",status})).status).toBe(200);
      expect(await db.project.findUniqueOrThrow({where:{id:projectId}})).toMatchObject({name:"Reviewed desk",status});
      expect(await db.traceabilityLink.findMany({where:{projectId},orderBy:{id:"asc"}})).toEqual(before);
      expect(await db.userStory.findUnique({where:{id:story.id}})).toEqual(beforeLifecycle);
    }
    const foreign=await db.project.create({data:{ownerId:(await db.user.findUniqueOrThrow({where:{email}})).id,name:"Foreign",description:"Isolated test project"}});
    expect((await patchProject({status:"ARCHIVED"},foreign.id)).status).toBe(404);
    expect((await deleteProject(new Request("http://localhost/project",{method:"DELETE"}),{params:Promise.resolve({id:foreign.id})})).status).toBe(404);
  } finally {
    vi.unstubAllEnvs();
    await db?.$disconnect();
    try {
      if (createdSchema) await admin.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
    } finally { await admin.$disconnect(); }
  }
}, 90000);
