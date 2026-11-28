import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ManagementAccessPage from "../../src/app/management/access/page";

describe("management role entry", () => {
  it("offers institutional role paths and sends students to public events", () => {
    render(<ManagementAccessPage />);
    expect(screen.getByRole("heading", { name: /choose your management role/i })).toBeDefined();
    expect(screen.queryByRole("link", { name: /sign up as student/i })).toBeNull();
    expect(screen.getByRole("link", { name: /sign in as organizer/i }).getAttribute("href"))
      .toBe("/login?role=organizer");
    expect(screen.getByText(/administrator review/i)).toBeDefined();
    expect(screen.getByRole("link", { name: /browse public events/i }).getAttribute("href"))
      .toBe("/discover");
  });
});
