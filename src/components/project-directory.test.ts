// @vitest-environment jsdom
import {createElement} from "react";
import {cleanup, render, within} from "@testing-library/react";
import {afterEach, expect, it, vi} from "vitest";
import {ProjectDirectory} from "./project-directory";

vi.mock("next/link", () => ({default:"a"}));
afterEach(cleanup);

it.each(["en","ar"] as const)("gives each project one named destination and retains its status and counts in %s",language=>{
  const project = {id:"one", name:"مختبر Atlas 12", domain:"Research", updatedAt:new Date("2026-10-21T00:00:00Z"),
    status:"DRAFT" as const, _count:{requirements:7,userStories:3,useCases:2}};
  const view = render(createElement(ProjectDirectory,{projects:[project],language}));
  const row = view.getByRole("link",{name:project.name});
  expect(row.getAttribute("href")).toBe("/app/projects/one");
  expect(view.getAllByRole("link")).toHaveLength(1);
  expect(within(row).getByText(language==="ar"?"مسودة":"draft")).toBeTruthy();
  for (const count of [7,3,2]) expect(within(row).getByText(count)).toBeTruthy();
  expect(row.querySelector("time")?.dateTime).toBe(project.updatedAt.toISOString());
  expect(row.querySelector("button")).toBeNull();
});
