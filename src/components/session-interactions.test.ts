// @vitest-environment jsdom
import {createElement} from "react";
import {act,cleanup,fireEvent,render} from "@testing-library/react";
import {afterEach,expect,it,vi} from "vitest";
import {AuthForm} from "./auth-form";
import {Sidebar} from "./sidebar";

const router=vi.hoisted(()=>({replace:vi.fn(),refresh:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>router,usePathname:()=>"/app"}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.clearAllMocks();});
it.each(["login","register"] as const)("submits %s once while the first request is pending",async mode=>{
  let finish!:(r:Response)=>void;
  const fetch=vi.fn(()=>new Promise<Response>(r=>{finish=r;}));vi.stubGlobal("fetch",fetch);
  const ui=render(createElement(AuthForm,{mode}));const form=ui.container.querySelector("form")!;
  act(()=>{fireEvent.submit(form);fireEvent.submit(form);});expect(fetch).toHaveBeenCalledTimes(1);
  await act(async()=>finish(Response.json({user:{id:"one"}})));expect(router.replace).toHaveBeenCalledOnce();
});
it("keeps the user signed in after a failed logout and allows one retry",async()=>{
  let finish!:(r:Response)=>void;
  const fetch=vi.fn().mockImplementationOnce(()=>new Promise<Response>(r=>{finish=r;})).mockResolvedValue(Response.json({ok:true}));
  vi.stubGlobal("fetch",fetch);const ui=render(createElement(Sidebar,{user:{name:"QA",email:"qa@example.invalid"}}));
  const button=ui.getByText("Sign out");act(()=>{button.click();button.click()});expect(fetch).toHaveBeenCalledTimes(1);
  await act(async()=>finish(Response.json({error:"unavailable"},{status:503})));
  expect(router.replace).not.toHaveBeenCalled();expect(ui.getByRole("alert").textContent).toBeTruthy();
  await act(async()=>button.click());expect(router.replace).toHaveBeenCalledWith("/");
});
