/**
 * EventFlow Server-Sent Events (SSE) Incremental Stream Parser
 *
 * Buffers arbitrary chunk boundaries from ReadableStream<Uint8Array>,
 * handles CRLF and LF line endings, multi-line data buffers, comments (heartbeats),
 * and emits typed ParsedSseMessage objects.
 *
 * Adheres to W3C SSE standard and EventFlow Prompt 38 specs.
 */

import { type ParsedSseMessage } from "./types";

export class SseParser {
  private buffer = "";

  /**
   * Feed an incoming decoded text chunk and return all complete parsed messages.
   */
  public feed(chunk: string): ParsedSseMessage[] {
    this.buffer += chunk;
    const messages: ParsedSseMessage[] = [];

    // Normalize CRLF to LF for consistent line processing
    // Note: Do not globally replace on entire buffer while streaming because \r might be at boundary,
    // but standard regex search handles \r?\n\r?\n safely.
    let boundaryIndex: number;

    while (true) {
      // Look for empty line boundary indicating end of an SSE message block
      // Either \n\n or \r\n\r\n or \r\r
      const match = this.buffer.match(/\r\n\r\n|\n\n|\r\r/);
      if (!match || match.index === undefined) {
        break;
      }

      boundaryIndex = match.index;
      const delimiterLength = match[0].length;
      const rawBlock = this.buffer.slice(0, boundaryIndex);
      this.buffer = this.buffer.slice(boundaryIndex + delimiterLength);

      const parsed = this.parseBlock(rawBlock);
      if (parsed) {
        messages.push(parsed);
      }
    }

    return messages;
  }

  /**
   * Parse a single SSE block into a ParsedSseMessage.
   */
  private parseBlock(block: string): ParsedSseMessage | null {
    if (!block.trim()) {
      return null;
    }

    const lines = block.split(/\r\n|\n|\r/);
    let event = "message";
    const dataLines: string[] = [];
    let id: string | undefined;

    for (const rawLine of lines) {
      const line = rawLine;

      // Comment or ping/heartbeat line
      if (line.startsWith(":")) {
        continue;
      }

      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        // SSE spec: if line starts with 'data: ', remove only the leading space
        let dataValue = line.slice(5);
        if (dataValue.startsWith(" ")) {
          dataValue = dataValue.slice(1);
        }
        dataLines.push(dataValue);
      } else if (line.startsWith("id:")) {
        id = line.slice(3).trim();
      }
      // retry: lines can be safely ignored for POST streams
    }

    if (dataLines.length === 0 && event === "message") {
      return null;
    }

    return {
      event,
      data: dataLines.join("\n"),
      id,
    };
  }

  /**
   * Reset parser state and empty the buffer.
   */
  public reset(): void {
    this.buffer = "";
  }

  /**
   * Inspect current unparsed buffer length (for testing / debugging).
   */
  public get remainingBuffer(): string {
    return this.buffer;
  }
}

