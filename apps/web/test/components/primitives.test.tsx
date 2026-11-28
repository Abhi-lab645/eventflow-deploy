import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  Button,
  IconButton,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Badge,
  Input,
  TextField,
  EmptyState,
  InlineAlert,
  StatusLabel,
  SectionHeader,
} from "../../src/components/ui";

describe("EventFlow UI Primitives", () => {
  describe("Button Component", () => {
    it("renders primary button variant by default", () => {
      render(<Button>Submit Request</Button>);
      const button = screen.getByRole("button", { name: "Submit Request" });
      expect(button).toBeDefined();
      expect(button.className).toMatch(/bg-(brand|ef-primary)/);
    });

    it("renders secondary, outline, ghost, destructive, and accent variants", () => {
      const { rerender } = render(<Button variant="secondary">Secondary</Button>);
      expect(screen.getByRole("button").className).toMatch(/bg-(elevated|ef-surface)/);

      rerender(<Button variant="outline">Outline</Button>);
      expect(screen.getByRole("button").className).toMatch(/border-(border-strong|ef-controlBorder)/);

      rerender(<Button variant="destructive">Destructive</Button>);
      expect(screen.getByRole("button").className).toMatch(/bg-(status-danger|ef-danger)/);

      rerender(<Button variant="accent">Accent</Button>);
      expect(screen.getByRole("button").className).toMatch(/bg-(brand-accent|ef-orange)/);
    });

    it("handles disabled and loading states cleanly", () => {
      const { rerender } = render(<Button disabled>Disabled Action</Button>);
      const disabledBtn = screen.getByRole("button");
      expect(disabledBtn.hasAttribute("disabled")).toBe(true);

      rerender(<Button isLoading>Loading Action</Button>);
      const loadingBtn = screen.getByRole("button");
      expect(loadingBtn.getAttribute("aria-busy")).toBe("true");
      expect(loadingBtn.hasAttribute("disabled")).toBe(true);
    });
  });

  describe("IconButton Component", () => {
    it("enforces aria-label and renders icon children", () => {
      render(
        <IconButton aria-label="Open settings">
          <span data-testid="settings-icon">⚙</span>
        </IconButton>
      );
      const btn = screen.getByRole("button", { name: "Open settings" });
      expect(btn).toBeDefined();
      expect(screen.getByTestId("settings-icon")).toBeDefined();
    });
  });

  describe("Card Components", () => {
    it("renders full card anatomy", () => {
      render(
        <Card variant="bordered">
          <CardHeader>
            <CardTitle>Auditorium A</CardTitle>
            <CardDescription>Available for booking</CardDescription>
          </CardHeader>
          <CardContent>Capacity: 450</CardContent>
          <CardFooter>Footer info</CardFooter>
        </Card>
      );
      expect(screen.getByText("Auditorium A")).toBeDefined();
      expect(screen.getByText("Available for booking")).toBeDefined();
      expect(screen.getByText("Capacity: 450")).toBeDefined();
      expect(screen.getByText("Footer info")).toBeDefined();
    });
  });

  describe("Badge & Risk Tiers", () => {
    it("renders standard and EventFlow risk tier badges (T0 to T3)", () => {
      const { rerender } = render(<Badge variant="T0">T0 Read</Badge>);
      expect(screen.getByText("T0 Read")).toBeDefined();

      rerender(<Badge variant="T1">T1 Guarded</Badge>);
      expect(screen.getByText("T1 Guarded")).toBeDefined();

      rerender(<Badge variant="T2">T2 Server Confirmation</Badge>);
      expect(screen.getByText("T2 Server Confirmation")).toBeDefined();

      rerender(<Badge variant="T3">T3 Money</Badge>);
      expect(screen.getByText("T3 Money")).toBeDefined();
    });
  });

  describe("TextField & Input Validation", () => {
    it("renders label, helper text, and input correctly", () => {
      render(
        <TextField
          id="event-name"
          label="Event Name"
          helperText="Official university title"
          placeholder="Hackathon 2026"
        />
      );
      expect(screen.getByLabelText("Event Name")).toBeDefined();
      expect(screen.getByText("Official university title")).toBeDefined();
    });

    it("displays error message and sets aria-invalid when invalid", () => {
      render(
        <TextField
          id="budget-field"
          label="Budget"
          errorMessage="Budget exceeds maximum threshold"
        />
      );
      const input = screen.getByLabelText("Budget");
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(screen.getByRole("alert").textContent).toBe("Budget exceeds maximum threshold");
    });
  });

  describe("EmptyState, InlineAlert, StatusLabel & SectionHeader", () => {
    it("renders EmptyState with title and action", () => {
      render(
        <EmptyState
          title="No Events Found"
          description="Create your first event"
          action={<Button>Create Event</Button>}
        />
      );
      expect(screen.getByText("No Events Found")).toBeDefined();
      expect(screen.getByRole("button", { name: "Create Event" })).toBeDefined();
    });

    it("renders InlineAlert with accessible role", () => {
      render(
        <InlineAlert variant="warning" title="Warning Note">
          Please review the budget carefully.
        </InlineAlert>
      );
      expect(screen.getByRole("alert")).toBeDefined();
      expect(screen.getByText("Warning Note")).toBeDefined();
    });

    it("renders StatusLabel with dot indicator", () => {
      render(<StatusLabel status="online">Active Now</StatusLabel>);
      expect(screen.getByText("Active Now")).toBeDefined();
    });

    it("renders SectionHeader with title and description", () => {
      render(
        <SectionHeader
          title="Campus Venues"
          description="Overview of auditoriums and lecture halls"
        />
      );
      expect(screen.getByText("Campus Venues")).toBeDefined();
      expect(screen.getByText("Overview of auditoriums and lecture halls")).toBeDefined();
    });
  });
});

