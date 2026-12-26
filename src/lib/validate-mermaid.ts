import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Script } from "node:vm";
import { JSDOM } from "jsdom";
import type mermaid from "mermaid";

let library: Script | undefined;

export async function validMermaidSource(source: unknown) {
  if (typeof source !== "string" || !source.trim() || source.length > 50000) return false;
  // Only the installed library is executed. User source is passed as data to parse().
  library ??= new Script(readFileSync(join(process.cwd(), "node_modules/mermaid/dist/mermaid.min.js"), "utf8"));
  const dom = new JSDOM("", { runScripts: "outside-only" });
  try {
    Object.assign(dom.window, { structuredClone, TextEncoder, TextDecoder });
    library.runInContext(dom.getInternalVMContext());
    const parser: typeof mermaid = dom.window.mermaid;
    parser.initialize({ startOnLoad: false, securityLevel: "strict" });
    const result = await parser.parse(source, { suppressErrors: true });
    return !!result && result.diagramType !== "error";
  } finally {
    dom.window.close();
  }
}
