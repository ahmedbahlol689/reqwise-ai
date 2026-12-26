"use client";
import {localizeInvalidField,clearFieldValidity} from "@/lib/form-validation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect,useRef,useState } from "react";
import { Ellipsis } from "lucide-react";
import { useTranslator } from "./preferences";

const projectFields=[
  ["name","Project name",140],["description","Project description",12000],["objectives","Objectives",6000],
  ["scope","Scope",6000],["targetUsers","Target users",2000],["domain","Domain",120],["technologyPreferences","Technology preferences",2000]
] as const;
export type ProjectBrief={id:string;status:string;name:string;description:string;domain:string|null;scope:string|null;objectives:string|null;targetUsers:string|null;technologyPreferences:string|null};
type Action="Edit project"|"Archive project"|"Restore project"|"Activate project"|"Delete project";
export function ProjectActions({project}:{project:ProjectBrief}){
  const t=useTranslator(),router=useRouter();
  const menu=useRef<HTMLDetailsElement>(null),dialog=useRef<HTMLDialogElement>(null),lock=useRef(false);
  const [action,setAction]=useState<Action|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  useEffect(()=>{
    function outside(e:PointerEvent){if(menu.current&&!menu.current.contains(e.target as Node))menu.current.open=false;}
    document.addEventListener("pointerdown",outside);return ()=>document.removeEventListener("pointerdown",outside);
  },[]);
  useEffect(()=>{if(action)dialog.current?.showModal();},[action]);
  function open(next:Action){if(menu.current)menu.current.open=false;setError("");setAction(next);}
  const actions:Action[]=["Edit project",...(project.status==="DRAFT"?["Activate project" as const]:[]),project.status==="ARCHIVED"?"Restore project":"Archive project","Delete project"];
  async function submit(form:HTMLFormElement){
    if(lock.current||!action)return;
    const values=new FormData(form);
    const patch=action==="Edit project"?Object.fromEntries(projectFields.filter(([key])=>values.get(key)!==(project[key]??"")).map(([key])=>[key,values.get(key)])):{status:action==="Archive project"?"ARCHIVED":"ACTIVE"};
    if(action==="Edit project"&&!Object.keys(patch).length){dialog.current?.close();return;}
    lock.current=true;setBusy(true);setError("");
    try{
      const deleting=action==="Delete project";
      const res=await fetch("/api/projects/"+project.id,deleting?{method:"DELETE"}:{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(patch)});
      if(res.status===401)throw new Error("Your session has expired. Sign in again.");
      if(!res.ok)throw new Error("That action could not be completed.");
      const result=await res.json();if(deleting?result.ok!==true:result.project?.id!==project.id)throw new Error();
      dialog.current?.close();router.refresh();
    }catch(e){setError(t(e instanceof Error&&e.message==="Your session has expired. Sign in again."?e.message:"That action could not be completed."));}
    finally{lock.current=false;setBusy(false);}
  }
  return <div className="directory-actions"><details ref={menu} onKeyDown={e=>{if(e.key==="Escape"&&menu.current){menu.current.open=false;menu.current.querySelector("summary")?.focus();}}}>
    <summary aria-label={t("Project actions")+" · "+project.name}><Ellipsis size={18}/></summary>
    <div className="directory-menu"><Link href={"/app/projects/"+project.id}>{t("Open project")}</Link>{actions.map(a=><button type="button" key={a} onClick={()=>open(a)}>{t(a)}</button>)}</div></details>
    {action && <dialog className="project-dialog" ref={dialog} aria-labelledby={"action-"+project.id} onClose={()=>{setAction(null);menu.current?.querySelector("summary")?.focus();}} onCancel={e=>{if(lock.current)e.preventDefault();}}>
      <form onInvalidCapture={localizeInvalidField} onInputCapture={clearFieldValidity} onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}><h2 id={"action-"+project.id}>{t(action)}</h2><p><bdi>{project.name}</bdi></p>
      {action==="Edit project"?<fieldset disabled={busy}>{projectFields.map(([key,label,max])=><label key={key}>{t(label)}{["name","description"].includes(key)?" *":""}
        {key==="name"||key==="domain"?<input name={key} dir="auto" required={key==="name"} minLength={key==="name"?2:undefined} maxLength={max} defaultValue={project[key]??""}/>:
        <textarea name={key} dir="auto" required={key==="description"} minLength={key==="description"?20:undefined} maxLength={max} defaultValue={project[key]??""}/>}</label>)}</fieldset>:
      <p>{t(action==="Delete project"?"Permanently delete this project, its artifacts and approved editions?":action==="Archive project"?"Move this project to the archive and keep its artifacts and editions?":"Move this project to Active and keep its artifacts and editions?")}</p>}
      {error&&<p role="alert">{error}</p>}<footer><button className="mini" type="button" disabled={busy} onClick={()=>dialog.current?.close()}>{t("Cancel")}</button>
      <button className={"button "+(action==="Delete project"?"button-danger":"button-primary")} disabled={busy}>{t(busy?"Saving…":action==="Edit project"?"Save":action)}</button></footer></form></dialog>}
    </div>;
}
