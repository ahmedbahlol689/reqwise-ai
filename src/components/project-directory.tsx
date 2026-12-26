import type { ProjectStatus } from "@prisma/client";
import { ChevronRight } from "lucide-react";
import {ProjectActions,type ProjectBrief} from "./project-actions";
import Link from "next/link";
import { translator, type Language } from "@/lib/ui-language";

type ProjectRow = {
  id: string; name: string; domain: string | null; updatedAt: Date; status: ProjectStatus;
  _count: { requirements: number; userStories: number; useCases: number };
};

export function ProjectDirectory({ projects, language }: { projects: (ProjectRow | (ProjectRow & ProjectBrief))[]; language: Language }) {
  const t = translator(language);
  const date = new Intl.DateTimeFormat(language, {dateStyle:"medium"});
  return <ul className="directory-list">{projects.map(project =>
    <li key={project.id}><Link className="directory-row" href={`/app/projects/${project.id}`} aria-labelledby={`project-name-${project.id}`}>
      <div className="directory-identity"><bdi id={`project-name-${project.id}`} className="directory-name">{project.name}</bdi>
        <div className="directory-meta">{project.domain && <><bdi>{project.domain}</bdi><span aria-hidden="true"> · </span></>}
          {t("Updated")} <time dateTime={project.updatedAt.toISOString()}>{date.format(project.updatedAt)}</time>
        </div>
      </div>
      <div className="directory-counts">{[
        ["Requirements", project._count.requirements], ["User stories", project._count.userStories], ["Use cases", project._count.useCases],
      ].map(([key,count]) => <span key={key}>{t(String(key))} <bdi>{count}</bdi></span>)}</div>
      <span className={`directory-status status status-${project.status}`}>{t(project.status.toLowerCase())}</span>
      <ChevronRight className="directory-arrow" size={16} aria-hidden="true"/>
    </Link>{"description" in project && <ProjectActions project={project}/>}</li>)}</ul>;
}
