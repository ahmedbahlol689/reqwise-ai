import { preferences } from "@/lib/ui-preferences";
import Link from "next/link";
export default async function NotFound() {
  const { t } = await preferences();
return <div className="empty"><h1>{t("Project not found")}</h1><p>{t("It may have been deleted, or you do not have access to it.")}</p><Link className="button button-primary" href="/app/projects">{t("Back to projects")}</Link></div>; }
