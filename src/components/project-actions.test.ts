// @vitest-environment jsdom
import {createElement} from "react";
import {act,cleanup,fireEvent,render,within} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {ProjectActions} from "./project-actions";
const refresh=vi.hoisted(()=>vi.fn());
vi.mock("next/navigation",()=>({useRouter:()=>({refresh})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();refresh.mockClear();});
it("requires confirmation and sends a single delete, preserving retry on failure",async()=>{
  Object.defineProperties(HTMLDialogElement.prototype,{showModal:{configurable:true,value:function(){this.open=true;}},close:{configurable:true,value:function(){this.open=false;this.dispatchEvent(new Event("close"));}}});
  let finish!:(r:Response)=>void;
  const fetch=vi.fn().mockImplementationOnce(()=>new Promise<Response>(r=>{finish=r;})).mockResolvedValue(Response.json({ok:true}));vi.stubGlobal("fetch",fetch);
  const ui=render(createElement(ProjectActions,{project:{id:"id",name:"Desk",status:"ACTIVE",description:"Project",scope:null,domain:null,objectives:null,targetUsers:null,technologyPreferences:null}}));
  async function open(){fireEvent.click(ui.getByLabelText("Project actions · Desk"));fireEvent.click(ui.getByRole("button",{name:"Delete project"}));return within(ui.getByRole("dialog"));}
  const first=await open();fireEvent.click(first.getByText("Cancel"));expect(fetch).not.toHaveBeenCalled();
  const dlg=await open();const button=dlg.getByRole("button",{name:"Delete project"});
  act(()=>{button.click();button.click();});expect(fetch).toHaveBeenCalledTimes(1);
  await act(async()=>finish(Response.json({error:"retry"},{status:500})));expect(ui.getByRole("alert").textContent).toBeTruthy();
  await act(async()=>button.click());expect(fetch).toHaveBeenCalledTimes(2);expect(refresh).toHaveBeenCalledOnce();
});
