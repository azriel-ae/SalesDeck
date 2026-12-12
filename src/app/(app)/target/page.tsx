import { getSessionUser } from "@/lib/session";
import TargetView from "@/components/TargetView";

export const dynamic = "force-dynamic";

export default async function TargetPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const user = await getSessionUser();
  const { project } = await searchParams;
  return (
    <TargetView
      role={user?.role ?? "staff"}
      initialProject={typeof project === "string" ? project : ""}
    />
  );
}
