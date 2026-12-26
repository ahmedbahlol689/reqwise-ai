// @vitest-environment jsdom
import {cleanup,render} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach,expect,it,vi} from "vitest";
import {translator} from "@/lib/ui-language";
import ProjectsPage from "./page";
const {prefs,find}=vi.hoisted(()=>({prefs:vi.fn(),find:vi.fn(async()=>[])}));
vi.mock("@/lib/auth",()=>({requireUser:async()=>({id:"owner"})}));
vi.mock("@/lib/ui-preferences",()=>({preferences:prefs}));
vi.mock("@/lib/prisma",()=>({prisma:{project:{findMany:find}}}));
afterEach(cleanup);
it.each(["en","ar"] as const)("labels the project search and retains the query in %s",async language=>{
  prefs.mockResolvedValue({language,t:translator(language)});
  const ui=render(await ProjectsPage({searchParams:Promise.resolve({q:" Desk "})}));
  const name=language==="en"?"Search projects":"البحث في المشاريع";
  const input=ui.getByRole("textbox",{name}) as HTMLInputElement;
  expect(input.labels?.[0].textContent).toBe(name);
  expect(input.name).toBe("q");
  expect(input.value).toBe("Desk");
  expect(find).toHaveBeenCalledWith(expect.objectContaining({where:{ownerId:"owner",status:{not:"ARCHIVED"},name:{contains:"Desk",mode:"insensitive"}}}));
  ui.getAllByRole("link").find(a=>a.getAttribute("href")?.includes("view=archived"))!.focus();
  await userEvent.setup().tab();
  expect(document.activeElement).toBe(input);
});
