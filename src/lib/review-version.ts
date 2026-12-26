import { createHash } from "node:crypto";
import type { LoadedProject } from "./load-specification";

export function reviewVersion(project: LoadedProject) {
  return createHash("sha256").update(JSON.stringify(project)).digest("hex");
}
