// Older artifacts have no generation FK. Attribute only an unambiguous completed run.
type Run = { kind: string; provider: string; startedAt: Date | string; completedAt: Date | string | null };
export function artifactOrigin(kind: string, createdAt?: Date | string, runs: Run[] = []) {
  if (!createdAt) return "";
  const time = new Date(createdAt).getTime();
  const matches = runs.filter(run => run.kind === kind && run.completedAt &&
    new Date(run.startedAt).getTime() <= time && time <= new Date(run.completedAt).getTime());
  if (matches.length !== 1) return "";
  if (matches[0].provider === "mock") return "Recorded during demo generation";
  if (matches[0].provider === "gemini") return "Recorded during Gemini generation";
  return "";
}

export const completedRunSelection = {
  where: { status: "COMPLETED" as const }, orderBy: { id: "asc" as const },
  select: { kind: true, provider: true, startedAt: true, completedAt: true },
};
