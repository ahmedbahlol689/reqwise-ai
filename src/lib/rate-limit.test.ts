import { describe, expect, it } from "vitest";
import { allowRequest } from "@/lib/rate-limit";

describe("generation rate limiting", () => {
  it("allows calls within a caller-specific limit and blocks the next", () => {
    const key = `test-${Date.now()}`;
    expect(allowRequest(key, 2, 10_000)).toBe(true);
    expect(allowRequest(key, 2, 10_000)).toBe(true);
    expect(allowRequest(key, 2, 10_000)).toBe(false);
  });
});
