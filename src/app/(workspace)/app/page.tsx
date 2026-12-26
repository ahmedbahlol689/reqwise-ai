import { preferences } from "@/lib/ui-preferences";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProjectDirectory } from "@/components/project-directory";

export default async function DashboardPage() {
  const { t, language } = await preferences();
  const user = await requireUser();
  const [projects, requirements, stories, useCases, recent] = await Promise.all([
    prisma.project.groupBy({ by:["status"], where:{ ownerId:user.id }, _count:{ _all:true } }),
    prisma.requirement.count({ where:{ project:{ ownerId:user.id } } }),
    prisma.userStory.count({ where:{ project:{ ownerId:user.id } } }),
    prisma.useCase.count({ where:{ project:{ ownerId:user.id } } }),
    prisma.project.findMany({ where:{ ownerId:user.id }, orderBy:{ updatedAt:"desc" }, take:5, select:{ id:true,name:true,status:true,domain:true,updatedAt:true,_count:{ select:{ requirements:true,userStories:true,useCases:true } } } }),
  ]);
  const statusCounts = Object.fromEntries(projects.map((entry) => [entry.status, entry._count._all]));
  const total = projects.reduce((sum, entry) => sum + entry._count._all, 0);
  return <div className="portfolio">
    <header className="portfolio-heading"><div><h1>{t("Workspace overview")}</h1>
      <p>{t("Welcome")}, <bdi>{user.name.split(" ")[0]}</bdi></p></div>
      {recent.length > 0 && <Link className="button button-primary" href="/app/projects/new"><Plus aria-hidden="true"/>{t("New project")}</Link>}
    </header>
    <section className="directory-panel" aria-labelledby="recent-projects">
      <header className="directory-heading"><h2 id="recent-projects">{t("Recent projects")}</h2>
        {recent.length > 0 && <Link className="directory-link" href="/app/projects">{t("All projects")}</Link>}</header>
      {recent.length ? <ProjectDirectory projects={recent} language={language}/> :
        <div className="directory-empty"><h3>{t("No projects yet")}</h3><p>{t("Create a project to turn a brief into a reviewable requirements baseline.")}</p>
          <Link className="button button-primary" href="/app/projects/new">{t("Create your first project")}</Link></div>}
    </section>
    <section className="portfolio-summary" aria-labelledby="summary-title"><h2 id="summary-title">{t("Portfolio summary")}</h2>
      <dl className="portfolio-totals">{[["Total projects",total],["Requirements",requirements],["User stories",stories],["Use cases",useCases]].map(([label,value]) =>
        <div key={label}><dt>{t(String(label))}</dt><dd>{value}</dd></div>)}</dl>
      <div className="portfolio-breakdown"><strong>{t("Project status")}</strong>
        {(["ACTIVE","DRAFT","ARCHIVED"] as const).map(status => <span key={status}>{t(status.toLowerCase())} <bdi>{statusCounts[status] || 0}</bdi></span>)}
      </div>
    </section>
  </div>;
}
