import React from "react";
import { ChatThread } from "../../../components/chat/ChatThread";

interface ConversationPageProps {
  params: Promise<{ conversationId: string }>;
}

export default async function ConversationPage({ params }: ConversationPageProps) {
  const { conversationId } = await params;

  return <ChatThread conversationId={conversationId} />;
}
