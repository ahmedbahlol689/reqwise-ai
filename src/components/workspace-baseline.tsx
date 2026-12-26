"use client";
import { useState } from "react";
import { Check, ChevronDown, Search, Trash2 } from "lucide-react";
import { useTranslator } from "./preferences";
import type { WorkspaceProject } from "./workspace-client";
import { artifactOrigin } from "@/lib/artifact-origin";

type Row = WorkspaceProject["requirements"][number];
const strings = (v:unknown):string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

function Notes({ label, items }: {label:string; items:string[]}) {
  if (!items.length) return null;
  return <details className="req-notes"><summary>{label} <bdi>({items.length})</bdi></summary>
    <ul>{items.map((value,i) => <li key={i}><bdi>{value}</bdi></li>)}</ul></details>;
}

export function WorkspaceBaseline({disabled,project, query, onSearch, expanded, onExpand, onEdit, onApprove, onDelete}: {
  disabled:boolean; project:WorkspaceProject; query:string; onSearch:(query:string)=>void; expanded:string|null;
  onExpand:(id:string|null)=>void; onEdit:(r:Row)=>void; onApprove:(r:Row)=>void; onDelete:(r:Row)=>void;
}) {
  const t=useTranslator();
  const [selected,setSelected]=useState<string|null>(null);
  const needle=query.trim().normalize("NFC").toLocaleLowerCase();
  const matches=project.requirements.filter(r => [r.identifier,r.title,r.description,r.category,...strings(r.acceptanceCriteria),...strings(r.assumptions)]
    .some(value=>value.normalize("NFC").toLocaleLowerCase().includes(needle)));
  return <div>
    <div className="baseline-tools"><label className="ws-search"><Search size={17} aria-hidden="true"/>
      <input type="search" value={query} aria-label={t("Search requirements")} placeholder={t("Search requirements")} onChange={e=>onSearch(e.target.value)}/></label>
      <span className="result-count"><bdi dir="ltr">{matches.length} / {project.requirements.length}</bdi> {t("requirements")}</span></div>
    {matches.length===0 && <p className="ws-empty">{t("No matching requirements")} <button className="mini" onClick={()=>onSearch("")}>{t("Clear search")}</button></p>}
    {(["FUNCTIONAL","NON_FUNCTIONAL"] as const).map(type=>{
      const rows=matches.filter(r=>r.type===type);
      if (!rows.length) return null;
      return <section key={type} className="req-group"><h3>{t(type==="FUNCTIONAL"?"Functional requirements":"Non-functional requirements")} <span>{rows.length}</span></h3>
        {rows.map(r=>{
          const open=r.id===expanded;
          const titleId="req-label-"+r.id;
          const origin=artifactOrigin("requirements",r.createdAt,project.generations);
          return <article key={r.id} id={"requirement-"+r.id} tabIndex={-1} aria-labelledby={titleId} className="req-row"
            data-selected={r.id===selected} data-expanded={open} onFocus={()=>setSelected(r.id)}>
            <div className="req-line"><button className="req-toggle" aria-expanded={open} aria-controls={"req-body-"+r.id}
              onClick={()=>{setSelected(r.id);onExpand(open?null:r.id)}}>
              <ChevronDown size={15} aria-hidden="true"/><bdi dir="ltr" className="ws-id">{r.identifier}</bdi>
              <bdi id={titleId} className="req-name">{r.title}</bdi></button>
              <div className="req-flags"><span className="req-priority">{t(r.priority.toLowerCase())} {t("priority")}</span><span className="req-state" data-approved={r.isApproved}>{r.isApproved && <Check size={14}/>} {t(r.isApproved?"Approved":"In review")}</span></div>
              <div className="req-actions"><button className="mini" disabled={disabled} onClick={()=>onEdit(r)}>{t("Edit")}</button>
                <button className="mini" disabled={disabled} aria-label={`${t("Delete requirement")} ${r.identifier} · ${r.title}`} onClick={()=>onDelete(r)}><Trash2 size={14} aria-hidden="true"/></button></div></div>
            <div hidden={!open} id={"req-body-"+r.id} className="req-body">{open && <>
              <p dir="auto">{r.description}</p><div className="artifact-meta"><bdi>{r.category}</bdi>
              {origin && <span>{t(origin)}</span>}<button className="mini" disabled={disabled} aria-pressed={r.isApproved} onClick={()=>onApprove(r)}>{t(r.isApproved?"Approved":"Approve")}</button></div>
              <Notes label={t("Acceptance criteria")} items={strings(r.acceptanceCriteria)}/><Notes label={t("Assumptions")} items={strings(r.assumptions)}/>
            </>}</div>
          </article>;
        })}</section>;
    })}</div>;
}
