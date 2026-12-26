import { randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { cookie } = vi.hoisted(() => ({ cookie: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookie, get: () => ({ value: cookie.mock.lastCall?.[1] }) }) }));
const user = { id: "synthetic", name: "Tester", email: "tester@example.invalid" };
afterEach(() => { vi.unstubAllEnvs(); cookie.mockReset(); vi.resetModules(); });

it.each([undefined, " ", "short", "replace-with-" + "x".repeat(40)])("refuses unsafe production configuration (case %#)", async value => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("SESSION_SECRET", value);
  const {createSession,getSession} = await import("./auth");
  await expect(createSession(user)).rejects.toThrow(/configure SESSION_SECRET/i);
  await expect(getSession()).rejects.toThrow(/configure SESSION_SECRET/i);
  expect(cookie).not.toHaveBeenCalled();
});
it.each(["production","development"] as const)("signs and verifies in %s with its supported configuration", async mode => {
  vi.stubEnv("NODE_ENV",mode);
  vi.stubEnv("SESSION_SECRET",randomBytes(32).toString("hex"));
  const {createSession,getSession} = await import("./auth");
  await createSession(user);
  expect(await getSession()).toEqual(user);
  expect(cookie.mock.lastCall?.[2].secure).toBe(mode === "production");
});

it("rejects a previously valid session after its seven-day lifetime", async()=>{
  vi.stubEnv("SESSION_SECRET",randomBytes(32).toString("hex"));
  vi.useFakeTimers();
  try {
    const {createSession,getSession}=await import("./auth");
    await createSession(user);
    expect(await getSession()).toEqual(user);
    vi.setSystemTime(Date.now()+8*24*60*60*1000);
    expect(await getSession()).toBeNull();
  } finally {vi.useRealTimers();}
});
