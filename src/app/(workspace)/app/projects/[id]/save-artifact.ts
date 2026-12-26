"use server";

import { refresh } from "next/cache";
import { PATCH } from "@/app/api/projects/[id]/artifacts/[kind]/[artifactId]/route";
import { ActionResponseError, actionResponses, readActionResponse } from "@/lib/action-response";

export async function saveArtifact(id: string, kind: string, artifactId: string, data: Record<string, unknown>) {
  const failure = "That action could not be completed.";
  if (!["requirements", "stories", "use-cases", "diagrams"].includes(kind)) return {error: failure};
  // Reuse the authenticated API boundary, including conflict and Mermaid validation.
  const response = await PATCH(new Request("http://localhost/artifact", {
    method: "PATCH", body: JSON.stringify(data),
  }), {params: Promise.resolve({id, kind, artifactId})});
  try {
    const {artifact} = await readActionResponse(response, actionResponses.save);
    if (artifact.id !== artifactId) return {error: failure};
  } catch (error) {
    return {error: error instanceof ActionResponseError ? error.message : failure};
  }
  refresh();
  return {saved: true as const};
}
