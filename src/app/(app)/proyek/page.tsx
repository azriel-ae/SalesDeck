import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** Rute lama /proyek — dipindahkan ke /project. */
export default function ProyekRedirect() {
  redirect("/project");
}
