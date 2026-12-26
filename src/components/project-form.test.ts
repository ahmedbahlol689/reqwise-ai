// @vitest-environment jsdom
import { createElement } from "react";
import { act,cleanup,fireEvent,render } from "@testing-library/react";
import { afterEach,expect,it,vi } from "vitest";
import { ProjectForm } from "./project-form";
const {push} = vi.hoisted(()=>({push:vi.fn()}));
vi.mock("next/navigation",()=>({useRouter:()=>({push,refresh:vi.fn()})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals()});
it("blocks a simultaneous submit, reuses the key after a lost response and starts a fresh intent on a new form",async()=>{
  let reject!: (error:Error)=>void;
  const fetch = vi.fn().mockImplementationOnce(()=>new Promise((_,fail)=>{reject=fail}))
    .mockImplementation(async()=>Response.json({project:{id:"created"}}));
  vi.stubGlobal("fetch",fetch);
  const ui=render(createElement(ProjectForm));
  const form=ui.getByRole("button",{name:"Create project"}).closest("form")!;
  act(()=>{fireEvent.submit(form);fireEvent.submit(form)});
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(async()=>reject(new TypeError("offline")));
  await act(async()=>fireEvent.submit(form));
  const key=(i:number)=>fetch.mock.calls[i][1].headers["Idempotency-Key"];
  expect(key(0)).toMatch(/^[a-f0-9-]{36}$/i);
  expect(key(1)).toBe(key(0));
  expect(push).toHaveBeenCalledWith("/app/projects/created");
  ui.unmount();
  const next=render(createElement(ProjectForm));
  await act(async()=>fireEvent.submit(next.getByRole("button",{name:"Create project"}).closest("form")!));
  expect(key(2)).not.toBe(key(0));
});
