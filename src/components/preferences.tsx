"use client";
import { createContext, useContext, useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Globe, Moon, Sun } from "lucide-react";
import { translator, type Language } from "@/lib/ui-language";

type Settings = { language: Language; theme: "light" | "dark" };
const PreferenceChange = createContext<(value:Settings)=>void>(()=>{});
const DisplayContext = createContext<Settings>({ language: "en", theme: "light" });
export function useTranslator() { return translator(useContext(DisplayContext).language); }

function persistPreference(name: keyof Settings, value: string) {
  document.cookie = `rq-${name}=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function Preferences({ language, theme, children }: Settings & { children: React.ReactNode }) {
  const [settings,setSettings]=useOptimistic({language,theme}, (_:Settings,next:Settings)=>next);
  return <PreferenceChange.Provider value={setSettings}><DisplayContext.Provider value={settings}>{children}</DisplayContext.Provider></PreferenceChange.Provider>;
}

export function DisplayPreferences() {
  const { language, theme } = useContext(DisplayContext);
  const ar = language === "ar";
  const title = ar ? "اللغة" : "Language";
  const themeLabel=theme==="dark" ? (ar?"التبديل إلى المظهر الفاتح":"Switch to light theme") : (ar?"التبديل إلى المظهر الداكن":"Switch to dark theme");
  const change=useContext(PreferenceChange);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLInputElement>("input:checked")?.focus();
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function setPreference(name: keyof Settings, value: string) {
    persistPreference(name, value);
    if(name==="language"){document.documentElement.lang=value;document.documentElement.dir=value==="ar"?"rtl":"ltr";}
    else document.documentElement.dataset.theme=value;
    startTransition(()=>{change({language,theme,[name]:value});router.refresh();});
  }

  return <div className="display-prefs" ref={root}
    onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} type="button" className="prefs-trigger" aria-expanded={open}
      aria-controls={id} aria-label={title+" · "+(ar?"العربية":"English")} title={title} onClick={() => setOpen(!open)}>
      <Globe size={16} aria-hidden="true"/><bdi>{ar?"ع":"EN"}</bdi>
    </button>
    <button type="button" className="prefs-trigger" aria-label={themeLabel} title={themeLabel} onClick={()=>{setOpen(false);setPreference("theme",theme==="light"?"dark":"light");}}>
      {theme==="light"?<Sun size={16}/>:<Moon size={16}/>}</button>
    <div id={id} className="prefs-panel" hidden={!open} aria-busy={pending}>
      <fieldset><legend>{ar ? "اللغة" : "Language"}</legend>
        <div className="prefs-options">{(["en","ar"] as const).map(value =>
          <label key={value}><input type="radio" name={id+"-language"} value={value}
            checked={language===value} onChange={()=>{setPreference("language",value);setOpen(false);trigger.current?.focus();}} onClick={()=>{if(value===language){setOpen(false);trigger.current?.focus();}}}/>
            <bdi lang={value}>{value==="en" ? "English" : "العربية"}</bdi></label>)}</div>
      </fieldset>
    </div>
  </div>;
}
