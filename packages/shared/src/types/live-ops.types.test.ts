import { describe, it, expect } from "vitest";
import {
  ReadinessStatus,
  IncidentSeverity,
  IncidentStatus,
  LiveUpdateType,
  CreateChecklistSchema,
  CreateReadinessItemSchema,
  CreateIncidentSchema,
  TransitionIncidentStatusSchema,
  CreateEventStatusUpdateSchema,
} from "./live-ops.types";

describe("Live Operations Shared Contracts & Validation (Prompt 82)", () => {
  it("validates ReadinessStatus enum values", () => {
    expect(ReadinessStatus.DRAFT).toBe("DRAFT");
    expect(ReadinessStatus.IN_PROGRESS).toBe("IN_PROGRESS");
    expect(ReadinessStatus.READY).toBe("READY");
    expect(ReadinessStatus.BLOCKED).toBe("BLOCKED");
    expect(ReadinessStatus.COMPLETED).toBe("COMPLETED");
  });

  it("validates IncidentSeverity and IncidentStatus enums", () => {
    expect(IncidentSeverity.CRITICAL).toBe("CRITICAL");
    expect(IncidentStatus.OPEN).toBe("OPEN");
    expect(IncidentStatus.INVESTIGATING).toBe("INVESTIGATING");
    expect(IncidentStatus.MITIGATED).toBe("MITIGATED");
    expect(IncidentStatus.RESOLVED).toBe("RESOLVED");
    expect(IncidentStatus.CLOSED).toBe("CLOSED");
  });

  it("validates CreateChecklistSchema inputs", () => {
    const valid = CreateChecklistSchema.parse({ name: "Stage & AV Pre-Flight" });
    expect(valid.name).toBe("Stage & AV Pre-Flight");

    expect(() => CreateChecklistSchema.parse({ name: "" })).toThrow();
  });

  it("validates CreateReadinessItemSchema with defaults", () => {
    const item = CreateReadinessItemSchema.parse({
      title: "Audio Soundcheck with Main Speaker",
      category: "Technical",
    });
    expect(item.isMandatory).toBe(true);
    expect(item.title).toBe("Audio Soundcheck with Main Speaker");
  });

  it("validates CreateIncidentSchema with severity validation", () => {
    const incident = CreateIncidentSchema.parse({
      title: "Main Stage Projector Flickering",
      description: "HDMI 2 connection is losing signal intermittently.",
      severity: IncidentSeverity.HIGH,
    });
    expect(incident.severity).toBe("HIGH");

    expect(() =>
      CreateIncidentSchema.parse({
        title: "Hi", // too short (< 3)
        description: "Test description",
      })
    ).toThrow();
  });

  it("validates TransitionIncidentStatusSchema", () => {
    const transition = TransitionIncidentStatusSchema.parse({
      status: IncidentStatus.INVESTIGATING,
      updateNotes: "AV technician dispatched to test backup cable.",
    });
    expect(transition.status).toBe("INVESTIGATING");
  });

  it("validates CreateEventStatusUpdateSchema with default updateType", () => {
    const update = CreateEventStatusUpdateSchema.parse({
      title: "Keynote Starting in 10 Minutes",
      message: "Please proceed to Main Auditorium Hall A for opening remarks.",
    });
    expect(update.updateType).toBe(LiveUpdateType.GENERAL);
    expect(update.notifyParticipants).toBe(false);
  });
});
