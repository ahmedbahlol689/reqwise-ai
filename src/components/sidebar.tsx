"use client";
import { DisplayPreferences, useTranslator } from "@/components/preferences";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FolderKanban, LayoutDashboard, LogOut, Menu, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";

const destinations = [
  { href:"/app", label:"Overview", icon:LayoutDashboard },
  { href:"/app/projects", label:"Projects", icon:FolderKanban },
  { href:"/app/projects/new", label:"New project", icon:Plus },
];

export function Sidebar({ user }: { user: { name: string; email: string } }) {
  const t = useTranslator();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    function dismiss(event: PointerEvent) {
      if (!sidebar.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [menuOpen]);

  const logoutInFlight = useRef(false);
  const [signingOut,setSigningOut] = useState(false);
  const [logoutError,setLogoutError] = useState(false);
  async function logout() {
    if (logoutInFlight.current) return;
    logoutInFlight.current = true;
    setSigningOut(true); setLogoutError(false);
    try {
      const response = await fetch("/api/auth/logout", {method:"POST"});
      if (!response.ok || (await response.json()).ok !== true) throw new Error("Logout failed");
      router.replace("/"); router.refresh();
    } catch {
      logoutInFlight.current = false;
      setSigningOut(false); setLogoutError(true);
    }
  }
  return <aside ref={sidebar} className={`sidebar product-nav${menuOpen ? " is-open" : ""}`}
    onBlur={event => {if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);}}
    onKeyDown={event => {if (event.key === "Escape" && menuOpen) {setMenuOpen(false); menuToggle.current?.focus();}}}>
    <div className="sidebar-header"><Brand/><DisplayPreferences/>
      <button ref={menuToggle} type="button" className="mobile-nav-toggle" aria-label={t(menuOpen ? "Close navigation menu" : "Open navigation menu")}
        aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(open => !open)}>
        {menuOpen ? <X aria-hidden="true" size={19}/> : <Menu aria-hidden="true" size={19}/>}
      </button>
    </div>
    <div id="workspace-navigation" className="sidebar-content">
      <div><p className="sidebar-label">{t("Workspace")}</p>
        <nav className="nav" aria-label={t("Workspace")}>{destinations.map(({href,label,icon:Icon}) => {
          const exact = pathname === href;
          const withinProjects = href === "/app/projects" && pathname.startsWith(href + "/") && pathname !== "/app/projects/new";
          return <Link key={href} href={href} className={exact || withinProjects ? "active" : ""}
            aria-current={exact ? "page" : withinProjects ? "location" : undefined} onClick={() => setMenuOpen(false)}>
            <Icon size={18} aria-hidden="true"/>{t(label)}
          </Link>;
        })}</nav>
      </div>
      <div className="sidebar-user"><bdi className="user-name">{user.name}</bdi><bdi className="user-email" dir="ltr">{user.email}</bdi>
        <button onClick={logout} disabled={signingOut} className="logout"><LogOut size={16} aria-hidden="true"/>{t(signingOut?"Please wait…":"Sign out")}</button>
        {logoutError && <p role="alert">{t("That action could not be completed.")}</p>}
      </div>
    </div>
  </aside>;
}
