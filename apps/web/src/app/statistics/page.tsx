import { notFound } from "next/navigation";
import { PerformerTools } from "@/features/live-account/PerformerTools";
import { demoMode } from "@/lib/data-mode";

export default function Page() {
  if (demoMode) notFound();
  return <PerformerTools tool="statistics" />;
}
