"use client";
import { ActionResponseError, actionResponses, readActionResponse } from "@/lib/action-response";
import { SpecificationExport, editionDate } from "./specification-export";
import { useRef, useState } from "react";
import "./workspace.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { reviewOptions } from "@/lib/specification-review";
import { useTranslator } from "./preferences";

type Props = {
  projectId: string; name: string; version: string; options: ReturnType<typeof reviewOptions>;
  history: { id: string; createdAt: string; reviewerId: string; decisions: unknown }[];
};
function toggle(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id];
}

export function SpecificationReviewForm({ projectId, name, version, options, history }: Props) {
  const t = useTranslator();
  const router = useRouter();
  const [included, setIncluded] = useState(options.requirements.filter(r => r.approved).map(r => r.identifier));
  const [merged, setMerged] = useState<string[]>([]);
  const [corrected, setCorrected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const activeGroups = options.groups.filter(g => merged.includes(g[0]));
  const hidden = new Set(activeGroups.flatMap(g => g.slice(1)));
  const representatives = activeGroups.map(g => g[0]);
  const selected = [...new Set([...included, ...representatives])].filter(id => !hidden.has(id));
  const titles = new Map(options.requirements.map(r => [r.identifier,r.title]));
  const dialog=useRef<HTMLDialogElement>(null);
  const inFlight=useRef(false);
  const excluded=options.requirements.filter(r=>!selected.includes(r.identifier));
  const pendingReview=options.requirements.filter(r=>selected.includes(r.identifier) && !r.approved);
  function selectionList(label:string, ids:string[]) {
    return <details><summary>{t(label)} <bdi>({ids.length})</bdi></summary>
      {ids.length ? <ul className="review-selection">{ids.map(id=><li key={id}><bdi dir="ltr">{id}</bdi> · <bdi>{titles.get(id)}</bdi></li>)}</ul>:<p>{t("None selected")}</p>}</details>;
  }
  async function approve() {
    if(inFlight.current || !dialog.current?.open) return;
    inFlight.current=true;
    setBusy(true);
    setMessage("");
    setErrorMessage("");
    try {
      const response = await fetch(`/api/projects/${projectId}/reviews`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, approved: true, selection: { included: selected, merged, corrected } }) });
      await readActionResponse(response, actionResponses.review);
      setMessage(t("Approved edition saved.")); router.refresh();
    } catch (error) { setErrorMessage(t(error instanceof ActionResponseError ? error.message : "That action could not be completed.")); }
    finally { inFlight.current=false;setBusy(false);dialog.current?.close(); }
  }
  return <section className="card card-pad ws-review">
    <Link href={`/app/projects/${projectId}`}><bdi>{name}</bdi></Link><h1>{t("Review specification")}</h1>
    <p>{t("Select the requirements and wording for a separate export. The original artifacts remain available.")}</p>
    <p>{t("This edition includes only links and quality findings that refer to included requirements.")}</p>
    <section id="export"><h2>{t("Export specification")}</h2><SpecificationExport projectId={projectId} editions={history}/></section>
    <h2>{t("Review the working specification")}</h2>
    <p>{t("The selection below applies to a new edition. Existing editions keep their saved contents.")}</p>
    <div className="review-counts"><span>{t("Included requirements")} <b>{selected.length}</b></span><span>{t("Excluded requirements")} <b>{excluded.length}</b></span>
    <span>{t("Included from draft")} <b>{pendingReview.length}</b></span></div>
    <details><summary>{t("Included requirements")} <bdi dir="ltr">({selected.length}/{options.requirements.length})</bdi></summary>
      {options.requirements.map(r => <div className="review-choice" key={r.identifier}><label><input type="checkbox"
        checked={selected.includes(r.identifier)} disabled={hidden.has(r.identifier) || representatives.includes(r.identifier)}
        onChange={() => setIncluded(toggle(included, r.identifier))} /> <bdi dir="ltr">{r.identifier}</bdi> · <bdi>{r.title}</bdi> <small>{t(r.approved?"Approved":"In review")}</small></label>
        <p dir="auto">{r.description}</p><ul>{r.criteria.map((c,i) => <li key={i} dir="auto">{c}</li>)}</ul></div>)}</details>
    <h2>{t("Exact duplicate groups")}</h2>
    {!options.groups.length && <p className="review-note">{t("No exact duplicate groups in this specification.")}</p>}
    <div className="ws-groups">{options.groups.map(group => {
      const representative=group[0];
      const active=merged.includes(representative);
      const count=group.filter(id=>selected.includes(id)).length;
      const projected=selected.length-count+(active ? group.filter(id=>included.includes(id)).length : 1);
      return <article className="ws-group" key={representative}>
        <p className="ws-group-label">{t("Representative requirement")}</p>
        <h3><bdi className="ws-id" dir="ltr">{representative}</bdi> <bdi>{titles.get(representative)}</bdi></h3>
        <dl><div><dt>{t("Affected requirements")}</dt><dd>{group.length}</dd></div>
        <div><dt>{t("Selected representative")}</dt><dd><bdi>{active?representative:t("None selected")}</bdi></dd></div>
        <div><dt>{t("Included from group")}</dt><dd>{count}</dd></div>
        <div><dt>{t("Edition total")}</dt><dd>{selected.length}</dd></div></dl>
        <label><input type="checkbox" checked={active} onChange={()=>setMerged(toggle(merged,representative))}/> {t("Use one representative in this edition")}</label>
        <p className="ws-consequence">{t(active?"Edition total if unchecked":"Edition total if checked")} · <bdi>{projected}</bdi></p>
        <details><summary>{t("Group members")} <bdi>({group.length})</bdi></summary>
        <ul>{group.map(id=><li key={id}><bdi className="ws-id" dir="ltr">{id}</bdi> <bdi>{titles.get(id)}</bdi></li>)}</ul></details>
      </article>;
    })}</div>
    <h2>{t("Story corrections")}</h2>
    {!options.stories.length && !options.overrides.length && <p className="review-note">{t("No wording decisions to review.")}</p>}
    {options.overrides.map(s => <div className="artifact" key={s.identifier}>
      <b>{s.identifier} · {t("Wording override")}</b><p dir="auto">{s.story}</p>
      <p>{t("The saved sentence is authoritative.")}</p></div>)}
    {options.stories.map(s => <div className="artifact" key={s.identifier}><b>{s.identifier}</b>
      <p>{t("Original")} · <bdi>{s.before}</bdi></p><p>{t("Proposed")} · <bdi>{s.after}</bdi></p>
      <label><input type="checkbox" checked={corrected.includes(s.identifier)} onChange={() => setCorrected(toggle(corrected,s.identifier))}/>
      {t("Use corrected wording in this edition")}</label></div>)}
    <p>{selected.length} {t("Included requirements")} · {merged.length} {t("Exact duplicate groups")} · {corrected.length} {t("Story corrections")}</p>
    <button type="button" disabled={busy} onClick={()=>dialog.current?.showModal()} className="button button-primary">{t("Review approval")}</button>
    <dialog ref={dialog} className="review-confirm" aria-labelledby="approval-title" onCancel={e=>{if(inFlight.current)e.preventDefault();}}>
      <h2 id="approval-title">{t("Confirm edition approval")}</h2>
      <p>{t("Approval freezes the listed requirements and wording for export. Working requirement statuses stay unchanged.")}</p>
      {selectionList("Included requirements",selected)}{selectionList("Excluded requirements",excluded.map(r=>r.identifier))}
      {selectionList("Included from draft",pendingReview.map(r=>r.identifier))}
      <p>{t("Exact duplicate groups")} · {merged.length}　{t("Story corrections")} · {corrected.length}</p>
      <div className="review-actions"><button type="button" className="mini" disabled={busy} onClick={()=>dialog.current?.close()}>{t("Cancel")}</button>
      <button type="button" disabled={busy} className="button button-primary" onClick={approve}>{t(busy?"Saving…":"Approve and save edition")}</button></div></dialog>
    <div role="status">{message && <p className="feedback" data-tone="success">{message}</p>}</div>
    <div role="alert">{errorMessage && <p className="form-error">{errorMessage}</p>}</div>
    <h2>{t("Approved editions")}</h2>
    {!history.length && <p className="review-note">{t("Approved editions appear here after confirmation.")}</p>}
    {history.map(r => <div className="artifact" key={r.id}><strong>{t("Approved edition")}</strong> · <time dateTime={r.createdAt} dir="ltr">{editionDate(r.createdAt)}</time> · <bdi>{r.id.slice(0,8)}</bdi>
      <details><summary>{t("Approval record")}</summary><p>{t("Reviewer")} · {r.reviewerId}</p>
        <pre dir="ltr" style={{whiteSpace:"pre-wrap"}}>{JSON.stringify(r.decisions,null,2)}</pre></details></div>)}
  </section>;
}
