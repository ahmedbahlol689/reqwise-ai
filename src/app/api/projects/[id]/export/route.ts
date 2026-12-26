import { scopeEditionDependencies } from "@/lib/specification-review";
import { bilingualPdf } from "@/lib/bilingual-pdf";
import { specificationContent } from "@/lib/specification-content";
import { loadSpecification, type LoadedProject } from "@/lib/load-specification";
import PDFDocument from "pdfkit";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };


function markdown(project: LoadedProject, editionLabel: string) {
  const prefixes = {title: "# ", section: "## ", heading: "### ", paragraph: "", code: ""};
  const sections = specificationContent(project, editionLabel).map(block => {
    if (block.kind === "paragraph") return (block.text ?? "").replace(/^([^\n]+:)\n(?=- |1\. )/, "$1\n\n");
    if (block.kind !== "code") return prefixes[block.kind] + block.text;
    let length = 3;
    for (const match of block.text.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1);
    const fence = "`".repeat(length);
    return fence + "mermaid\n" + block.text + "\n" + fence;
  });
  return sections.join("\n\n");
}

function addFooters(doc: PDFKit.PDFDocument, projectName: string) {
  const { start, count } = doc.bufferedPageRange();
  const name = projectName.replace(/\s+/gu, " ").trim();
  for (let index = 0; index < count; index++) {
    doc.switchToPage(start + index);
    const { width, height, margins } = doc.page;
    const available = width - margins.left - margins.right;
    doc.fontSize(8).fillColor("#64748b");
    const suffix = ` · ${index + 1}`;
    let label = `ReqWise AI · ${name}`;
    if (doc.widthOfString(label + suffix) > available) {
      let shortened = "ReqWise AI · ";
      for (const char of name) {
        if (doc.widthOfString(shortened + char + "…" + suffix) > available) break;
        shortened += char;
      }
      label = shortened + "…";
    }
    label += suffix;
    const x = margins.left + (available - doc.widthOfString(label)) / 2;
    const y = height - (margins.bottom + doc.currentLineHeight()) / 2;
    // An explicit width enables PDFKit pagination even with lineBreak disabled.
    doc.text(label, x, y, { lineBreak: false });
  }
}

async function makePdf(project: LoadedProject, editionLabel: string) {
  const prepared = new Date().toLocaleDateString("en-US", { dateStyle: "long" });
  const blocks = specificationContent(project, editionLabel + " · Prepared " + prepared);
  if (blocks.some(block => /\p{Script_Extensions=Arabic}/u.test(block.text))) return bilingualPdf(blocks);
  const doc = new PDFDocument({ margin: 54, size: "A4", bufferPages: true, info: { Title: `${project.name} Requirements Specification`, Author: "ReqWise AI" } });
  // PDFKit is a Node Readable; its declaration only exposes NodeJS.ReadableStream.
  const stream = doc as PDFKit.PDFDocument & Readable;
  const contents = buffer(stream);
  try {
    for (const block of blocks) {
      if ((block.kind === "section" || block.kind === "heading") && doc.y > doc.page.height-doc.page.margins.bottom-62) doc.addPage();
      if (block.kind === "title") doc.fontSize(23).fillColor("#102a43");
      else if (block.kind === "section") doc.moveDown(0.7).fontSize(15).fillColor("#102a43");
      else if (block.kind === "heading") doc.moveDown(0.4).fontSize(11).fillColor("#1e293b");
      else doc.fontSize(10).fillColor("#475569");
      doc.font(block.kind === "code" ? "Courier" : block.kind === "paragraph" ? "Helvetica" : "Helvetica-Bold").text(block.text, {lineGap:1}).moveDown(0.2);
    }
    addFooters(doc, project.name);
    doc.end();
    return await contents;
  } catch (error) {
    stream.destroy();
    await contents.catch(() => undefined);
    throw error;
  }
}

export async function GET(request: Request, { params }: Context) {
  const user = await requireUser("api");
  if (user instanceof Response) return user;
  const { id } = await params;
  const reviewId = new URL(request.url).searchParams.get("review");
  let project: LoadedProject | null;
  let editionLabel = "Working specification (includes unapproved suggestions)";
  if (reviewId !== null) {
    if (!/^[0-9a-f-]{36}$/i.test(reviewId)) return NextResponse.json({ error: "Review not found." }, { status: 404 });
    const saved = await prisma.specificationReview.findFirst({ where: { id: reviewId, projectId: id, project: { ownerId: user.id } } });
    if (!saved) return NextResponse.json({ error: "Review not found." }, { status: 404 });
    project = scopeEditionDependencies(saved.edition as unknown as LoadedProject);
    editionLabel = `Approved edition · Approved on ${new Date(saved.createdAt).toISOString().replace("T"," ").slice(0,19)} UTC`;
  } else {
    project = await loadSpecification(id, user.id);
  }
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const format = new URL(request.url).searchParams.get("format") || "markdown";
  const basename = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "reqwise-export";
  const filename = reviewId ? `${basename}-review-${reviewId}` : basename;
  if (format === "pdf") {
    try {
      const pdf = await makePdf(project, editionLabel);
      return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}-requirements.pdf"` } });
    } catch (error) {
      console.error("PDF export failed", error);
      return NextResponse.json({ error: "The PDF export could not be completed." }, { status: 500 });
    }
  }
  return new Response(markdown(project, editionLabel + " · Prepared " + new Date().toISOString().slice(0,10)), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}-requirements.md"` } });
}
