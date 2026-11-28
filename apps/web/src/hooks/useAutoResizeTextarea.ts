"use client";

import { useEffect, type RefObject } from "react";

export interface UseAutoResizeTextareaOptions {
  minHeight?: number;
  maxHeight?: number;
}

export function useAutoResizeTextarea(
  textareaRef: RefObject<HTMLTextAreaElement | null>,
  value: string,
  options: UseAutoResizeTextareaOptions = {}
) {
  const { minHeight = 44, maxHeight = 200 } = options;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    // Reset height temporarily to compute accurate scrollHeight
    el.style.height = "auto";

    const nextHeight = Math.min(Math.max(el.scrollHeight, minHeight), maxHeight);
    el.style.height = `${nextHeight}px`;

    // Show internal vertical scrollbar only if text overflows maxHeight
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [textareaRef, value, minHeight, maxHeight]);
}

