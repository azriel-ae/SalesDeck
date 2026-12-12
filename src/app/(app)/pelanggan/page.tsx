import { getSessionUser } from "@/lib/session";
import PelangganView from "@/components/PelangganView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pelanggan",
};

export default async function PelangganPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const user = await getSessionUser();
  const { project } = await searchParams;
  return (
    <PelangganView
      role={user?.role ?? "staff"}
      initialProject={typeof project === "string" ? project : ""}
    />
  );
}
