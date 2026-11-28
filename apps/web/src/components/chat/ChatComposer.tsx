"use client";

/**
 * EventFlow ChatComposer (Prompt 37 Adapter)
 * Re-exports the production PromptComposer to ensure complete backward compatibility.
 */

export { PromptComposer, PromptComposer as ChatComposer } from "./PromptComposer";
export type { PromptComposerProps, PromptComposerProps as ChatComposerProps } from "../../lib/composer/types";
