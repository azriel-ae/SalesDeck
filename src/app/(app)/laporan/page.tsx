import { getSessionUser } from "@/lib/session";
import LaporanView from "@/components/LaporanView";

export const dynamic = "force-dynamic";

export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const user = await getSessionUser();
  const { project } = await searchParams;
  return (
    <LaporanView
      role={user?.role ?? "staff"}
      initialProject={typeof project === "string" ? project : ""}
    />
  );
}
