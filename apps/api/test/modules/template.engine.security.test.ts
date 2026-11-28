import { describe, it, expect } from "vitest";
import { TemplateEngine } from "../../src/modules/09-comms/template.engine";

describe("TemplateEngine XSS & Security Regression Test Suite (Prompt 81 Audit)", () => {
  it("encodes standard script tags in variables", () => {
    const template = "Message: {{input}}";
    const result = TemplateEngine.render(template, {
      input: "<script>alert('xss')</script>",
    });
    expect(result).not.toContain("<script>");
    expect(result).not.toContain("</script>");
    expect(result).toContain("&lt;script&gt;alert(&#x27;xss&#x27;)&lt;&#x2F;script&gt;");
  });

  it("neutralizes HTML event-handler attributes in variables", () => {
    const template = "Image: {{img}}";
    const result = TemplateEngine.render(template, {
      img: '<img src="x" onerror="alert(document.cookie)">',
    });
    expect(result).not.toContain("<img");
    expect(result).not.toContain('onerror="');
    expect(result).toContain("&lt;img src=&quot;x&quot; onerror=&quot;alert(document.cookie)&quot;&gt;");
  });

  it("neutralizes SVG onload event handlers in variables", () => {
    const template = "Logo: {{svg}}";
    const result = TemplateEngine.render(template, {
      svg: "<svg/onload=alert('svg')>",
    });
    expect(result).not.toContain("<svg");
    expect(result).toContain("&lt;svg&#x2F;onload=alert(&#x27;svg&#x27;)&gt;");
  });

  it("neutralizes malformed nested tags", () => {
    const template = "Body: {{body}}";
    const result = TemplateEngine.render(template, {
      body: '<<SCRIPT>alert("XSS");//<</SCRIPT>',
    });
    expect(result).not.toContain("<<SCRIPT>");
    expect(result).toContain("&lt;&lt;SCRIPT&gt;alert(&quot;XSS&quot;);&#x2F;&#x2F;&lt;&lt;&#x2F;SCRIPT&gt;");
  });

  it("escapes double ampersands and prevents entity decoding bypass", () => {
    const template = "Text: {{text}}";
    const result = TemplateEngine.render(template, {
      text: "&lt;script&gt;alert(1)&lt;/script&gt;",
    });
    expect(result).toContain("&amp;lt;script&amp;gt;alert(1)&amp;lt;&#x2F;script&amp;gt;");
  });

  it("validates URLs and rejects dangerous schemes (javascript:, data:, vbscript:)", () => {
    expect(TemplateEngine.isSafeUrl("javascript:alert(1)")).toBe(false);
    expect(TemplateEngine.isSafeUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(TemplateEngine.isSafeUrl("vbscript:msgbox(1)")).toBe(false);
    expect(TemplateEngine.isSafeUrl("//attacker.com/evil")).toBe(false);
    expect(TemplateEngine.isSafeUrl("http://evil.com/phish")).toBe(true);
    expect(TemplateEngine.isSafeUrl("https://example.com/safe")).toBe(true);
    expect(TemplateEngine.isSafeUrl("/events/123/announcements")).toBe(true);
    expect(TemplateEngine.isSafeUrl("/announcements/abc")).toBe(true);
  });

  it("sanitizes dangerous URLs to null while preserving safe relative and https URLs", () => {
    expect(TemplateEngine.sanitizeUrl("javascript:alert(1)")).toBeNull();
    expect(TemplateEngine.sanitizeUrl("data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==")).toBeNull();
    expect(TemplateEngine.sanitizeUrl("//malicious.com/steal")).toBeNull();
    expect(TemplateEngine.sanitizeUrl("/events/safe-event")).toBe("/events/safe-event");
    expect(TemplateEngine.sanitizeUrl("https://iitb.ac.in/announcements")).toBe("https://iitb.ac.in/announcements");
  });

  it("renders non-string variable primitives safely", () => {
    const template = "Count: {{count}}, Active: {{active}}";
    const result = TemplateEngine.render(template, {
      count: 42,
      active: true,
    });
    expect(result).toBe("Count: 42, Active: true");
  });

  it("replaces missing variables with empty string", () => {
    const template = "Dear {{name}}, your ticket is {{ticket}}.";
    const result = TemplateEngine.render(template, {
      name: "Rohan",
    });
    expect(result).toBe("Dear Rohan, your ticket is .");
  });
});
