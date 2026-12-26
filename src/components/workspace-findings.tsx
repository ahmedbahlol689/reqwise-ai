"use client";
import { useState } from "react";
import { qualityReferences } from "@/lib/quality-references";
import { EXACT_DUPLICATE_GROUP } from "@/lib/requirement-identity";
import { useTranslator } from "./preferences";
import type { WorkspaceProject } from "./workspace-client";

export function WorkspaceFindings({project,navigate}:{project:WorkspaceProject; navigate:(id:string)=>void}) {
  const t = useTranslator();
  const [query,setQuery] = useState("");
  const [severity,setSeverity] = useState("");
  const [type,setType] = useState("");
  const [page,setPage] = useState(0);
  const targets = new Map<string,string>();
  for (const row of project.requirements) targets.set(row.identifier,"requirement-"+row.id);
  for (const row of project.userStories) targets.set(row.identifier,"story-"+row.id);
  for (const row of project.useCases) targets.set(row.identifier,"case-"+row.id);
  const requirementLabels = new Map(project.requirements.map(r=>[r.id,r.identifier]));
  const issues = project.qualityIssues;
  const rows = issues.map(issue=>{
    const primary = issue.requirementId && requirementLabels.get(issue.requirementId);
    const refs = Array.from(new Set([...(primary ? [primary] : []),...qualityReferences(issue)]));
    return {issue,refs};
  });
  const needle = query.trim().toLocaleLowerCase();
  const matched = rows.filter(({issue,refs})=>(!severity || issue.severity===severity) && (!type || issue.issueType===type) &&
    [issue.identifier,t(issue.issueType),t(issue.explanation),t(issue.whyItMatters),t(issue.suggestion),issue.evidence && t(issue.evidence),issue.improvedWording,...refs]
      .some(value=>value?.toLocaleLowerCase().includes(needle)));
  const pages = Math.ceil(matched.length/10);
  const current = Math.min(page,Math.max(0,pages-1));
  function clear() {setSeverity("");setType("");setQuery("");setPage(0);}
  return <div className="engineering-view">
    <div className="engineering-tools"><label>{t("Search findings")}<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
      <label>{t("Severity")}<select value={severity} onChange={e=>{setSeverity(e.target.value);setPage(0);}}>
        <option value="">{t("All severities")}</option>{["CRITICAL","HIGH","MEDIUM","LOW"].map(s=><option key={s} value={s}>{t(s.toLowerCase())}</option>)}</select></label>
      <label>{t("Finding type")}<select value={type} onChange={e=>{setType(e.target.value);setPage(0);}}>
        <option value="">{t("All types")}</option>{Array.from(new Set(issues.map(i=>i.issueType))).map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label>
    </div><div className="engineering-count" role="status">{t("Matching findings")} <bdi>{matched.length} / {issues.length}</bdi>
      {(query || severity || type) && <button className="mini" onClick={clear}>{t("Clear filters")}</button>}</div>
    {!matched.length && <p className="ws-empty">{t("No findings match these filters.")}</p>}
    {matched.slice(current*10,current*10+10).map(({issue,refs})=><article className="finding-row" key={issue.id}>
      <header><bdi className="ws-id" dir="ltr">{issue.identifier}</bdi><h3>{t(issue.issueType)}</h3>
        <span className={"pill "+(["CRITICAL","HIGH"].includes(issue.severity)?"pill-danger":"pill-warn")}>{t(issue.severity.toLowerCase())}</span></header>
      <p dir="auto">{t(issue.explanation)}</p><p className="finding-impact"><strong>{t("Impact")}</strong> <bdi>{t(issue.whyItMatters)}</bdi></p>
      {refs.length>0 && <div className="finding-refs"><strong>{t(issue.issueType===EXACT_DUPLICATE_GROUP?"Group members":"Affected artifacts")}</strong>
        {refs.map(ref=>{const dest=targets.get(ref);return dest ? <button key={ref} className="mini" dir="ltr" onClick={()=>navigate(dest)}>{ref}</button>:<bdi key={ref}>{ref}</bdi>;})}</div>}
      <details><summary>{t("Evidence and recommendation")}</summary>
        {issue.evidence && <p><strong>{t("Evidence:")}</strong> <bdi>{t(issue.evidence)}</bdi></p>}
        <p><strong>{t("Suggested improvement:")}</strong> <bdi>{t(issue.suggestion)}</bdi></p>
        {issue.improvedWording && <p><strong>{t("Possible wording:")}</strong> <bdi>{issue.improvedWording}</bdi></p>}</details>
    </article>)}
    {pages>1 && <nav className="engineering-pager" aria-label={t("Finding pages")}><button className="mini" disabled={!current} onClick={()=>setPage(current-1)}>{t("Previous")}</button>
      <span>{t("Page")} <bdi>{current+1} / {pages}</bdi></span><button className="mini" disabled={current+1===pages} onClick={()=>setPage(current+1)}>{t("Next")}</button></nav>}
  </div>;
}
