"use client";
import {localizeInvalidField,clearFieldValidity} from "@/lib/form-validation";
import { DisplayPreferences, useTranslator } from "@/components/preferences";


import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Brand } from "@/components/brand";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const t = useTranslator();
const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const isRegister = mode === "register";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true); setError("");
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    try {
      const response = await fetch(`/api/auth/${isRegister ? "register" : "login"}`, { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result?.user?.id) {
        setError(t(typeof result?.error === "string" ? result.error : "We could not complete that request."));
        submitting.current = false; setBusy(false);
        return;
      }
      router.replace("/app"); router.refresh();
    } catch {
      setError(t("Unable to connect. Check your connection and try again."));
      submitting.current = false; setBusy(false);
    }
  }
  return <main className="auth-page">
    <section className="auth-form-wrap"><div className="auth-brand"><Brand /><DisplayPreferences /></div><div className="card auth-form"><p className="eyebrow">{isRegister ? t("Create workspace") : t("Welcome back")}</p><h1>{isRegister ? t("Create your workspace") : t("Sign in to ReqWise")}</h1><p className="subtle">{isRegister ? t("Create your account to begin a new requirements baseline.") : t("Continue where your requirements work left off.")}</p>
      <form onInvalidCapture={localizeInvalidField} onInputCapture={clearFieldValidity} onSubmit={submit}>{isRegister && <div className="field"><label htmlFor="name">{t("Your name")}</label><input id="name" name="name" autoComplete="name" required minLength={2} placeholder={t("Alex Morgan")} /></div>}<div className="field"><label htmlFor="email">{t("Email address")}</label><input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></div><div className="field"><label htmlFor="password">{t("Password")}</label><input id="password" name="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} required minLength={8} placeholder={t("At least 8 characters")} /></div>{error && <div className="form-error" role="alert">{error}</div>}<button className="button button-primary" style={{ width:"100%", marginTop:20 }} disabled={busy}>{busy ? t("Please wait…") : isRegister ? t("Create account") : t("Sign in")}<ArrowRight size={15} /></button></form>
      <p className="form-help">{isRegister ? t("Already have an account?") : t("New to ReqWise?")} <Link href={isRegister ? "/login" : "/register"}>{isRegister ? t("Sign in") : t("Create an account")}</Link></p>
    </div><p className="faculty">{t("Faculty of Information Technology")} · {t("Department of Software Engineering")}</p></section>
  </main>;
}
