"use client";
import { useState } from "react";
import { useTranslator } from "./preferences";
import type { WorkspaceProject } from "./workspace-client";

export function WorkspaceTrace({project,navigate}:{project:WorkspaceProject; navigate:(id:string)=>void}) {
  const t=useTranslator();
  const [filter,setFilter]=useState<"All"|"Mapped"|"Unmapped">("All");
  const [kind,setKind]=useState("");
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(0);
  const targets=new Map<string,{id:string;label:string;kind:"stories"|"cases";text:string}>([...project.userStories.map(s=>[s.id,{id:"story-"+s.id,label:s.identifier,kind:"stories",text:s.story}] as const),
    ...project.useCases.map(u=>[u.id,{id:"case-"+u.id,label:u.identifier,kind:"cases",text:u.name}] as const)]);
  const refs=new Map<string,Set<string>>();
  for(const link of project.traceabilityLinks){
    const ids=refs.get(link.requirementId) ?? new Set<string>();
    for(const id of [link.userStoryId,link.useCaseId]) if(id && targets.has(id)) ids.add(id);
    refs.set(link.requirementId,ids);
  }
  const mapped=project.requirements.filter(r=>refs.get(r.id)?.size).length;
  const counts={All:project.requirements.length,Mapped:mapped,Unmapped:project.requirements.length-mapped};
  const needle=query.trim().toLocaleLowerCase();
  const rows=project.requirements.map(req=>({req,links:Array.from(refs.get(req.id)??[],id=>targets.get(id)!)}))
    .filter(({req,links})=>(filter==="All" || (filter==="Mapped")===(links.length>0)) &&
      (!kind || links.some(link=>link.kind===kind)) && [req.identifier,req.title,...links.flatMap(link=>[link.label,link.text])].some(v=>v.toLocaleLowerCase().includes(needle)));
  const pages=Math.ceil(rows.length/15);
  const current=Math.min(page,Math.max(0,pages-1));
  function link(id:string,label:string) {
    return <a key={id} href={"#"+id} onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey) navigate(id);}}><bdi dir="ltr">{label}</bdi></a>;
  }
  return <div className="engineering-view"><div className="engineering-tools">
    <label>{t("Search relationships")}<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
    <label>{t("Linked artifact type")}<select value={kind} onChange={e=>{setKind(e.target.value);setPage(0);}}><option value="">{t("All types")}</option>
      <option value="stories">{t("User stories")}</option><option value="cases">{t("Use cases")}</option></select></label></div>
    <div className="ws-filters" role="group" aria-label={t("Mapping filter")}>
      {(["All","Mapped","Unmapped"] as const).map(mode=><button key={mode} aria-pressed={mode===filter} onClick={()=>{setFilter(mode);setPage(0);}}>{t(mode)} <bdi>{counts[mode]}</bdi></button>)}</div>
    <div className="engineering-count" role="status">{t("Matching requirements")} <bdi>{rows.length} / {counts.All}</bdi>
      {(kind || query || filter!=="All") && <button className="mini" onClick={()=>{setQuery("");setFilter("All");setKind("");setPage(0);}}>{t("Clear filters")}</button>}</div>
    {!rows.length?<p className="ws-empty">{t("No requirements match this filter.")}</p>:<table className="ws-trace"><thead><tr><th scope="col">{t("Requirements")}</th><th scope="col">{t("Linked artifacts")}</th></tr></thead>
      <tbody>{rows.slice(current*15,current*15+15).map(({req,links})=><tr key={req.id}><th scope="row">{link("requirement-"+req.id,req.identifier)} <bdi>{req.title}</bdi></th>
        <td>{!links.length?<span className="ws-unmapped">{t("Unmapped")}</span>:(["stories","cases"] as const).map(k=>{
          const group=links.filter(l=>l.kind===k);
          return group.length>0 && <div className="ws-links" key={k}><strong>{t(k==="stories"?"User stories":"Use cases")}</strong>{group.map(l=>link(l.id,l.label))}</div>;
        })}</td></tr>)}</tbody></table>}
    {pages>1 && <nav className="engineering-pager" aria-label={t("Relationship pages")}><button className="mini" disabled={!current} onClick={()=>setPage(current-1)}>{t("Previous")}</button>
      <span>{t("Page")} <bdi>{current+1} / {pages}</bdi></span><button className="mini" disabled={current+1===pages} onClick={()=>setPage(current+1)}>{t("Next")}</button></nav>}</div>;
}
