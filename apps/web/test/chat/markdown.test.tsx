import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MessageMarkdown } from "../../src/components/chat/MessageMarkdown";

describe("MessageMarkdown Component (Prompt 32)", () => {
  it("renders headings, paragraphs, bold, italic, and inline code", () => {
    const markdown = `# Event Overview\n\n## Venue Details\n\nThis is **bold** text and *italic* text with \`inline code\`.`;
    render(<MessageMarkdown content={markdown} />);

    expect(screen.getByRole("heading", { level: 1, name: "Event Overview" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "Venue Details" })).toBeDefined();
    expect(screen.getByText("bold")).toBeDefined();
    expect(screen.getByText("italic")).toBeDefined();
    expect(screen.getByText("inline code")).toBeDefined();
  });

  it("renders GFM data tables with accessible headers and cells", () => {
    const tableMarkdown = `
| Venue | Capacity | AV Setup |
| --- | --- | --- |
| Hall A | 450 | Full Stage |
| Room 101 | 50 | Projector |
`;
    render(<MessageMarkdown content={tableMarkdown} />);

    expect(screen.getByRole("table")).toBeDefined();
    expect(screen.getByText("Venue")).toBeDefined();
    expect(screen.getByText("Capacity")).toBeDefined();
    expect(screen.getByText("AV Setup")).toBeDefined();
    expect(screen.getByText("Hall A")).toBeDefined();
    expect(screen.getByText("450")).toBeDefined();
    expect(screen.getByText("Room 101")).toBeDefined();
  });

  it("renders task lists with checkboxes", () => {
    const taskMarkdown = `- [x] Confirm venue booking\n- [ ] Distribute attendee badges`;
    render(<MessageMarkdown content={taskMarkdown} />);

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    expect((checkboxes[0] as HTMLInputElement).checked).toBe(true);
    expect((checkboxes[1] as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText("Confirm venue booking")).toBeDefined();
    expect(screen.getByText("Distribute attendee badges")).toBeDefined();
  });

  it("renders blockquotes and horizontal rules", () => {
    const markdown = `> Note: Keynote starts at 9:00 AM\n\n---\n\nConclusion paragraph`;
    const { container } = render(<MessageMarkdown content={markdown} />);

    expect(screen.getByText("Note: Keynote starts at 9:00 AM")).toBeDefined();
    expect(container.querySelector("blockquote")).toBeDefined();
    expect(container.querySelector("hr")).toBeDefined();
    expect(screen.getByText("Conclusion paragraph")).toBeDefined();
  });

  it("sanitizes unsafe link schemes like javascript: to prevent XSS", () => {
    const markdown = `[Safe Link](https://eventflow.edu) and [Malicious Link](javascript:alert(1))`;
    render(<MessageMarkdown content={markdown} />);

    const safeLink = screen.getByRole("link", { name: "Safe Link" });
    expect(safeLink).toBeDefined();
    expect(safeLink.getAttribute("href")).toBe("https://eventflow.edu");
    expect(safeLink.getAttribute("target")).toBe("_blank");
    expect(safeLink.getAttribute("rel")).toContain("noopener");

    // Malicious link must NOT be rendered as an active anchor with javascript: href
    const anchors = screen.queryAllByRole("link");
    expect(anchors).toHaveLength(1);
    expect(screen.getByText("Malicious Link")).toBeDefined();
  });
});

