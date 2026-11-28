import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MessageCodeBlock } from "../../src/components/chat/MessageCodeBlock";

describe("MessageCodeBlock Component (Prompt 32)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders language label and monospaced code content", () => {
    const code = `const event = { title: "Techfest", attendees: 500 };`;
    render(<MessageCodeBlock code={code} language="typescript" />);

    expect(screen.getByText("typescript")).toBeDefined();
    expect(screen.getByText(code)).toBeDefined();
    expect(screen.getByRole("button", { name: /Copy code to clipboard/i })).toBeDefined();
  });

  it("copies code to clipboard on button click and provides visual feedback", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    const code = `function syncVenues() { return true; }`;
    render(<MessageCodeBlock code={code} language="javascript" />);

    const copyBtn = screen.getByRole("button", { name: /Copy code to clipboard/i });

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeTextMock).toHaveBeenCalledWith(code);
    expect(screen.getByText("Copied!")).toBeDefined();
  });
});

