// @vitest-environment jsdom
import { createElement } from "react";
import { jsx } from "react/jsx-runtime";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Preferences } from "./preferences";
import { WorkspaceClient, type WorkspaceProject } from "./workspace-client";
import { SpecificationReviewForm } from "./specification-review-form";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(()=>{ cleanup(); history.replaceState(null,"","/"); vi.unstubAllGlobals(); });
const row={id:"alpha",identifier:"FR-001",title:"Submit request",description:"Open a support ticket",category:"Intake",
  priority:"HIGH",type:"FUNCTIONAL" as const,isApproved:true,acceptanceCriteria:["Receipt delivered"],assumptions:["Campus email"]};
const project:WorkspaceProject={id:"demo",name:"Help",status:"ACTIVE",description:"Synthetic",targetUsers:null,domain:null,
  requirements:[row,{...row,id:"beta",identifier:"FR-002",title:"Close request",acceptanceCriteria:[]}],
  userStories:[{id:"s1",identifier:"US-001",role:"student",feature:"submit",benefit:"get help",story:"Submit a ticket",priority:"HIGH",acceptanceCriteria:[]}],
  useCases:[{id:"c1",identifier:"UC-001",name:"Open ticket",primaryActor:"Student",description:"Open ticket",
    secondaryActors:[],mainFlow:[],preconditions:[],postconditions:[],alternativeFlows:[],exceptionFlows:[]}],
  traceabilityLinks:[{id:"link",requirementId:"alpha",userStoryId:"s1",useCaseId:"c1"}],actors:[],diagrams:[],qualityIssues:[]};

it("searches nested content, expands details, and restores the baseline after an empty search",()=>{
  const ui=render(createElement(WorkspaceClient,{project}));
  const search=ui.getByRole("searchbox",{name:"Search requirements"});
  fireEvent.change(search,{target:{value:"receipt"}});
  expect(ui.queryByText("FR-002")).toBeNull();
  const toggle=ui.getByRole("button",{name:/^FR-001.*Submit request/});
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(ui.getByText("Open a support ticket")).toBeTruthy();
  for(const [heading,content] of [["Acceptance criteria","Receipt delivered"],["Assumptions","Campus email"]]){
    const summary=ui.getByText(heading,{exact:false,selector:"summary"});
    fireEvent.click(summary);
    expect(summary.parentElement?.hasAttribute("open")).toBe(true);
    expect(within(summary.parentElement!).getByText(content)).toBeTruthy();
  }
  fireEvent.change(search,{target:{value:"unmatched word"}});
  fireEvent.click(ui.getByRole("button",{name:"Clear search"}));
  expect(ui.getByText("FR-002")).toBeTruthy();
});

it.each([["story-s1","US-001"],["case-c1","UC-001"]])("filters traceability and focuses %s", (id,label)=>{
  const ui=render(createElement(WorkspaceClient,{project}));
  fireEvent.click(ui.getByRole("button",{name:"Traceability"}));
  fireEvent.click(ui.getByRole("button",{name:/^Unmapped/}));
  expect(ui.getByText("FR-002")).toBeTruthy();
  expect(ui.queryByText("FR-001")).toBeNull();
  fireEvent.click(ui.getByRole("button",{name:/^Mapped/}));
  const link=ui.getByRole("link",{name:label});
  expect(link.getAttribute("href")).toBe("#"+id);
  fireEvent.click(link);
  expect(document.activeElement?.id).toBe(id);
});

it("names Arabic story and use case delete controls with their identifiers",()=>{
  const ui=render(jsx(Preferences,{language:"ar",theme:"dark",children:createElement(WorkspaceClient,{project})}));
  for(const [tab,name] of [[1,"حذف قصة المستخدم US-001"],[2,"حذف حالة الاستخدام UC-001"]] as const){
    fireEvent.click(ui.container.querySelectorAll(".tab")[tab]);
    expect(ui.getByRole("button",{name})).toBeTruthy();
  }
});

it("previews edition totals and exposes every member without submitting a review",()=>{
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  const requirements=project.requirements.map(r=>({...r,approved:true,criteria:[]}));
  const ui=render(createElement(SpecificationReviewForm,{projectId:"demo",name:"Help",version:"v1",history:[],
    options:{requirements,groups:[["FR-001","FR-002"]],stories:[],overrides:[]}}));
  const group=within(ui.getByRole("article"));
  const value=(label:string)=>group.getByText(label).nextElementSibling?.textContent;
  expect(value("Edition total")).toBe("2");
  expect(group.getByText(/Edition total if checked/).textContent).toContain("1");
  fireEvent.click(group.getByText(/Group members/));
  expect(group.getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(group.getByRole("checkbox"));
  expect(value("Selected representative")).toBe("FR-001");
  expect(value("Included from group")).toBe("1");
  expect(value("Edition total")).toBe("1");
  expect(group.getByText(/Edition total if unchecked/).textContent).toContain("2");
  expect(fetch).not.toHaveBeenCalled();
});
