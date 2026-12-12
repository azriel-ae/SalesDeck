import { getSessionUser } from "@/lib/session";
import DashboardView from "@/components/DashboardView";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const user = await getSessionUser();
  const { project } = await searchParams;
  return (
    <DashboardView
      role={user?.role ?? "staff"}
      initialProject={typeof project === "string" ? project : ""}
    />
  );
}
