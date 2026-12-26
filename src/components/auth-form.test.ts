// @vitest-environment jsdom
import { jsx } from "react/jsx-runtime";
import { createElement } from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AuthForm } from "./auth-form";
import { Preferences } from "./preferences";

const nav = vi.hoisted(() => ({ replace:vi.fn(), refresh:vi.fn() }));
vi.mock("next/navigation", () => ({useRouter:()=>nav}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.clearAllMocks();});

it.each([["login","en"],["register","ar"]] as const)("recovers from a transport failure and retries %s in %s", async (mode,language)=>{
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(Response.json({user:{id:"demo"}}));
  vi.stubGlobal("fetch",fetch);
  const ui=render(jsx(Preferences,{language,theme:"light",children:createElement(AuthForm,{mode})}));
  const form=ui.container.querySelector("form")!;
  const submit=form.querySelector("button")!;
  const inputs=Array.from(form.querySelectorAll("input"));
  const values:Record<string,string>={name:"Test Student",email:"student@example.invalid",password:"synthetic-input"};
  for(const input of inputs) fireEvent.change(input,{target:{value:values[input.name]}});
  fireEvent.submit(form);
  expect((await ui.findByRole("alert")).textContent).toBe(language==="en"?"Unable to connect. Check your connection and try again.":"تعذّر الاتصال. تحقق من اتصالك ثم حاول مرة أخرى.");
  expect(submit.disabled).toBe(false);
  for(const input of inputs) expect(input.value).toBe(values[input.name]);
  expect(nav.replace).not.toHaveBeenCalled();
  fireEvent.submit(form);
  await waitFor(()=>expect(nav.replace).toHaveBeenCalledWith("/app"));
  expect(nav.refresh).toHaveBeenCalledOnce();
});
