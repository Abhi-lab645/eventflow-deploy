/**
 * EventFlow PromptComposer Types & Interfaces
 * Adheres to Prompt 37 specifications, Rule 11 (backend authority),
 * and prepares for Prompt 38 (SSE stream) & Prompt 39 (FileService).
 */

export interface StagedAttachment {
  id: string;
  file: File;
  name: string;
  sizeBytes: number;
  mimeType: string;
  isImage: boolean;
  previewUrl?: string;
  status: "staged" | "validating" | "error" | "uploading" | "uploaded";
  errorMessage?: string;
}

export interface ComposerSubmission {
  text: string;
  attachments?: StagedAttachment[];
  replyToMessageId?: string;
}

export interface RoleStarterPrompt {
  id: string;
  role: string;
  label: string;
  prompt: string;
  iconName?: string;
}

export interface PromptComposerProps {
  onSend: (submission: ComposerSubmission | string) => void | Promise<void>;
  onSimulate?: (scenario: any) => void;
  isSending?: boolean;
  isGenerating?: boolean;
  onStopGeneration?: () => void | Promise<void>;
  placeholder?: string;
  activeEventTitle?: string;
  replyToMessageId?: string;
  disabled?: boolean;
  className?: string;
}

