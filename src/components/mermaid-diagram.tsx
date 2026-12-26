"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslator } from "./preferences";

export function MermaidDiagram({source}:{source:string}) {
  const t=useTranslator();
  const id=useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const [drawing,setDrawing]=useState<{source:string;svg:string;ratio:number;error:string}|null>(null);
  const [zoom,setZoom]=useState(1);
  const [expanded,setExpanded]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const expandButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    let active=true;
    async function render() {
      try {
        const mermaid=(await import("mermaid")).default;
        if (!active) return;
        mermaid.initialize({startOnLoad:false,securityLevel:"strict",suppressErrorRendering:true,theme:"base",
          themeVariables:{primaryColor:"#e6edfb",primaryTextColor:"#16263e",primaryBorderColor:"#46648c",lineColor:"#465970",fontFamily:"Arial"}});
        const {svg}=await mermaid.render("reqwise-"+id,source);
        const viewBox=new DOMParser().parseFromString(svg,"image/svg+xml").documentElement.getAttribute("viewBox")?.split(/\s+/).map(Number);
        const ratio=viewBox && viewBox[2]>0 && viewBox[3]>0 ? viewBox[2]/viewBox[3] : 1;
        if(active) setDrawing({source,svg,ratio,error:""});
      } catch(error) {
        if(active) setDrawing({source,svg:"",ratio:1,error:error instanceof Error ? error.message : String(error)});
      }
    }
    void render();
    return ()=>{active=false;};
  },[id,source]);
  useEffect(()=>{if(expanded) dialog.current?.showModal();},[expanded]);
  const ready=drawing?.source===source && !!drawing.svg;
  const controls=<div className="diagram-tools">
    <button type="button" className="mini" disabled={!ready || zoom<=0.5} onClick={()=>setZoom(z=>Math.max(.5,z-.25))}>{t("Zoom out")}</button>
    <output dir="ltr">{Math.round(zoom*100)}%</output>
    <button type="button" className="mini" disabled={!ready || zoom>=4} onClick={()=>setZoom(z=>Math.min(4,z+.25))}>{t("Zoom in")}</button>
    <button type="button" className="mini" disabled={!ready} onClick={()=>setZoom(1)}>{t("Fit diagram")}</button>
    {expanded?<button className="mini" onClick={()=>dialog.current?.close()}>{t("Close")}</button>:
      <button className="mini" ref={expandButton} disabled={!ready} onClick={()=>setExpanded(true)}>{t("Full view")}</button>}</div>;
  const view=<>{controls}{drawing?.source!==source ? <p role="status">{t("Rendering diagram…")}</p> : drawing.error ?
    <div className="diagram-error" role="status"><p>{t("Diagram unavailable. Check the Mermaid source below.")}</p>
      <details><summary>{t("Parser details")}</summary><pre dir="auto">{drawing.error}</pre></details></div> :
    <div className="diagram-frame"><div className="mermaid-wrap diagram-surface" dir="ltr" role="region" aria-label={t("UML use case diagram")} tabIndex={0}>
      <div role="img" aria-label={t("UML use case diagram")} style={{width:`calc(min(100cqw, ${drawing.ratio*100}cqh) * ${zoom})`}} dangerouslySetInnerHTML={{__html:drawing.svg}}/></div></div>}</>;
  return expanded?<dialog ref={dialog} className="diagram-dialog" aria-label={t("Full view")} onClose={()=>{setExpanded(false);requestAnimationFrame(()=>expandButton.current?.focus());}}>{view}</dialog>:view;
}
