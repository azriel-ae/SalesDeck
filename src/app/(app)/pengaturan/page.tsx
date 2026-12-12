import { getSessionUser } from "@/lib/session";
import { usersMode } from "@/lib/users";
import PengaturanView from "@/components/PengaturanView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengaturan",
};

export default async function PengaturanPage() {
  const user = await getSessionUser();
  return <PengaturanView username={user?.username ?? "admin"} mode={usersMode()} />;
}
