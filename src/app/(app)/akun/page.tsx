import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { usersMode } from "@/lib/users";
import AkunView from "@/components/AkunView";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Kelola Akun",
};

export default async function AkunPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/");
  return <AkunView mode={usersMode()} currentUsername={user.username} />;
}
