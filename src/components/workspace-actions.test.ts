// @vitest-environment jsdom
import { jsx } from "react/jsx-runtime";
import { createElement } from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { Preferences } from "./preferences";
import { WorkspaceClient, type WorkspaceProject } from "./workspace-client";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const saveArtifact = vi.hoisted(() => vi.fn());
vi.mock("@/app/(workspace)/app/projects/[id]/save-artifact", () => ({saveArtifact}));
const base: WorkspaceProject = {id:"project",name:"Desk",status:"ACTIVE",description:"Synthetic project",targetUsers:null,domain:null,
  requirements:[],actors:[],diagrams:[],qualityIssues:[],userStories:[],useCases:[],traceabilityLinks:[]};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it.each([["User stories","Generate stories"],["Use cases","Generate use cases"],["Requirements","Generate requirements"],["UML diagram","Generate diagram"],["Quality analysis","Run analysis"]])("guards both %s controls during one request and permits retry", async (tab, action) => {
  let release!: (value: Response) => void;
  const fetch = vi.fn(() => new Promise<Response>(resolve => { release = resolve; }));
  vi.stubGlobal("fetch",fetch);
  const ui = render(createElement(WorkspaceClient,{project:base}));
  fireEvent.click(ui.getByRole("button",{name:tab}));
  const buttons = ui.getAllByRole("button",{name:action}) as HTMLButtonElement[];
  expect(buttons).toHaveLength(2);
  act(() => { buttons[1].click(); buttons[0].click(); buttons[1].click(); });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(ui.getByRole("status").textContent).toBe(tab==="Quality analysis"?"Analyzing…":"Generating…");
  expect(buttons.every(button => button.disabled)).toBe(true);
  await act(async () => release(Response.json({error:"retry"},{status:500})));
  expect(buttons.every(button => !button.disabled)).toBe(true);
  fireEvent.click(buttons[0]);
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => release(Response.json({ok:true,created:0,skippedDuplicates:1,mode:"gemini"})));
  expect(ui.getByText(/Skipped duplicates.*1/)).toBeTruthy();
});

it("names all 75 requirement delete controls and supports keyboard cancellation and confirmation", async () => {
  const requirements = Array.from({length:75},(_,i)=>({id:"row-"+i,identifier:"FR-"+(i+1),title:"Record ticket "+i,
    description:"Synthetic requirement",category:"Support",priority:"HIGH",type:"FUNCTIONAL" as const,isApproved:false,
    acceptanceCriteria:[],assumptions:[]}));
  const ui = render(createElement(WorkspaceClient,{project:{...base,requirements}}));
  const buttons = ui.getAllByRole("button",{name:/^Delete requirement /});
  expect(buttons.map(button=>button.getAttribute("aria-label"))).toEqual(requirements.map(r=>"Delete requirement "+r.identifier+" · "+r.title));
  const keyboard = userEvent.setup();
  const fetch = vi.fn(async()=>Response.json({ok:true}));
  vi.stubGlobal("fetch",fetch);
  const confirm = vi.spyOn(window,"confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  ui.getAllByRole("button",{name:"Edit"})[0].focus();
  await keyboard.tab();
  expect(document.activeElement).toBe(buttons[0]);
  await keyboard.keyboard("{Enter}");
  expect(confirm.mock.calls[0][0]).toContain("FR-1 · Record ticket 0");
  expect(fetch).not.toHaveBeenCalled();
  await keyboard.keyboard(" ");
  expect(fetch).toHaveBeenCalledWith("/api/projects/project/artifacts/requirements/row-0",{method:"DELETE"});
});

it("holds edit controls through the save and reports conflicts without success", async () => {
  const story = {id:"s", identifier:"US-001", story:"Initial sentence", role:"student", feature:"submit", benefit:"get help", priority:"HIGH", acceptanceCriteria:[]};
  const ui = render(createElement(WorkspaceClient,{project:{...base,userStories:[story]}}));
  fireEvent.click(ui.getByRole("button",{name:"User stories"}));
  const edit = ui.getByRole("button",{name:"Edit"}) as HTMLButtonElement;
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal:{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}},
    close:{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}},
  });
  let release!: (value:object) => void;
  saveArtifact.mockImplementationOnce(() => new Promise(resolve => {release = resolve}));
  await act(async()=>edit.click());
  const wording=ui.getByRole("textbox",{name:/Story wording/});
  fireEvent.change(wording,{target:{value:"Edited sentence"}});
  const save=ui.getByRole("button",{name:"Save"});
  await act(async()=>{save.click();save.click();});
  expect(edit.disabled).toBe(true);
  expect(ui.getByRole("status").textContent).toBe("Saving…");
  expect((save as HTMLButtonElement).disabled).toBe(true);
  expect(saveArtifact).toHaveBeenCalledTimes(1);
  expect(saveArtifact).toHaveBeenCalledWith("project","stories","s",{story:"Edited sentence",expectedStory:"Initial sentence"});
  await act(async()=>release({error:"The story changed. Refresh before editing."}));
  expect(edit.disabled).toBe(false);
  expect(ui.getByText("The story changed. Refresh before editing.")).toBeTruthy();
  expect((wording as HTMLTextAreaElement).value).toBe("Edited sentence");
  expect(ui.getByRole("status").textContent).toBe("");
});

it.each(["en","ar"] as const)("announces each action result in a stable region in %s", async language => {
  const ui = render(jsx(Preferences,{language,theme:"light",children:createElement(WorkspaceClient,{project:base})}));
  const ok = language === "en" ? "Generated items: 1" : "عدد العناصر المولّدة: 1";
  const failure = language === "en" ? "That action could not be completed." : "تعذّر إكمال الإجراء.";
  const action = ui.getAllByRole("button",{name:language === "en" ? "Generate requirements" : "توليد المتطلبات"})[0];
  const status = ui.getByRole("status");
  const alert = ui.getByRole("alert");
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(Response.json({ok:true,created:1,mode:"gemini"})).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json({error:"The AI service is temporarily unavailable. Please retry shortly."},{status:502})));
  action.focus();
  await act(async()=>fireEvent.click(action));
  expect(status.textContent).toBe(ok);
  expect(alert.textContent).toBe("");
  expect(ui.getAllByText(ok)).toHaveLength(1);
  await act(async()=>fireEvent.click(action));
  expect(ui.getByRole("alert")).toBe(alert);
  expect(ui.getByRole("status")).toBe(status);
  expect(alert.textContent).toBe(failure);
  expect(status.textContent).toBe("");
  expect(document.activeElement).toBe(action);
  await act(async()=>fireEvent.click(action));
  expect(alert.textContent).toBe(language === "en" ? "The AI service is temporarily unavailable. Please retry shortly." : "خدمة الذكاء الاصطناعي غير متاحة مؤقتاً. أعد المحاولة بعد قليل.");
});

it.each([
  ["expired session",Response.json({code:"SESSION_EXPIRED"},{status:401}),"انتهت صلاحية جلستك. سجّل الدخول مرة أخرى."],
  ["login HTML",new Response("<html>Login</html>",{headers:{"Content-Type":"text/html"}}),"تعذّر إكمال الإجراء."],
  ["invalid JSON",new Response("{",{headers:{"Content-Type":"application/json"}}),"تعذّر إكمال الإجراء."],
  ["missing fields",Response.json({ok:true}),"تعذّر إكمال الإجراء."],
  ["invalid count",Response.json({ok:true,created:-1,mode:"mock"}),"تعذّر إكمال الإجراء."],
] as const)("rejects %s without announcing a successful generation",async (_case,response,message)=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(response));
  const ui=render(jsx(Preferences,{language:"ar",theme:"light",children:createElement(WorkspaceClient,{project:base})}));
  const action=ui.getAllByRole("button",{name:"توليد المتطلبات"})[0];
  await act(async()=>fireEvent.click(action));
  expect(ui.getByRole("alert").textContent).toBe(message);
  expect(ui.getByRole("status").textContent).toBe("");
  expect((action as HTMLButtonElement).disabled).toBe(false);
});

it("submits one deletion, releases controls on error, and allows an intentional retry", async()=>{
  const req={id:"r",identifier:"FR-001",title:"First",description:"",priority:"HIGH",category:"Support",type:"FUNCTIONAL" as const,acceptanceCriteria:[],assumptions:[],isApproved:false};
  let finish!:(r:Response)=>void;
  const fetch=vi.fn().mockImplementationOnce(()=>new Promise<Response>(r=>{finish=r;})).mockResolvedValue(Response.json({ok:true}));
  vi.stubGlobal("fetch",fetch);vi.spyOn(window,"confirm").mockReturnValue(true);
  const ui=render(createElement(WorkspaceClient,{project:{...base,requirements:[req]}}));
  const del=ui.getByRole("button",{name:/Delete requirement/}) as HTMLButtonElement;
  act(()=>{del.click();del.click();});expect(fetch).toHaveBeenCalledTimes(1);expect(del.disabled).toBe(true);
  await act(async()=>finish(Response.json({error:"retry"},{status:500})));expect(del.disabled).toBe(false);
  await act(async()=>del.click());expect(fetch).toHaveBeenCalledTimes(2);
});
