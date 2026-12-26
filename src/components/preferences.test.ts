// @vitest-environment jsdom
import { createElement } from "react";
import { jsx } from "react/jsx-runtime";
import { cleanup, render, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { DisplayPreferences, Preferences } from "./preferences";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); refresh.mockClear(); });

function view(language: "en" | "ar", theme: "light" | "dark") {
  return jsx(Preferences, { language, theme, children: createElement(DisplayPreferences) });
}

it.each([["en","light","Language · English","English","Switch to dark theme"],["ar","dark","اللغة · العربية","العربية","التبديل إلى المظهر الفاتح"]] as const)("shows separate controls and restores focus in %s",async(language,theme,label,selected,toggle)=>{
  const user=userEvent.setup();const ui=render(view(language,theme));
  const trigger=ui.getByRole("button",{name:label});
  expect(ui.getByRole("button",{name:toggle})).toBeTruthy();
  await user.tab();await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(within(ui.getByRole("group")).getByRole("radio",{name:selected,checked:true}));
  await user.keyboard("{Escape}");expect(document.activeElement).toBe(trigger);
});

it("writes one-year cookies, changes direction and theme, and closes the language selector",async()=>{
  const user=userEvent.setup();const write=vi.spyOn(Document.prototype,"cookie","set");
  const ui=render(view("en","light"));await user.click(ui.getByRole("button",{name:"Language · English"}));
  await user.click(ui.getByRole("radio",{name:"العربية"}));
  expect(document.documentElement.dir).toBe("rtl");expect(ui.queryByRole("group")).toBeNull();
  expect(write).toHaveBeenCalledWith("rq-language=ar; Path=/; Max-Age=31536000; SameSite=Lax");
  ui.rerender(view("ar","light"));await user.click(ui.getByRole("button",{name:"التبديل إلى المظهر الداكن"}));
  expect(write).toHaveBeenCalledWith("rq-theme=dark; Path=/; Max-Age=31536000; SameSite=Lax");
  expect(document.documentElement.dataset.theme).toBe("dark");expect(refresh).toHaveBeenCalledTimes(2);
});

it("dismisses on outside clicks and tabbing away without taking focus back", async () => {
  const user = userEvent.setup();
  const ui = render(createElement("div",null,view("en","light"),createElement("button",null,"Outside")));
  const outside = ui.getByRole("button",{name:"Outside"});
  const trigger = ui.getByRole("button",{name:"Language · English"});
  await user.click(trigger);
  await user.click(outside);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await user.click(trigger);
  await user.tab();
  expect(document.activeElement).toBe(outside);
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
});
