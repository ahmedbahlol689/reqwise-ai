import { z } from "zod";

const count = z.number().int().nonnegative();
const record = z.object({id:z.string().min(1)});
export const actionResponses = {
  generate: z.object({ok:z.literal(true), created:count, skippedDuplicates:count.optional(), mode:z.enum(["mock","gemini"])}),
  save: z.object({artifact:record}),
  remove: z.object({ok:z.literal(true)}),
  review: record,
  project: z.object({project:record}),
};

export class ActionResponseError extends Error {}

export async function readActionResponse<T>(response:Response, schema:z.ZodType<T>) {
  const expired = "Your session has expired. Sign in again.";
  const invalid = "That action could not be completed.";
  if (response.status === 401) throw new ActionResponseError(expired);
  if (response.redirected && new URL(response.url).pathname === "/login") throw new ActionResponseError(expired);
  if (!response.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new ActionResponseError(invalid);
  const body:unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = z.object({error:z.string().min(1)}).safeParse(body);
    throw new ActionResponseError(error.success ? error.data.error : invalid);
  }
  const result = schema.safeParse(body);
  if (!result.success) throw new ActionResponseError(invalid);
  return result.data;
}
