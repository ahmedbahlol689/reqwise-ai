import PDFDocument from "pdfkit";
import { Readable } from "node:stream";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./route";

const { requireUser, findFirst } = vi.hoisted(() => ({ requireUser: vi.fn(), findFirst: vi.fn() }));
vi.mock("@/lib/quality-history", () => ({ currentQualityFilter: async () => ({ generationId: null }) }));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("@/lib/prisma", () => ({ prisma: { project: { findFirst } } }));
afterEach(() => vi.restoreAllMocks());

function loadFixture(count = 0, name = "Desk") {
  requireUser.mockResolvedValue({ id: "owner" });
  findFirst.mockResolvedValue({ name, status: "ACTIVE", description: "Brief overview.",
    requirements: Array.from({ length: count }, (_, i) => ({
      type: "FUNCTIONAL", identifier: `FR-${i}`, title: "Record request",
      description: "Record the submission and its review status.", acceptanceCriteria: ["Save the timestamp."],
    })), userStories: [], useCases: [], diagrams: [], qualityIssues: [],
  });
}

function request(format: string) {
  return GET(new Request(`http://localhost/export?format=${format}`), { params: Promise.resolve({ id: "project" }) });
}

it.each([0, 3, 350])("returns a complete PDF with exactly one bounded footer on each page (%i requirements)", async count => {
  loadFixture(count, count === 350 ? "Wide project name ".repeat(8) : "Desk");
  const text = vi.spyOn(PDFDocument.prototype, "text");
  const response = await request("pdf");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/pdf");
  const bytes = Buffer.from(await response.arrayBuffer()).toString("latin1");
  expect(bytes.startsWith("%PDF-")).toBe(true);
  expect(bytes.trimEnd().endsWith("%%EOF")).toBe(true);
  const pages = (bytes.match(/\/Type \/Page\b/g) ?? []).length;
  if (count === 350) expect(pages).toBeGreaterThan(1);
  if (!count) expect(pages).toBe(1);
  const footers = text.mock.calls.filter(([label]) => typeof label === "string" && label.startsWith("ReqWise AI · "));
  expect(footers).toHaveLength(pages);
  footers.forEach(([label, x, y, options], index) => {
    expect(label).toEqual(expect.stringMatching(new RegExp(` · ${index + 1}$`)));
    expect(x).toBeGreaterThanOrEqual(54);
    expect(y).toBeGreaterThan(788);
    expect(y).toBeLessThan(840);
    expect(options).toEqual({ lineBreak: false });
  });
});

it.each(["render", "stream"])("returns a controlled error and preserves the %s exception", async kind => {
  loadFixture();
  const error = new Error("synthetic export error");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(PDFDocument.prototype, "end").mockImplementationOnce(function (this: PDFKit.PDFDocument) {
    if (kind === "render") throw error;
    process.nextTick(() => (this as PDFKit.PDFDocument & Readable).destroy(error));
  });
  const response = await request("pdf");
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "The PDF export could not be completed." });
  expect(log).toHaveBeenCalledWith("PDF export failed", error);
  expect((await request("pdf")).status).toBe(200);
});

it("exports Markdown and scopes the project lookup to the signed-in owner", async () => {
  loadFixture(3);
  const response = await request("markdown");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-disposition")).toBe('attachment; filename="desk-requirements.md"');
  expect(await response.text()).toContain("### FR-2");
  expect(findFirst).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: "project", ownerId: "owner" } }));
  findFirst.mockResolvedValueOnce(null);
  expect((await request("pdf")).status).toBe(404);
  requireUser.mockRejectedValueOnce(new Error("authentication required"));
  findFirst.mockClear();
  await expect(request("pdf")).rejects.toThrow("authentication required");
  expect(findFirst).not.toHaveBeenCalled();
});
