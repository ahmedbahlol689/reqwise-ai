import { DisplayPreferences } from "@/components/preferences";
import { Brand } from "@/components/brand";
import { preferences } from "@/lib/ui-preferences";
import Link from "next/link";
export default async function GlobalNotFound() {
  const { t } = await preferences();
return <main className="landing" style={{ display:"grid",placeItems:"center" }}><div><div className="landing-nav"><Brand /><DisplayPreferences /></div><div className="empty"><h1>{t("Page not found")}</h1><p>{t("The page you requested does not exist.")}</p><Link className="button button-primary" href="/">{t("Return home")}</Link></div></div></main>; }
