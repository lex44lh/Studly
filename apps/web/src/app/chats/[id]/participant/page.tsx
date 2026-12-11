import { notFound, redirect } from "next/navigation";

export default async function ConversationParticipantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
  redirect(`/chats/${id}`);
}
