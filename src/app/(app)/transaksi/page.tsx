import { getSessionUser } from "@/lib/session";
import TransaksiView from "@/components/TransaksiView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Detail Transaksi",
};

export default async function TransaksiPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string }>;
}) {
  const user = await getSessionUser();
  const { project } = await searchParams;
  return (
    <TransaksiView
      role={user?.role ?? "staff"}
      initialProject={typeof project === "string" ? project : ""}
    />
  );
}
