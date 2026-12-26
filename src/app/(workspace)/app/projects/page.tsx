import { preferences } from "@/lib/ui-preferences";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { ProjectDirectory } from "@/components/project-directory";
import { prisma } from "@/lib/prisma";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ q?: string; view?:string }> }) {
  const { t, language } = await preferences();
  const user = await requireUser(); const params=await searchParams; const query=params.q?.trim() || "";
  const archived=params.view==="archived";
  const projects = await prisma.project.findMany({ where:{ ownerId:user.id,status:archived?"ARCHIVED":{not:"ARCHIVED"}, ...(query ? { name:{ contains:query, mode:"insensitive" as const } } : {}) }, orderBy:{ updatedAt:"desc" }, include:{ _count:{ select:{ requirements:true,userStories:true,useCases:true } } } });
  return <div className="portfolio">
    <header className="portfolio-heading"><div><h1>{t("Projects")}</h1></div>
      <Link className="button button-primary" href="/app/projects/new"><Plus aria-hidden="true"/>{t("New project")}</Link></header>
    <p>{t("Projects start as drafts. Activate a draft when work begins. Archive keeps all records; restore moves the project to Active.")}</p>
    <nav className="project-views" aria-label={t("Project status")}>{[false,true].map(a=><Link key={String(a)} aria-current={a===archived?"page":undefined} href={"/app/projects?"+new URLSearchParams({...query?{q:query}:{},...a?{view:"archived"}:{}})}>{t(a?"Archived projects":"Current projects")}</Link>)}</nav>
    <section className="directory-panel" aria-label={t("Projects")}>
      <form className="directory-search" role="search">{archived && <input type="hidden" name="view" value="archived"/>}<div><label htmlFor="project-search">{t("Search projects")}</label>
        <div className="directory-input"><Search size={16} className="search-icon" aria-hidden="true"/>
          <input id="project-search" name="q" defaultValue={query} placeholder={t("Search projects…")} className="project-search-input"/>
        </div></div><button className="button button-secondary">{t("Search")}</button></form>
      {projects.length ? <ProjectDirectory projects={projects} language={language}/> :
        <div className="directory-empty"><h2>{t(query ? "No matching projects" : archived?"No archived projects":"No projects yet")}</h2>
          <p>{t(query ? "Try a different project name." : archived?"Archived projects retain their artifacts and approved editions.":"Start by framing the product or service you want to engineer.")}</p>
          {query && <Link className="directory-link" href={archived?"/app/projects?view=archived":"/app/projects"}>{t("Clear search")}</Link>}
        </div>}
    </section>
  </div>;
}
