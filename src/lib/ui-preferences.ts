import { cookies } from "next/headers";
import { translator } from "./ui-language";

export async function preferences() {
  const saved = await cookies();
  const language = saved.get("rq-language")?.value === "ar" ? "ar" : "en";
  const theme = saved.get("rq-theme")?.value === "dark" ? "dark" : "light";
  return { language, theme, t: translator(language) } as const;
}
