import { getSessionUser } from "@/lib/session";
import ProjectView from "@/components/ProjectView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Project",
};

export default async function ProjectPage() {
  const user = await getSessionUser();
  return <ProjectView role={user?.role ?? "staff"} />;
}
