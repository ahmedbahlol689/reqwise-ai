"use client";
import {localizeInvalidField,clearFieldValidity} from "@/lib/form-validation";
import { ActionResponseError, actionResponses, readActionResponse } from "@/lib/action-response";
import { useTranslator } from "@/components/preferences";

import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import Link from "next/link";

export function ProjectForm() {
  const t = useTranslator();
const router = useRouter(); const [error,setError] = useState(""); const [busy,setBusy] = useState(false);
  const intent = useRef<string | null>(null);
  const submitting = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      intent.current ??= crypto.randomUUID();
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/projects", {method:"POST",
        headers:{"Content-Type":"application/json","Idempotency-Key":intent.current},
        body:JSON.stringify(Object.fromEntries(form.entries()))});
      const result = await readActionResponse(response, actionResponses.project);
      router.push(`/app/projects/${result.project.id}`);
      router.refresh();
    } catch (error) {
      setError(t(error instanceof ActionResponseError ? error.message : "The project could not be created."));
      submitting.current = false;
      setBusy(false);
    }
  }
  return <div className="form-card"><div className="topbar"><div><p className="eyebrow">{t("New project")}</p><h1>{t("Frame the project before AI helps")}</h1><p className="subtle">{t("A precise brief produces more useful requirements. You can enrich it later.")}</p></div><Link className="button button-secondary" href="/app/projects"><ArrowLeft size={15} />{t("All projects")}</Link></div><div className="card card-pad"><div className="notice"><Info aria-hidden="true" size={16} style={{ verticalAlign:"-2px", marginInlineEnd:6 }} />{t("AI-generated artifacts are reviewable suggestions, not approved specifications.")}</div><form onInvalidCapture={localizeInvalidField} onInputCapture={clearFieldValidity} onSubmit={submit}><div className="form-grid"><div className="field"><label htmlFor="name">{t("Project name *")}</label><input id="name" name="name" required minLength={2} placeholder={t("e.g. Campus support portal")} /></div><div className="field"><label htmlFor="domain">{t("Domain or industry")}</label><input id="domain" name="domain" placeholder={t("e.g. Education")} /></div></div><div className="field"><label htmlFor="description">{t("Project description *")}</label><textarea id="description" name="description" required minLength={20} placeholder={t("Explain the problem, core workflows, users, and intended outcome…")} /></div><div className="form-grid"><div className="field"><label htmlFor="objectives">{t("Objectives")}</label><textarea id="objectives" name="objectives" placeholder={t("What outcomes define success?")} /></div><div className="field"><label htmlFor="scope">{t("Scope")}</label><textarea id="scope" name="scope" placeholder={t("What is included or explicitly excluded?")} /></div><div className="field"><label htmlFor="targetUsers">{t("Target users")}</label><input id="targetUsers" name="targetUsers" placeholder={t("e.g. Students and support staff")} /></div><div className="field"><label htmlFor="technologyPreferences">{t("Technology preferences")}</label><input id="technologyPreferences" name="technologyPreferences" placeholder={t("Optional constraints or preferences")} /></div></div>{error && <div className="form-error" role="alert">{error}</div>}<div style={{ display:"flex", justifyContent:"flex-end", marginTop:22 }}><button disabled={busy} className="button button-primary">{busy ? t("Creating…") : t("Create project")}<ArrowRight size={15} /></button></div></form></div></div>;
}
