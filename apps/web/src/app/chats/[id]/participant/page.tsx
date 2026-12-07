import { LiveConversationParticipant } from "@/features/live-commerce";
import { demoMode } from "@/lib/data-mode";
import { notFound } from "next/navigation";

export default async function ConversationParticipantPage({ params }: { params: Promise<{ id: string }> }) {
  if (demoMode) notFound();
  const { id } = await params;
  return <LiveConversationParticipant id={id} />;
}
