import Dashboard from "@/components/Dashboard";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  return <Dashboard username={user ?? "admin"} />;
}
