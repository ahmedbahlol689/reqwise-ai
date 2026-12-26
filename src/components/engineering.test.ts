// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup,fireEvent,render } from "@testing-library/react";
import { afterEach,expect,it,vi } from "vitest";
import { WorkspaceFindings } from "./workspace-findings";
import { WorkspaceTrace } from "./workspace-trace";
import { MermaidDiagram } from "./mermaid-diagram";
import type { WorkspaceProject } from "./workspace-client";

const mermaid=vi.hoisted(()=>({initialize:vi.fn(),render:vi.fn()}));
vi.mock("mermaid",()=>({default:mermaid}));
afterEach(cleanup);
const req={id:"r",identifier:"FR-001",type:"FUNCTIONAL" as const,title:"الموافقة",description:"",category:"",priority:"HIGH",acceptanceCriteria:[],assumptions:[],isApproved:false};
const issue={id:"group",identifier:"QI-011",requirementId:"r",issueType:"Exact duplicate group",severity:"MEDIUM",explanation:"Identical descriptions",whyItMatters:"Copies drift",suggestion:"Review individually",evidence:null,improvedWording:null,relatedIdentifiers:["FR-001","FR-002"]};
const project:WorkspaceProject={id:"test",name:"Test",description:"",targetUsers:null,domain:null,status:"ACTIVE",requirements:[req,{...req,id:"r2",identifier:"FR-002"}],actors:[],diagrams:[],
  userStories:[{id:"s",identifier:"US-001",role:"Student",feature:"access",benefit:"visibility",story:"A saved sentence",priority:"HIGH",acceptanceCriteria:[]}],
  useCases:[{id:"c",identifier:"UC-001",name:"Open",primaryActor:"Student",secondaryActors:[],description:"",mainFlow:[],alternativeFlows:[],exceptionFlows:[],preconditions:[],postconditions:[]}],
  traceabilityLinks:[{id:"a",requirementId:"r",userStoryId:"s",useCaseId:null},{id:"b",requirementId:"r",userStoryId:null,useCaseId:"c"}],
  qualityIssues:[...Array.from({length:10},(_,i)=>({...issue,id:"q"+i,identifier:"QI-"+i,severity:"HIGH",issueType:"Incompleteness",relatedIdentifiers:[]})),issue]};

it("keeps group membership and primary references accessible through pagination, search and filters",()=>{
  const navigate=vi.fn();
  const ui=render(createElement(WorkspaceFindings,{project,navigate}));
  expect(ui.getAllByRole("article")).toHaveLength(10);
  fireEvent.click(ui.getByRole("button",{name:"Next"}));
  expect(ui.getByText("Group members")).toBeTruthy();
  fireEvent.click(ui.getByRole("button",{name:"FR-002"}));expect(navigate).toHaveBeenCalledWith("requirement-r2");
  fireEvent.change(ui.getByLabelText("Finding type"),{target:{value:"Exact duplicate group"}});
  fireEvent.change(ui.getByLabelText("Search findings"),{target:{value:"fr-002"}});
  expect(ui.getByText("Copies drift")).toBeTruthy();
  fireEvent.change(ui.getByLabelText("Severity"),{target:{value:"HIGH"}});
  expect(ui.getByText("No findings match these filters.")).toBeTruthy();
  fireEvent.click(ui.getByText("Clear filters"));expect(ui.getAllByRole("article")).toHaveLength(10);
});

it("finds relationships by linked text and keeps all real destinations on matching rows",()=>{
  const navigate=vi.fn();
  const ui=render(createElement(WorkspaceTrace,{project,navigate}));
  fireEvent.change(ui.getByLabelText("Linked artifact type"),{target:{value:"cases"}});
  fireEvent.change(ui.getByLabelText("Search relationships"),{target:{value:"saved sentence"}});
  for(const [label,target] of [["FR-001","requirement-r"],["US-001","story-s"],["UC-001","case-c"]]){
    const link=ui.getByRole("link",{name:label});expect(link.getAttribute("href")).toBe("#"+target);fireEvent.click(link);expect(navigate).toHaveBeenCalledWith(target);
  }
  expect(ui.queryByText("FR-002")).toBeNull();
});

it("preserves Mermaid input, changes scale and exposes parser diagnostics separately",async()=>{
  const source='flowchart LR\n Student --- Submit';
  mermaid.render.mockResolvedValueOnce({svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><title>Student / Submit</title></svg>'});
  const ui=render(createElement(MermaidDiagram,{source}));
  await ui.findByRole("img");expect(mermaid.render).toHaveBeenCalledWith(expect.any(String),source);
  fireEvent.click(ui.getByText("Zoom in"));expect(ui.getByText("125%")).toBeTruthy();
  fireEvent.click(ui.getByText("Fit diagram"));expect(ui.getByText("100%")).toBeTruthy();
  mermaid.render.mockRejectedValueOnce(new Error("Unexpected token on line 2"));
  ui.rerender(createElement(MermaidDiagram,{source:"broken"}));
  expect(await ui.findByText("Parser details")).toBeTruthy();
  expect(ui.getByText("Unexpected token on line 2").closest("details")?.open).toBe(false);
  expect(ui.queryByRole("img")).toBeNull();
});

it("pages through unmapped requirements and resets the page when searching",()=>{
  const requirements=Array.from({length:17},(_,i)=>({...req,id:"item-"+i,identifier:"FR-"+i}));
  const ui=render(createElement(WorkspaceTrace,{project:{...project,requirements},navigate:vi.fn()}));
  expect(ui.queryByText("FR-16")).toBeNull();
  fireEvent.click(ui.getByRole("button",{name:"Next"}));
  expect(ui.getByRole("link",{name:"FR-16"})).toBeTruthy();
  fireEvent.change(ui.getByLabelText("Search relationships"),{target:{value:"FR-0"}});
  expect(ui.getByRole("link",{name:"FR-0"})).toBeTruthy();
});
