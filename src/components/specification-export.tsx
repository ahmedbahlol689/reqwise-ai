"use client";
import { useRef, useState } from "react";
import { useTranslator } from "./preferences";
import "./review-export.css";

type Edition = {id:string; createdAt:string};
export function editionDate(iso:string) { return new Date(iso).toISOString().replace("T"," ").slice(0,19)+" UTC"; }

export function SpecificationExport({projectId,editions}:{projectId:string;editions?:Edition[]}) {
  const t=useTranslator();
  const [selected,setSelected]=useState("");
  const [pending,setPending]=useState("");
  const [feedback,setFeedback]=useState<{error:boolean;text:string}|null>(null);
  const lock=useRef(false);
  const edition=editions?.find(r=>r.id===selected);
  const label=edition ? t("Approved edition")+" · "+editionDate(edition.createdAt) : t("Working specification");
  async function download(format:"pdf"|"markdown") {
    if(lock.current) return;
    lock.current=true;
    const name=format==="pdf"?"PDF":"Markdown";
    setFeedback(null);setPending(name);
    try {
      const params=new URLSearchParams({format});
      if(selected) params.set("review",selected);
      const res=await fetch("/api/projects/"+projectId+"/export?"+params,{cache:"no-store"});
      if(res.status===401) throw new Error("Your session has expired. Sign in again.");
      const mime=format==="pdf"?"application/pdf":"text/markdown";
      if(!res.ok || res.headers.get("content-type")?.split(";")[0]!==mime) throw new Error("Export failed. Please retry.");
      const blob=await res.blob();
      if(!blob.size) throw new Error("Export failed. Please retry.");
      const url=URL.createObjectURL(blob);
      try {
        const a=document.createElement("a");a.href=url;
        a.download=res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "requirements."+(format==="pdf"?"pdf":"md");
        a.click();
      } finally {window.setTimeout(()=>URL.revokeObjectURL(url),60000);}
      setFeedback({error:false,text:t("Download started")+" · "+name+" · "+label});
    } catch(error) {
      setFeedback({error:true,text:t(error instanceof Error && error.message==="Your session has expired. Sign in again." ? error.message : "Export failed. Please retry.")+" · "+name+" · "+label});
    } finally {lock.current=false;setPending("");}
  }
  return <section className="spec-export" aria-label={t("Export specification")}>
    {editions ? <label>{t("Edition to export")}<select disabled={!!pending} value={selected} onChange={e=>{setSelected(e.target.value);setFeedback(null);}}>
      <option value="">{t("Working specification")}</option>{editions.map(r=><option value={r.id} key={r.id}>{t("Approved edition")} · {editionDate(r.createdAt)} · {r.id.slice(0,8)}</option>)}</select></label> : <strong>{label}</strong>}
    <p>{t(edition?"Frozen selection and wording from the approval date.":"Current project inventory, including unapproved suggestions.")}</p>
    <div className="export-formats">{(["pdf","markdown"] as const).map(f=><button type="button" key={f} className="mini" disabled={!!pending} onClick={()=>download(f)}>{f==="pdf"?"PDF":"Markdown"}</button>)}</div>
    <div aria-live="polite" aria-atomic="true">{pending?t("Preparing download…")+" · "+pending:feedback && !feedback.error && feedback.text}</div>
    <div aria-live="assertive">{feedback?.error && feedback.text}</div>
  </section>;
}
