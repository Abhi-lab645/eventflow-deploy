"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "../../lib/utils";

interface MessageCodeBlockProps {
  code: string;
  language?: string;
  className?: string;
}

export function MessageCodeBlock({
  code,
  language,
  className,
}: MessageCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // Fallback
    }
  };

  const displayLanguage = language ? language.toLowerCase().trim() : "code";

  return (
    <div
      className={cn(
        "my-3 overflow-hidden rounded-xl border border-border-subtle bg-elevated/80 text-foreground shadow-xs font-mono text-xs",
        className
      )}
    >
      {/* Code Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-border-subtle/60 bg-surface/40 select-none">
        <span className="text-[11px] font-mono text-foreground-muted uppercase tracking-wider">
          {displayLanguage}
        </span>

        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Code copied to clipboard" : "Copy code to clipboard"}
          className={cn(
            "inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors outline-none",
            "focus-visible:ring-2 focus-visible:ring-border-focus",
            copied
              ? "text-status-success bg-status-success-subtle/50"
              : "text-foreground-secondary hover:text-foreground hover:bg-elevated"
          )}
        >
          {copied ? (
            <>
              <Check className="h-3 w-3" />
              <span>Copied!</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Code Content Body */}
      <div className="p-3.5 overflow-x-auto scrollbar-thin">
        <pre className="font-mono text-xs leading-relaxed text-foreground whitespace-pre">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
}

