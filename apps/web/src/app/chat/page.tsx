"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ChatWelcome } from "../../components/chat/ChatWelcome";
import { ChatComposer } from "../../components/chat/ChatComposer";
import { useConversations } from "../../hooks/useConversations";

export default function ChatLandingPage() {
  const router = useRouter();
  const { createConversation, isCreating, error } = useConversations();

  const handleSend = async (content: string | { text: string }) => {
    const text = (typeof content === "string" ? content : content.text).trim();
    if (!text || isCreating) return;
    try {
      const conversation = await createConversation(text.slice(0, 120));
      sessionStorage.setItem(`eventflow:pending-prompt:${conversation.id}`, text);
      router.push(`/chat/${conversation.id}`);
    } catch {
      // The conversation hook supplies the user-facing error below.
    }
  };

  return (
    <div className="flex-1 flex flex-col justify-between h-full bg-canvas text-foreground overflow-y-auto">
      <div className="flex-1 flex items-center justify-center">
        <ChatWelcome onPromptSelect={handleSend} />
      </div>
      {error && <p role="alert" className="px-6 text-sm text-status-danger">{error}</p>}
      <ChatComposer onSend={handleSend} isSending={isCreating} />
    </div>
  );
}
