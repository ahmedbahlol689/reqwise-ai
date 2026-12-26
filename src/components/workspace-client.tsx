"use client";
import { ActionResponseError, actionResponses, readActionResponse } from "@/lib/action-response";
import { useTranslator } from "@/components/preferences";
import { ArtifactEditor, flowSections, type EditTarget } from "./artifact-editor";
import "./artifact-editor.css";
import { WorkspaceBaseline } from "./workspace-baseline";
import { WorkspaceTrace } from "./workspace-trace";
import "./workspace.css";
import { hasStoryOverride } from "@/lib/story-wording";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { artifactOrigin } from "@/lib/artifact-origin";
import { flushSync } from "react-dom";
import { qualityReferences } from "@/lib/quality-references";
import { SpecificationExport } from "./specification-export";
import { WorkspaceFindings } from "./workspace-findings";
import "./engineering.css";
import { Code2, Network, ScanSearch, ListPlus, Trash2 } from "lucide-react";
import { MermaidDiagram } from "@/components/mermaid-diagram";

type Requirement = { createdAt?:string; id:string; identifier:string; type:"FUNCTIONAL"|"NON_FUNCTIONAL"; title:string; description:string; category:string; priority:string; acceptanceCriteria:unknown; assumptions:unknown; isApproved:boolean };
type Story = { createdAt?:string; id:string; identifier:string; role:string; feature:string; benefit:string; story:string; priority:string; acceptanceCriteria:unknown };
type UseCase = { createdAt?:string; id:string; identifier:string; name:string; primaryActor:string; secondaryActors:unknown; description:string; preconditions:unknown; mainFlow:unknown; alternativeFlows:unknown; exceptionFlows:unknown; postconditions:unknown };
type Issue = { relatedIdentifiers?:unknown; id:string; identifier:string; requirementId:string|null; issueType:string; severity:string; explanation:string; whyItMatters:string; suggestion:string; improvedWording:string|null; evidence:string|null };
type Diagram = { id:string; name:string; source:string };
type Trace = { id:string; requirementId:string; userStoryId:string|null; useCaseId:string|null };
export type WorkspaceProject = { generations?:Parameters<typeof artifactOrigin>[2]; id:string; name:string; description:string; status:string; targetUsers:string|null; domain:string|null; requirements:Requirement[]; userStories:Story[]; useCases:UseCase[]; actors:{ id:string;name:string;responsibility:string;isPrimary:boolean }[]; diagrams:Diagram[]; qualityIssues:Issue[]; traceabilityLinks:Trace[] };
type Tab = "requirements"|"stories"|"use-cases"|"diagram"|"quality"|"traceability";
const tabs: { id:Tab; label:string }[] = [{ id:"requirements",label:"Requirements" },{ id:"stories",label:"User stories" },{ id:"use-cases",label:"Use cases" },{ id:"diagram",label:"UML diagram" },{ id:"quality",label:"Quality analysis" },{ id:"traceability",label:"Traceability" }];
const list = (value:unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export function WorkspaceClient({ project, generationMode }: { project: WorkspaceProject; generationMode?: "mock" | "gemini" }) {
  const t = useTranslator();
const router = useRouter(); const [tab,setTab] = useState<Tab>("requirements"); const [busy,setBusy] = useState<string | null>(null); const [message,setMessage] = useState("");
  const [errorMessage,setErrorMessage] = useState("");
  const [editor,setEditor] = useState<EditTarget|null>(null);
  const editorTrigger = useRef<HTMLElement | null>(null);
  function openEditor(target:EditTarget) {
    const prefix = target.kind === "requirements" ? "requirement" : target.kind === "stories" ? "story" : "case";
    editorTrigger.current = document.getElementById(prefix + "-" + target.item.id)
      ?.querySelector<HTMLElement>(".req-actions button, .artifact-actions button") ?? null;
    setErrorMessage(""); setMessage(""); setEditor(target);
  }
  const [query,setQuery] = useState("");
  const [expanded,setExpanded] = useState<string|null>(null);
  function navigate(id:string) {
    const destination = id.startsWith("story-") ? "stories" : id.startsWith("case-") ? "use-cases" : id.startsWith("requirement-") ? "requirements" : null;
    if (!destination) return;
    flushSync(() => {
      setTab(destination);
      if (destination === "requirements") { setQuery(""); setExpanded(id.slice("requirement-".length)); }
    });
    document.getElementById(id)?.focus();
  }
  useEffect(() => {
    const follow = () => navigate(window.location.hash.slice(1));
    const timer = window.setTimeout(follow,0);
    window.addEventListener("hashchange",follow);
    return () => {window.clearTimeout(timer);window.removeEventListener("hashchange",follow)};
  },[]);
  const actionInFlight = useRef(false);
  const saveInFlight = useRef(false);
  const [saving,startSave] = useTransition();
  const [requestPending,setGenerationPending] = useState(false);
  const [refreshPending,startRefresh] = useTransition();
  const generationPending = requestPending || refreshPending;
  const deleting = busy?.startsWith("delete-") === true;
  const actionPending = generationPending || saving || deleting;
  useEffect(() => {
    if (editor || actionPending || !editorTrigger.current) return;
    const trigger = editorTrigger.current;
    const frame = requestAnimationFrame(() => {
      trigger.focus();
      editorTrigger.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, actionPending]);
  async function invoke(url:string, options:RequestInit, label:string) {
    setBusy(label);
    setMessage("");
    setErrorMessage("");
    try {
      const response = await fetch(url, options);
      if (options.method === "POST") {
        const result = await readActionResponse(response, actionResponses.generate);
        const counts = result.skippedDuplicates === undefined
          ? `${t("Generated items")}: ${result.created}`
          : `${t("Added")}: ${result.created} · ${t("Skipped duplicates")}: ${result.skippedDuplicates}`;
        setMessage(counts + (result.mode === "mock" ? ` (${t("Mock mode")})` : ""));
      } else {
        await readActionResponse(response, actionResponses.remove);
        setMessage(t("Saved successfully."));
      }
      startRefresh(() => router.refresh());
      return true;
    } catch (error) {
      setErrorMessage(t(error instanceof ActionResponseError ? error.message : "That action could not be completed."));
      return false;
    } finally {
      setBusy(current => current === label ? null : current);
    }
  }
  async function generate(kind:"requirements"|"stories"|"use-cases"|"diagram"|"quality") {
    if (actionInFlight.current || refreshPending || saveInFlight.current) return;
    actionInFlight.current = true;
    setGenerationPending(true);
    try { return await invoke(`/api/projects/${project.id}/generate`, { method:"POST",headers:{ "Content-Type":"application/json" },body:JSON.stringify({ kind }) }, `generate-${kind}`); }
    finally { actionInFlight.current = false; setGenerationPending(false); }
  }
  async function remove(kind:"requirements"|"stories"|"use-cases"|"diagrams", id:string, target?:string) {
    if (actionInFlight.current || saveInFlight.current || refreshPending) return;
    if (!window.confirm([target,t("Delete this artifact? This cannot be undone.")].filter(Boolean).join("\n"))) return;
    actionInFlight.current = true;
    try { return await invoke(`/api/projects/${project.id}/artifacts/${kind}/${id}`,{method:"DELETE"},`delete-${id}`); }
    finally { actionInFlight.current = false; }
  }
  function update(kind:"requirements"|"stories"|"use-cases"|"diagrams", id:string, data:Record<string,unknown>) {
    if (saveInFlight.current || actionInFlight.current || refreshPending) return;
    saveInFlight.current = true;
    setMessage(""); setErrorMessage("");
    startSave(async () => {
      try {
        const {saveArtifact} = await import("@/app/(workspace)/app/projects/[id]/save-artifact");
        const result = await saveArtifact(project.id, kind, id, data);
        if (!result.saved) throw new ActionResponseError(result.error);
        setMessage(t("Saved successfully."));
        setEditor(null);
      } catch (error) {
        setErrorMessage(t(error instanceof ActionResponseError ? error.message : "That action could not be completed."));
      } finally {
        saveInFlight.current = false;
      }
    });
  }
  const requirementIds = useMemo(() => new Map(project.requirements.map(r => [r.identifier, r.id])), [project.requirements]);
  const issueCounts = useMemo(() => {
    const flagged = new Set(project.qualityIssues.map(issue => issue.requirementId).filter(Boolean));
    for (const issue of project.qualityIssues) {
      for (const identifier of qualityReferences(issue)) {
        const id = requirementIds.get(identifier);
        if (id) flagged.add(id);
      }
    }
    return { total:project.qualityIssues.length, critical:project.qualityIssues.filter(item => ["CRITICAL", "HIGH"].includes(item.severity)).length,
      ambiguity:project.qualityIssues.filter(item => /ambigu|vague/i.test(item.issueType)).length, attention:flagged.size };
  }, [project.qualityIssues, requirementIds]);
  return <div className="ws-page"><header className="ws-head"><div><p className="eyebrow"><bdi>{project.domain || t("Software project")}</bdi> · {t(project.status.toLowerCase())}</p>
    <h1 dir="auto">{project.name}</h1><details className="ws-brief"><summary>{t("Project brief")}</summary><p dir="auto">{project.description}</p>
    <p>{generationMode && <strong>{t(generationMode === "mock" ? "Demo generator" : "Gemini AI")} · </strong>}{t("AI-generated artifacts are suggestions. Review, edit, and approve them before treating them as a baseline.")}</p></details></div>
    <div className="ws-head-actions"><Link className="button button-primary button-sm" href={`/app/projects/${project.id}/review`}>{t("Review specification")}</Link>
    <details className="ws-menu"><summary>{t("Project actions")}</summary><div>
    <SpecificationExport projectId={project.id}/><Link href={`/app/projects/${project.id}/review#export`}>{t("Choose edition")}</Link>
    <Link href="/app/projects/new">{t("New project")}</Link></div></details></div></header>
    <nav className="tabbar" aria-label={t("Project workspace")}>{tabs.map(item => <button key={item.id} aria-current={tab===item.id?"page":undefined} onClick={() => {if(location.hash) history.replaceState(history.state,"",location.pathname+location.search);setTab(item.id)}} className={`tab ${tab===item.id?"active":""}`}>{t(item.label)}</button>)}</nav>
    <div role="status" aria-atomic="true">{(actionPending || message) && <div className="toast" data-tone={actionPending ? "pending" : "success"}>{deleting ? t("Please wait…") : saving ? t("Saving…") : generationPending ? t(refreshPending ? "Updating workspace…" : busy === "generate-quality" ? "Analyzing…" : "Generating…") : message}</div>}</div>
    {editor && <ArtifactEditor target={editor} pending={saving} error={errorMessage} onCancel={()=>{setEditor(null);setErrorMessage("");}} onSave={data=>update(editor.kind,editor.item.id,data)}/>}
    <div role="alert" aria-atomic="true">{!editor && errorMessage && <div className="toast" data-tone="danger">{errorMessage}</div>}</div>
    {tab === "requirements" && <section className="card card-pad ws-panel"><div className="card-head"><div><h2>{t("Requirements baseline")}</h2><p className="subtle">{t("Approved")} <bdi dir="ltr">{project.requirements.filter(item=>item.isApproved).length} / {project.requirements.length}</bdi></p></div><button disabled={actionPending} onClick={() => generate("requirements")} className="button button-primary button-sm"><ListPlus aria-hidden="true" size={16} />{busy === "generate-requirements" ? t("Generating…") : t("Generate requirements")}</button></div>{project.requirements.length ? <WorkspaceBaseline disabled={actionPending} project={project} query={query} onSearch={setQuery} expanded={expanded} onExpand={setExpanded}
    onEdit={item=>openEditor({kind:"requirements",item})} onApprove={r=>update("requirements",r.id,{isApproved:!r.isApproved})} onDelete={r=>remove("requirements",r.id,`${r.identifier} · ${r.title}`)} /> : <Empty disabled={actionPending} text={t("Generate a first, reviewable set of functional and non-functional requirements from this project brief.")} action={t("Generate requirements")} onClick={() => generate("requirements")} />}</section>}
    {tab === "stories" && <div className="workspace-grid"><section className="card card-pad"><div className="card-head"><div><h2>{t("User stories")}</h2><p className="subtle">{t("Stories are mapped to existing functional requirements when possible.")}</p></div><button disabled={actionPending} onClick={() => generate("stories")} className="button button-primary button-sm"><ListPlus aria-hidden="true" size={16} />{busy === "generate-stories" ? t("Generating…") : t("Generate stories")}</button></div>{project.userStories.length ? <div className="artifact-list">{project.userStories.map((item) => <div className="artifact reading-artifact" id={"story-"+item.id} tabIndex={-1} key={item.id}><div className="artifact-head"><span className="artifact-id" dir="ltr">{item.identifier}</span><div className="artifact-actions"><button className="mini" disabled={actionPending} onClick={() => openEditor({kind:"stories",item})}>{t("Edit")}</button><button className="mini" aria-label={`${t("Delete user story")} ${item.identifier}`} disabled={actionPending} onClick={() => remove("stories",item.id,item.identifier)}><Trash2 size={12} /></button></div></div><div className="artifact-title" dir="auto">{item.story}</div><div className="artifact-meta"><span className="pill pill-info">{t(item.priority.toLowerCase())} {t("priority")}</span><span>{t(artifactOrigin("stories",item.createdAt,project.generations))}</span><span>{t("Role:")} <bdi>{item.role}</bdi></span>{hasStoryOverride(item) && <span>{t("Wording override")} · {t("The saved sentence is authoritative.")}</span>}</div>{list(item.acceptanceCriteria).length > 0 && <><h3>{t("Acceptance criteria")}</h3><Criteria values={list(item.acceptanceCriteria)} /></>}</div>)}</div> : <Empty disabled={actionPending} text={t("Generate user-centered stories and acceptance criteria from your requirements baseline.")} action={t("Generate stories")} onClick={() => generate("stories")} />}</section><aside className="side-stack"><ActionCard title={t("Story pattern")} text={t("As a [role], I want [feature] so that [benefit]. Every story should be specific enough to accept or reject.")} /></aside></div>}
    {tab === "use-cases" && <div className="workspace-grid"><section className="card card-pad"><div className="card-head"><div><h2>{t("Use cases and actors")}</h2><p className="subtle">{t("Detailed interaction scenarios grounded in the current requirements.")}</p></div><button disabled={actionPending} onClick={() => generate("use-cases")} className="button button-primary button-sm"><ListPlus aria-hidden="true" size={16} />{busy === "generate-use-cases" ? t("Generating…") : t("Generate use cases")}</button></div>{project.useCases.length ? <div className="artifact-list">{project.useCases.map((item) => <div className="artifact reading-artifact" id={"case-"+item.id} tabIndex={-1} key={item.id}><div className="artifact-head"><span className="artifact-id" dir="ltr">{item.identifier}</span><div className="artifact-actions"><button className="mini" disabled={actionPending} onClick={() => openEditor({kind:"use-cases",item})}>{t("Edit")}</button><button className="mini" aria-label={`${t("Delete use case")} ${item.identifier}`} disabled={actionPending} onClick={() => remove("use-cases",item.id,item.identifier)}><Trash2 size={12} /></button></div></div><div className="artifact-title" dir="auto">{item.name}</div><p className="artifact-description" dir="auto">{item.description}</p><div className="artifact-meta"><span className="pill pill-info">{t("Primary:")} <bdi>{item.primaryActor}</bdi></span><span>{t(artifactOrigin("use-cases",item.createdAt,project.generations))}</span>{list(item.secondaryActors).map((actor) => <span key={actor}>{t("Also:")} <bdi>{actor}</bdi></span>)}</div><h3>{t("Main flow")}</h3><ol className="flow-list">{list(item.mainFlow).map((step,i) => <li key={i}><bdi>{step}</bdi></li>)}</ol><div className="case-details">{flowSections.filter(([key])=>key!=="mainFlow").map(([key,label])=><details key={key}><summary>{t(label)} <bdi>({list(item[key]).length})</bdi></summary>{list(item[key]).length ? <ul>{list(item[key]).map((line,i)=><li key={i}><bdi>{line}</bdi></li>)}</ul> : <p>{t("None recorded")}</p>}</details>)}</div></div>)}</div> : <Empty disabled={actionPending} text={t("Generate actors, preconditions, main flows, alternatives, and exceptions from your requirements.")} action={t("Generate use cases")} onClick={() => generate("use-cases")} />}</section><aside className="side-stack"><div className="card action-card"><h3>{t("Identified actors")}</h3>{project.actors.length ? <div className="artifact-list" style={{ marginTop:12 }}>{project.actors.map((actor) => <div key={actor.id} className="artifact"><b ><bdi>{actor.name}</bdi></b><p style={{ marginBottom:0 }}><bdi>{actor.responsibility}</bdi></p></div>)}</div> : <p>{t("Actors are created when use cases are generated.")}</p>}</div></aside></div>}
    {tab === "diagram" && <section className="card card-pad"><div className="card-head"><div><h2>{t("UML use case diagram")}</h2><p className="subtle">{t("This view is generated from saved actors and use cases—not sample data.")}</p></div><button disabled={actionPending} onClick={() => generate("diagram")} className="button button-primary button-sm"><Network size={14} />{busy === "generate-diagram" ? t("Generating…") : t("Generate diagram")}</button></div>{project.diagrams[0] ? <DiagramEditor disabled={actionPending} diagram={project.diagrams[0]} onSave={(source) => update("diagrams",project.diagrams[0].id,{ source })} onDelete={() => remove("diagrams",project.diagrams[0].id)} /> : <Empty disabled={actionPending} text={t("Generate use cases first, then create an editable Mermaid diagram based on those saved data.")} action={t("Generate diagram")} onClick={() => generate("diagram")} />}</section>}
    {tab === "quality" && <section><div className="issue-grid"><IssueStat label={t("Issues detected")} value={issueCounts.total} /><IssueStat label={t("High attention")} value={issueCounts.critical} /><IssueStat label={t("Ambiguity signals")} value={issueCounts.ambiguity} /><IssueStat label={t("Requirements flagged")} value={issueCounts.attention} /></div><div className="card card-pad"><div className="card-head"><div><h2>{t("Requirements quality analysis")}</h2><p className="subtle">{t("Deterministic checks always run. Gemini adds a cautious review only when configured.")}</p></div><button disabled={actionPending} onClick={() => generate("quality")} className="button button-primary button-sm"><ScanSearch size={14} />{busy === "generate-quality" ? t("Analyzing…") : t("Run analysis")}</button></div>{project.qualityIssues.length ? <WorkspaceFindings project={project} navigate={navigate}/> : <Empty disabled={actionPending} text={t("Analyze saved requirements for gaps, ambiguous language, missing criteria, and potential duplication.")} action={t("Run analysis")} onClick={() => generate("quality")} />}</div></section>}
    {tab === "traceability" && <section className="card card-pad"><div className="card-head"><div><h2>{t("Requirements traceability")}</h2><p className="subtle">{t("Follow each requirement to its linked stories and use cases.")}</p></div></div>{project.requirements.length ? <WorkspaceTrace project={project} navigate={navigate} /> : <Empty disabled={actionPending} text={t("Generate requirements, then create stories or use cases to establish basic traceability.")} action={t("Go to requirements")} onClick={() => setTab("requirements")} />}</section>}
  </div>;
}


function Criteria({ values }: { values:string[] }) { return values.length ? <ul className="criteria">{values.map((value,i) => <li key={i}><bdi>{value}</bdi></li>)}</ul> : null; }



function ActionCard({ title,text }: { title:string;text:string }) { return <div className="card action-card"><h3>{title}</h3><p>{text}</p></div>; }
function Empty({ text,action,onClick,disabled }: { disabled:boolean;text:string;action:string;onClick:()=>void }) {
  const t = useTranslator();
return <div className="empty"><h3>{t("Ready when you are")}</h3><p>{text}</p><button className="button button-primary button-sm" disabled={disabled} onClick={onClick}>{action}</button></div>; }
function IssueStat({ label,value }: { label:string;value:number }) { return <div className="issue-stat"><span className="support-label">{label}</span><b><bdi>{value}</bdi></b></div>; }
function DiagramEditor({ diagram,onSave,onDelete,disabled }: { disabled:boolean;diagram:Diagram;onSave:(source:string)=>void;onDelete:()=>void }) {
  const t = useTranslator();
const [source,setSource] = useState(diagram.source); return <div><MermaidDiagram source={source} /><details style={{ marginTop:13 }}><summary className="source-summary"><Code2 size={14} style={{ verticalAlign:"-3px",marginInlineEnd:5 }} />{t("Edit Mermaid source")}</summary><textarea dir="ltr" aria-label={t("Edit Mermaid source")} className="diagram-edit" value={source} onChange={(event) => setSource(event.target.value)} /><div style={{ display:"flex",justifyContent:"space-between",marginTop:9 }}><button className="button button-danger button-sm" disabled={disabled} onClick={onDelete}><Trash2 size={13} />{t("Delete diagram")}</button><button className="button button-primary button-sm" disabled={disabled} onClick={() => onSave(source)}>{t("Save source")}</button></div></details></div>; }
