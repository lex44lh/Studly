import BackButton from "@/components/BackButton";
import { demoMode } from "@/lib/data-mode";
import { redirect } from "next/navigation";
import LiveOwnServices from "@/features/live-services/LiveOwnServices";

export default async function MyServicesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (demoMode) redirect("/create-service");
  const { view } = await searchParams;
  return <div className="campus-page"><BackButton /><LiveOwnServices drafts={view === "drafts"} /></div>;
}
