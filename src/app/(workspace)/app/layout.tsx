import { requireUser } from "@/lib/auth";
import "./portfolio.css";
import { Sidebar } from "@/components/sidebar";

export default async function WorkspaceLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await requireUser();
  return <div className="shell"><Sidebar user={user} /><main className="app-main">{children}</main></div>;
}
