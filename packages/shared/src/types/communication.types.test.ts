import { describe, it, expect } from "vitest";
import {
  AnnouncementAudience,
  AnnouncementPriority,
  DeliveryChannel,
  DeliveryStatus,
  NotificationType,
  CreateAnnouncementSchema,
  UpdateAnnouncementSchema,
  PublishAnnouncementSchema,
  PreviewAudienceSchema,
  UpdateNotificationPreferencesSchema,
  CreateMessageTemplateSchema,
  ListAnnouncementsQuerySchema,
} from "./communication.types";

describe("Communication Shared Types & Validation (Prompt 81)", () => {
  it("validates valid campus announcement input", () => {
    const valid = {
      title: "Annual Cultural Fest 2026 Announcement",
      content: "All students and faculty are invited to participate in the grand cultural celebrations.",
      targetAudience: AnnouncementAudience.ALL,
      priority: AnnouncementPriority.NORMAL,
      publishNow: false,
    };
    const parsed = CreateAnnouncementSchema.parse(valid);
    expect(parsed.title).toBe(valid.title);
    expect(parsed.targetAudience).toBe("ALL");
    expect(parsed.priority).toBe("NORMAL");
  });

  it("validates event announcement input with eventId", () => {
    const valid = {
      title: "Venue change for Robotics Workshop",
      content: "Please note that the workshop has moved to Hall B.",
      targetAudience: AnnouncementAudience.EVENT_REGISTRANTS,
      priority: AnnouncementPriority.HIGH,
      eventId: "c1279641-1902-4d1f-baf7-b7d7e04885c5",
      publishNow: true,
    };
    const parsed = CreateAnnouncementSchema.parse(valid);
    expect(parsed.eventId).toBe("c1279641-1902-4d1f-baf7-b7d7e04885c5");
    expect(parsed.publishNow).toBe(true);
  });

  it("rejects invalid announcement with title too short", () => {
    expect(() =>
      CreateAnnouncementSchema.parse({
        title: "Hi",
        content: "Valid content string here.",
        targetAudience: AnnouncementAudience.ALL,
      })
    ).toThrow();
  });

  it("validates audience preview input", () => {
    const preview = PreviewAudienceSchema.parse({
      targetAudience: AnnouncementAudience.STUDENTS,
    });
    expect(preview.targetAudience).toBe("STUDENTS");
    expect(preview.eventId).toBeUndefined();
  });

  it("validates notification preferences update", () => {
    const prefs = UpdateNotificationPreferencesSchema.parse({
      channel: DeliveryChannel.IN_APP,
      eventReminders: true,
      taskUpdates: false,
      approvalRequests: true,
      generalAnnouncements: true,
    });
    expect(prefs.channel).toBe("IN_APP");
    expect(prefs.eventReminders).toBe(true);
    expect(prefs.taskUpdates).toBe(false);
  });

  it("validates message template schema with valid key and variables", () => {
    const template = CreateMessageTemplateSchema.parse({
      templateKey: "event_schedule_update",
      title: "Schedule Update: {{eventTitle}}",
      body: "Hello {{participantName}}, the schedule for {{eventTitle}} has been updated.",
      channel: DeliveryChannel.IN_APP,
      variables: ["eventTitle", "participantName"],
    });
    expect(template.templateKey).toBe("event_schedule_update");
    expect(template.variables).toHaveLength(2);
  });

  it("rejects message template key with invalid characters", () => {
    expect(() =>
      CreateMessageTemplateSchema.parse({
        templateKey: "invalid key with spaces",
        title: "Test Title",
        body: "Test Body",
      })
    ).toThrow();
  });

  it("parses query parameters for list announcements", () => {
    const query = ListAnnouncementsQuerySchema.parse({
      targetAudience: "ALL",
      status: "PUBLISHED",
      limit: "50",
      offset: "10",
    });
    expect(query.limit).toBe(50);
    expect(query.offset).toBe(10);
    expect(query.status).toBe("PUBLISHED");
  });
});
