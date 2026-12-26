"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslator } from "./preferences";
import type { WorkspaceProject } from "./workspace-client";

export type EditTarget =
  | { kind:"requirements"; item:WorkspaceProject["requirements"][number] }
  | { kind:"stories"; item:WorkspaceProject["userStories"][number] }
  | { kind:"use-cases"; item:WorkspaceProject["useCases"][number] };

export const flowSections = [
  ["preconditions","Preconditions"], ["mainFlow","Main flow"], ["alternativeFlows","Alternative flows"],
  ["exceptionFlows","Exception flows"], ["postconditions","Postconditions"],
] as const;

type Field = { key:string; label:string; value:unknown; list?:boolean; required?:boolean; short?:boolean };
function fields(target:EditTarget):Field[] {
  if (target.kind === "stories") return [
    {key:"story",label:"Story wording",value:target.item.story,required:true},
    {key:"acceptanceCriteria",label:"Acceptance criteria",value:target.item.acceptanceCriteria,list:true},
  ];
  if (target.kind === "requirements") return [
    {key:"title",label:"Requirement title",value:target.item.title,short:true,required:true},
    {key:"description",label:"Requirement description",value:target.item.description},
  ];
  return [
    {key:"name",label:"Use-case title",value:target.item.name,short:true,required:true},
    {key:"description",label:"Use-case description",value:target.item.description},
    ...flowSections.map(([key,label]) => ({key,label,value:target.item[key],list:true})),
  ];
}

function OrderedField({field, values}:{field:Field;values:string[]}) {
  const t = useTranslator();
  const [entries,setEntries] = useState(() => values.map((value,id) => ({id,value})));
  const next = useRef(entries.length);
  const added = useRef<number|null>(null);
  return <fieldset className="editor-list"><legend>{t(field.label)}</legend>
    {entries.map((entry,i) => <div className="editor-entry" key={entry.id}>
      <label><span>{i+1}</span><textarea aria-label={t(field.label)+" "+(i+1)} ref={node=>{if (node && added.current===entry.id) {added.current=null;node.focus();}}} dir="auto" name={field.key} defaultValue={entry.value} rows={2}/></label>
      <button type="button" className="mini" aria-label={t("Remove item")+" Â· "+t(field.label)+" "+(i+1)}
        onClick={() => setEntries(entries.filter(item => item.id !== entry.id))}>{t("Remove item")}</button>
    </div>)}
    <button type="button" className="mini" onClick={() => {const id=next.current++; added.current=id; setEntries([...entries,{id,value:""}]);}}>{t("Add item")}</button>
  </fieldset>;
}

export function ArtifactEditor({target,pending,error,onCancel,onSave}:{
  target:EditTarget;pending:boolean;error:string;onCancel:()=>void;onSave:(changes:Record<string,unknown>)=>void;
}) {
  const t = useTranslator();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [validation,setValidation] = useState("");
  const [discard,setDiscard] = useState(false);
  const inputs = fields(target);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => {
      node.close();
    };
  },[]);
  function changes(values = new FormData(form.current!)) {
    const result:Record<string,unknown> = {};
    for (const field of inputs) {
      // Preserve legacy JSON verbatim when it cannot be represented as a string list.
      if (field.list && !(Array.isArray(field.value) && field.value.every(v=>typeof v==="string"))) continue;
      const value = field.list ? values.getAll(field.key) : values.get(field.key);
      // HTML text controls normalize CRLF. Leave an untouched server value byte-for-byte intact.
      const normalize = (text:string) => text.replace(/\r\n?/g,"\n");
      const baseline = Array.isArray(field.value) ? field.value.map(normalize) : normalize(String(field.value));
      if (JSON.stringify(value) !== JSON.stringify(baseline)) result[field.key] = value;
    }
    return result;
  }
  function cancel() {
    if (pending) return;
    if (Object.keys(changes()).length) setDiscard(true);
    else onCancel();
  }
  const heading = target.kind==="requirements" ? "Edit requirement" : target.kind==="stories" ? "Edit user story" : "Edit use case";
  return <dialog ref={dialog} className="artifact-editor" aria-labelledby={titleId}
    onCancel={event=>{event.preventDefault(); if(discard)setDiscard(false); else cancel();}}>
    <form ref={form} noValidate onChange={()=>setValidation("")} onSubmit={event=>{
      event.preventDefault();
      if (pending || discard) return;
      const values = new FormData(event.currentTarget);
      const patch = changes(values);
      for (const field of inputs) {
        const value = values.get(field.key);
        if (field.required && !String(value ?? "").trim()) {
          setValidation(t(field.label)+" Â· "+t("This field is required."));
          event.currentTarget.querySelector<HTMLElement>(`[name="${field.key}"]`)?.focus();
          return;
        }
        if (Array.isArray(patch[field.key]) && (patch[field.key] as string[]).some(s=>!s.trim())) {
          setValidation(t(field.label)+" Â· "+t("Enter text or remove the empty item."));
          const blank = Array.from(event.currentTarget.querySelectorAll<HTMLTextAreaElement>(`textarea[name="${field.key}"]`)).find(e=>!e.value.trim());
          blank?.focus(); return;
        }
      }
      if (!Object.keys(patch).length) {onCancel();return;}
      if (target.kind==="stories") patch.expectedStory=target.item.story;
      setValidation("");
      onSave(patch);
    }}>
      <header><bdi className="ws-id" dir="ltr">{target.item.identifier}</bdi><h2 id={titleId}>{t(heading)}</h2>
        {target.kind==="stories" && <p>{t("Role:")} <bdi>{target.item.role}</bdi> Â· {t("The saved sentence is authoritative.")}</p>}
        {target.kind==="use-cases" && <p>{t("Primary:")} <bdi>{target.item.primaryActor}</bdi></p>}
        {target.kind==="requirements" && <p>{t(target.item.type==="FUNCTIONAL"?"Functional requirements":"Non-functional requirements")} Â· {t(target.item.isApproved?"Approved":"In review")}</p>}
      </header>
      <div className="editor-scroll"><fieldset className="editor-fields" disabled={pending || discard}>
        {inputs.map(f=>f.list ? Array.isArray(f.value) && f.value.every(v=>typeof v==="string")
          ? <OrderedField key={f.key} field={f} values={f.value}/>
          : <p key={f.key}>{t(f.label)} Â· {t("Original data retained")}</p>
          : <label key={f.key} className="editor-field"><span>{t(f.label)} <small>{t(f.required?"Required":"Optional")}</small></span>
              {f.short ? <input name={f.key} dir="auto" required={f.required} defaultValue={String(f.value)}/> :
                <textarea name={f.key} dir="auto" rows={3} required={f.required} defaultValue={String(f.value)}/>}</label>)}
      </fieldset></div>
      <footer><div role="alert">{(validation || error) && <p className="form-error">{validation || error}</p>}</div>
        {discard ? <div role="group" aria-label={t("Discard unsaved changes?")}><strong>{t("Discard unsaved changes?")}</strong>
          <div className="editor-buttons"><button autoFocus type="button" className="button button-secondary" onClick={()=>setDiscard(false)}>{t("Keep editing")}</button>
          <button type="button" className="button button-danger" onClick={onCancel}>{t("Discard changes")}</button></div></div>
          : <div className="editor-buttons"><button type="button" disabled={pending} className="button button-secondary" onClick={cancel}>{t("Cancel")}</button>
            <button className="button button-primary" disabled={pending}>{t(pending?"Savingâ€¦":"Save")}</button></div>}
      </footer>
    </form>
  </dialog>;
}
