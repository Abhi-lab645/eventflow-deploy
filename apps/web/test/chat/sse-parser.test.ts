import { describe, it, expect } from "vitest";
import { SseParser } from "../../src/lib/chat-stream/sse-parser";

describe("SseParser (Prompt 38)", () => {
  it("parses single standard SSE event with LF line endings", () => {
    const parser = new SseParser();
    const raw = "event: thought\ndata: {\"thought\":\"Analyzing venue requirements\"}\n\n";
    const messages = parser.feed(raw);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.event).toBe("thought");
    expect(messages[0]?.data).toBe('{"thought":"Analyzing venue requirements"}');
    expect(parser.remainingBuffer).toBe("");
  });

  it("parses events with CRLF line endings", () => {
    const parser = new SseParser();
    const raw = "event: text_delta\r\ndata: {\"delta\":\"Hello world\"}\r\n\r\n";
    const messages = parser.feed(raw);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.event).toBe("text_delta");
    expect(messages[0]?.data).toBe('{"delta":"Hello world"}');
    expect(parser.remainingBuffer).toBe("");
  });

  it("handles multi-line data blocks according to SSE specification", () => {
    const parser = new SseParser();
    const raw = "event: text_delta\ndata: Line 1\ndata: Line 2\n\n";
    const messages = parser.feed(raw);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.event).toBe("text_delta");
    expect(messages[0]?.data).toBe("Line 1\nLine 2");
  });

  it("ignores heartbeat comments and empty lines", () => {
    const parser = new SseParser();
    const raw = ": ping heartbeat\n: another comment\n\nevent: done\ndata: {\"status\":\"COMPLETED\"}\n\n";
    const messages = parser.feed(raw);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.event).toBe("done");
    expect(messages[0]?.data).toBe('{"status":"COMPLETED"}');
  });

  it("correctly handles arbitrary chunk boundary splits across feeds", () => {
    const parser = new SseParser();

    // Chunk 1: Incomplete event line
    const chunk1 = "event: pl";
    expect(parser.feed(chunk1)).toEqual([]);

    // Chunk 2: Finish event line and start data
    const chunk2 = "an_update\ndata: {\"goal\":\"P";
    expect(parser.feed(chunk2)).toEqual([]);

    // Chunk 3: Finish data line and one newline
    const chunk3 = "lan 1\"}\n";
    expect(parser.feed(chunk3)).toEqual([]);

    // Chunk 4: Final newline to close the SSE message block
    const chunk4 = "\n";
    const messages = parser.feed(chunk4);

    expect(messages).toHaveLength(1);
    expect(messages[0]?.event).toBe("plan_update");
    expect(messages[0]?.data).toBe('{"goal":"Plan 1"}');
    expect(parser.remainingBuffer).toBe("");
  });

  it("parses multiple consecutive events in a single chunk", () => {
    const parser = new SseParser();
    const raw =
      "event: text_delta\ndata: {\"delta\":\"A\"}\n\n" +
      "event: text_delta\ndata: {\"delta\":\"B\"}\n\n" +
      "event: done\ndata: {\"status\":\"COMPLETED\"}\n\n";

    const messages = parser.feed(raw);
    expect(messages).toHaveLength(3);
    expect(messages[0]?.event).toBe("text_delta");
    expect(messages[1]?.event).toBe("text_delta");
    expect(messages[2]?.event).toBe("done");
  });

  it("resets buffer on reset()", () => {
    const parser = new SseParser();
    parser.feed("event: partial_event\ndata: unfin");
    expect(parser.remainingBuffer.length).toBeGreaterThan(0);

    parser.reset();
    expect(parser.remainingBuffer).toBe("");
  });
});
