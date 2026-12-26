"use client";
import { useTranslator } from "./preferences";
import { Sparkles } from "lucide-react";

export function Brand() {
  const t = useTranslator();
  return <div className="brand"><span className="brand-mark"><Sparkles size={17} /></span><span className="brand-wordmark">ReqWise AI<small>{t("Aqaba University of Technology")}</small></span></div>;
}
