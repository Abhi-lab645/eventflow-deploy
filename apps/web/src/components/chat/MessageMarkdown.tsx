"use client";

import React, { useMemo } from "react";
import { MessageCodeBlock } from "./MessageCodeBlock";
import { cn } from "../../lib/utils";

interface MessageMarkdownProps {
  content: string;
  className?: string;
}

/**
 * Sanitizes URLs to prevent XSS (blocks javascript:, data:, vbscript:, etc.)
 */
function sanitizeUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Allow internal relative paths
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) {
    return trimmed;
  }

  // Validate protocol
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "mailto:") {
      return trimmed;
    }
  } catch {
    // If not a valid absolute URL and doesn't start with '/', block it
    return null;
  }

  return null;
}

/**
 * Renders inline markdown tokens (bold, italic, strikethrough, inline code, links)
 */
function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];

  // Regex matching inline elements:
  // 1. Links: [text](url)
  // 2. Inline code: `code`
  // 3. Bold: **text** or __text__
  // 4. Strikethrough: ~~text~~
  // 5. Italic: *text* or _text_
  const regex = /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_)/g;
  const parts = text.split(regex);

  parts.forEach((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (!part) return;

    // Link: [text](url)
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch && linkMatch[1] && linkMatch[2]) {
      const linkText = linkMatch[1];
      const safeUrl = sanitizeUrl(linkMatch[2]);
      if (safeUrl) {
        nodes.push(
          <a
            key={key}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand hover:underline font-medium break-all"
          >
            {linkText}
          </a>
        );
      } else {
        nodes.push(<span key={key}>{linkText}</span>);
      }
      return;
    }

    // Inline Code: `code`
    const codeMatch = part.match(/^`([^`]+)`$/);
    if (codeMatch && codeMatch[1]) {
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-elevated/80 border border-border-subtle font-mono text-[12px] text-foreground select-text"
        >
          {codeMatch[1]}
        </code>
      );
      return;
    }

    // Bold: **text** or __text__
    const boldMatch = part.match(/^(\*\*|__)(.*?)\1$/);
    if (boldMatch && boldMatch[2]) {
      nodes.push(
        <strong key={key} className="font-semibold text-foreground">
          {renderInlineTokens(boldMatch[2], `${key}-bold`)}
        </strong>
      );
      return;
    }

    // Strikethrough: ~~text~~
    const strikeMatch = part.match(/^~~(.*?)~~$/);
    if (strikeMatch && strikeMatch[1]) {
      nodes.push(
        <del key={key} className="line-through text-foreground-muted">
          {renderInlineTokens(strikeMatch[1], `${key}-del`)}
        </del>
      );
      return;
    }

    // Italic: *text* or _text_
    const italicMatch = part.match(/^(\*|_)(.*?)\1$/);
    if (italicMatch && italicMatch[2]) {
      nodes.push(
        <em key={key} className="italic text-foreground">
          {renderInlineTokens(italicMatch[2], `${key}-em`)}
        </em>
      );
      return;
    }

    // Plain text
    nodes.push(<span key={key}>{part}</span>);
  });

  return nodes;
}

interface BlockItem {
  type: "code" | "table" | "h1" | "h2" | "h3" | "ul" | "ol" | "quote" | "hr" | "p";
  content?: string;
  language?: string;
  headers?: string[];
  rows?: string[][];
  items?: { text: string; checked?: boolean }[];
}

/**
 * Parses markdown blocks: fenced code, tables, headings, lists, blockquotes, paragraphs
 */
function parseBlocks(markdown: string): BlockItem[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: BlockItem[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";

    // 1. Fenced Code Block: ```lang ... ```
    if (line.trim().startsWith("```")) {
      const language = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i]?.trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      blocks.push({
        type: "code",
        language,
        content: codeLines.join("\n"),
      });
      continue;
    }

    // 2. GFM Table: lines starting and ending with | or containing multiple |
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i]?.trim().startsWith("|") && lines[i]?.trim().endsWith("|")) {
        tableLines.push(lines[i]!.trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const headerCells = tableLines[0]!
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());

        // Check if second line is separator | --- | --- |
        const separatorLine = tableLines[1]!;
        const isSeparator = /^\|?(\s*:?-+:?\s*\|?)+$/.test(separatorLine);

        if (isSeparator) {
          const rowLines = tableLines.slice(2);
          const rows = rowLines.map((row) =>
            row
              .slice(1, -1)
              .split("|")
              .map((c) => c.trim())
          );
          blocks.push({
            type: "table",
            headers: headerCells,
            rows,
          });
          continue;
        }
      }
      // If not a valid table structure, fall through as paragraphs
    }

    // 3. Headings: #, ##, ###
    if (line.startsWith("# ")) {
      blocks.push({ type: "h1", content: line.slice(2).trim() });
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push({ type: "h2", content: line.slice(3).trim() });
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push({ type: "h3", content: line.slice(4).trim() });
      i++;
      continue;
    }

    // 4. Horizontal Rule: --- or ***
    if (/^(\s*[-*_]\s*){3,}$/.test(line.trim())) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }

    // 5. Blockquote: > text
    if (line.trim().startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i]?.trim().startsWith(">")) {
        quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push({ type: "quote", content: quoteLines.join("\n") });
      continue;
    }

    // 6. Lists (Unordered, Task list, Ordered)
    const ulMatch = line.match(/^(\s*)[-*+]\s+(.*)$/);
    const olMatch = line.match(/^(\s*)\d+\.\s+(.*)$/);

    if (ulMatch) {
      const items: { text: string; checked?: boolean }[] = [];
      while (i < lines.length) {
        const current = lines[i] ?? "";
        const match = current.match(/^(\s*)[-*+]\s+(.*)$/);
        if (!match || !match[2]) break;

        const rawText = match[2];
        // Check for task list: [ ] or [x]
        const taskMatch = rawText.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskMatch && taskMatch[1] && taskMatch[2]) {
          items.push({
            text: taskMatch[2],
            checked: taskMatch[1].toLowerCase() === "x",
          });
        } else {
          items.push({ text: rawText });
        }
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (olMatch) {
      const items: { text: string }[] = [];
      while (i < lines.length) {
        const current = lines[i] ?? "";
        const match = current.match(/^(\s*)\d+\.\s+(.*)$/);
        if (!match || !match[2]) break;
        items.push({ text: match[2] });
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // 7. Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // 8. Normal Paragraph
    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i]?.trim() &&
      !lines[i]?.trim().startsWith("```") &&
      !lines[i]?.trim().startsWith("#") &&
      !lines[i]?.trim().startsWith(">") &&
      !lines[i]?.match(/^(\s*)[-*+]\s+/) &&
      !lines[i]?.match(/^(\s*)\d+\.\s+/) &&
      !(lines[i]?.trim().startsWith("|") && lines[i]?.trim().endsWith("|"))
    ) {
      paragraphLines.push(lines[i]!);
      i++;
    }
    blocks.push({ type: "p", content: paragraphLines.join("\n") });
  }

  return blocks;
}

export function MessageMarkdown({ content, className }: MessageMarkdownProps) {
  const blocks = useMemo(() => parseBlocks(content || ""), [content]);

  if (!content) return null;

  return (
    <div className={cn("text-sm text-foreground font-sans space-y-2 leading-relaxed select-text", className)}>
      {blocks.map((block, idx) => {
        const key = `block-${idx}`;

        switch (block.type) {
          case "code":
            return (
              <MessageCodeBlock
                key={key}
                code={block.content || ""}
                language={block.language}
              />
            );

          case "table":
            return (
              <div
                key={key}
                className="my-3 overflow-x-auto rounded-xl border border-border-subtle bg-surface/30 shadow-xs"
              >
                <table className="w-full text-xs text-left border-collapse min-w-[360px]">
                  {block.headers && block.headers.length > 0 && (
                    <thead className="bg-elevated/70 text-foreground font-semibold border-b border-border-subtle">
                      <tr>
                        {block.headers.map((header, hIdx) => (
                          <th
                            key={`th-${hIdx}`}
                            className="px-3.5 py-2.5 font-display text-xs tracking-tight border-r border-border-subtle/30 last:border-r-0"
                          >
                            {renderInlineTokens(header, `th-${hIdx}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody className="divide-y divide-border-subtle/40">
                    {block.rows?.map((row, rIdx) => (
                      <tr
                        key={`tr-${rIdx}`}
                        className="hover:bg-elevated/30 transition-colors"
                      >
                        {row.map((cell, cIdx) => (
                          <td
                            key={`td-${rIdx}-${cIdx}`}
                            className="px-3.5 py-2 text-foreground-secondary border-r border-border-subtle/30 last:border-r-0"
                          >
                            {renderInlineTokens(cell, `td-${rIdx}-${cIdx}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );

          case "h1":
            return (
              <h1
                key={key}
                className="font-display font-bold text-base sm:text-lg text-foreground mt-3 mb-1.5 tracking-tight"
              >
                {renderInlineTokens(block.content || "", key)}
              </h1>
            );

          case "h2":
            return (
              <h2
                key={key}
                className="font-display font-bold text-sm sm:text-base text-foreground mt-2.5 mb-1 tracking-tight"
              >
                {renderInlineTokens(block.content || "", key)}
              </h2>
            );

          case "h3":
            return (
              <h3
                key={key}
                className="font-display font-semibold text-xs sm:text-sm text-foreground mt-2 mb-1 tracking-tight"
              >
                {renderInlineTokens(block.content || "", key)}
              </h3>
            );

          case "ul":
            return (
              <ul key={key} className="space-y-1 my-1.5 pl-5 list-disc text-foreground">
                {block.items?.map((item, itemIdx) => {
                  const itemKey = `${key}-item-${itemIdx}`;
                  if (item.checked !== undefined) {
                    return (
                      <li key={itemKey} className="list-none -ml-5 flex items-start gap-2">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          readOnly
                          className="mt-1 h-3.5 w-3.5 rounded border border-border-strong bg-canvas accent-brand cursor-default"
                        />
                        <span className={item.checked ? "line-through text-foreground-muted" : "text-foreground"}>
                          {renderInlineTokens(item.text, itemKey)}
                        </span>
                      </li>
                    );
                  }
                  return (
                    <li key={itemKey} className="text-foreground leading-snug">
                      {renderInlineTokens(item.text, itemKey)}
                    </li>
                  );
                })}
              </ul>
            );

          case "ol":
            return (
              <ol key={key} className="space-y-1 my-1.5 pl-5 list-decimal text-foreground">
                {block.items?.map((item, itemIdx) => (
                  <li key={`${key}-item-${itemIdx}`} className="text-foreground leading-snug">
                    {renderInlineTokens(item.text, `${key}-item-${itemIdx}`)}
                  </li>
                ))}
              </ol>
            );

          case "quote":
            return (
              <blockquote
                key={key}
                className="border-l-2 border-border-strong pl-3.5 py-1 my-2 text-foreground-secondary italic text-xs sm:text-sm"
              >
                {renderInlineTokens(block.content || "", key)}
              </blockquote>
            );

          case "hr":
            return <hr key={key} className="my-3 border-border-subtle" />;

          case "p":
          default:
            return (
              <p key={key} className="leading-relaxed text-sm text-foreground my-1.5">
                {renderInlineTokens(block.content || "", key)}
              </p>
            );
        }
      })}
    </div>
  );
}

