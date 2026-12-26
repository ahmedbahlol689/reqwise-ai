import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { Block } from "./specification-content";

const print = promisify(execFile);
function browserPath() {
  const paths = [
    process.env.PDF_CHROMIUM_PATH,
    process.env.PROGRAMFILES && join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe"),
    process.env["PROGRAMFILES(X86)"] && join(process.env["PROGRAMFILES(X86)"], "Microsoft/Edge/Application/msedge.exe"),
    "/usr/bin/chromium", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  const browser = paths.find(path => path && existsSync(path));
  if (!browser) throw new Error("Arabic PDF export requires Chromium. Configure PDF_CHROMIUM_PATH.");
  return browser;
}
function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export async function bilingualPdf(blocks: Block[]) {
  const browser = browserPath();
  const tags = { title: "h1", section: "h2", heading: "h3", paragraph: "p", code: "pre" };
  const body = blocks.map(({ kind, text }) => {
    const tag = tags[kind];
    const suffix = " — Requirements Specification";
    if (kind === "title" && text.endsWith(suffix)) {
      return '<h1 dir="auto">' + escapeHtml(text.slice(0,-suffix.length)) +
        '<small lang="en" dir="ltr">Requirements Specification</small></h1>';
    }
    return '<' + tag + ' dir="auto">' + escapeHtml(text).replace(/[\u0660-\u0669\u06f0-\u06f9]+/gu, digits => '<bdi class="digits" dir="ltr">' + digits + '</bdi>') + '</' + tag + '>';
  }).join("\n");
  const html = `<!doctype html><html><head><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
  <title>${escapeHtml(blocks[0].text)}</title><style>
  @page { size:A4; margin:18mm 19mm; @bottom-center { content:"ReqWise AI · " counter(page); font:8pt Arial,sans-serif; color:#64748b } }
  body { margin:0; font:10.5pt/1.6 Arial,"DejaVu Sans",sans-serif; color:#334155 }
  h1,h2,h3 { color:#102a43; break-after:avoid; } h1{font-size:24pt} h1 small {display:block;font-size:12pt;color:#465970;margin-block-start:3pt} h2{font-size:15pt; margin:14pt 0 5pt; border-block-end:1px solid #cbd5df} h3{font-size:11.5pt; margin:8pt 0 3pt}
  h1,h2,h3,p,pre { white-space:pre-wrap; overflow-wrap:anywhere; unicode-bidi:plaintext }
  body > :last-child { break-before:avoid }
  .digits { display:inline-block; unicode-bidi:isolate; font-family:'Times New Roman',serif }
  pre { background:#f4f6f8; padding:6pt; direction:ltr; font-family:monospace; font-size:9pt } p { margin:3pt 0; orphans:2; widows:2 }
  </style></head><body>${body}</body></html>`;
  const dir = await mkdtemp(join(tmpdir(), "reqwise-pdf-"));
  try {
    const input = join(dir, "document.html");
    const output = join(dir, "document.pdf");
    await writeFile(input, html, { mode: 0o600 });
    try {
      await print(browser, ["--headless", "--disable-gpu", "--disable-extensions", "--disable-background-networking",
        "--no-first-run", "--no-default-browser-check", "--disable-sync", "--user-data-dir=" + join(dir, "profile"),
        "--no-pdf-header-footer", "--print-to-pdf=" + output, pathToFileURL(input).href],
        { timeout: 30000, windowsHide: true });
    } catch { throw new Error("Chromium could not print the bilingual specification."); }
    const bytes = await readFile(output);
    if (!bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) || !bytes.subarray(-32).toString("ascii").trimEnd().endsWith("%%EOF")) throw new Error("Chromium returned an incomplete PDF.");
    return bytes;
  } finally { await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
