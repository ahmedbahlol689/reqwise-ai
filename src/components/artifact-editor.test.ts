// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { ArtifactEditor, type EditTarget } from "./artifact-editor";

beforeAll(()=>{
  Object.defineProperties(HTMLDialogElement.prototype,{
    showModal:{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}},
    close:{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}},
  });
});
afterEach(cleanup);
function open(target:EditTarget) {
  const onSave=vi.fn(), onCancel=vi.fn();
  const ui=render(createElement(ArtifactEditor,{target,pending:false,error:"",onSave,onCancel}));
  return {ui,onSave,onCancel};
}
it("validates a requirement, keeps dirty edits on cancellation, and submits only changed fields",()=>{
  const {ui,onSave,onCancel}=open({kind:"requirements",item:{id:"r",identifier:"FR-1",type:"FUNCTIONAL",title:"Original",description:"Line 1\r\nLine 2",category:"Service",priority:"HIGH",isApproved:true,assumptions:[],acceptanceCriteria:[]}});
  const title=ui.getByRole("textbox",{name:/Requirement title/});
  fireEvent.change(title,{target:{value:"   "}});
  fireEvent.click(ui.getByRole("button",{name:"Save"}));
  expect(ui.getByRole("alert").textContent).toContain("required");
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.click(ui.getByRole("button",{name:"Cancel"}));
  expect(onCancel).not.toHaveBeenCalled();
  fireEvent.click(ui.getByRole("button",{name:"Keep editing"}));
  fireEvent.change(title,{target:{value:"Revised"}});
  fireEvent.click(ui.getByRole("button",{name:"Save"}));
  expect(onSave).toHaveBeenCalledWith({title:"Revised"});
});
it("changes ordered criteria without rewriting a manual story sentence",()=>{
  const {ui,onSave}=open({kind:"stories",item:{id:"s",identifier:"US-1",story:"My manual sentence",role:"student",feature:"send",benefit:"receive",priority:"HIGH",acceptanceCriteria:["first","second"]}});
  fireEvent.change(ui.getByRole("textbox",{name:"Acceptance criteria 2"}),{target:{value:"second\nline"}});
  fireEvent.click(ui.getByRole("button",{name:"Save"}));
  expect(onSave).toHaveBeenCalledWith({expectedStory:"My manual sentence",acceptanceCriteria:["first","second\nline"]});
});
it("preserves actors, untouched conditions and order when editing a flow",()=>{
  const {ui,onSave}=open({kind:"use-cases",item:{id:"u",identifier:"UC-1",name:"Intake",description:"Summary",primaryActor:"Student",secondaryActors:["Staff"],mainFlow:["Submit","Receive"],alternativeFlows:[],exceptionFlows:[],preconditions:["Account exists"],postconditions:["Stored"]}});
  fireEvent.change(ui.getByRole("textbox",{name:"Main flow 1"}),{target:{value:"Open"}});
  fireEvent.click(ui.getByRole("button",{name:"Save"}));
  expect(onSave).toHaveBeenCalledWith({mainFlow:["Open","Receive"]});
});
