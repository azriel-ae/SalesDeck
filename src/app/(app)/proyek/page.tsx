import { getSessionUser } from "@/lib/session";
import ProyekView from "@/components/ProyekView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Proyek",
};

export default async function ProyekPage() {
  const user = await getSessionUser();
  return <ProyekView role={user?.role ?? "staff"} />;
}
