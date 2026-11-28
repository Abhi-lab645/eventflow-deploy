import { describe, expect, it } from "vitest";
import {
  TaskCreateInputSchema,
  TaskUpdateInputSchema,
  TaskStatusUpdateInputSchema,
  TaskChecklistCreateInputSchema,
  TaskCommentCreateInputSchema,
  TaskDependencyCreateInputSchema,
  TaskPriority,
  TaskStatus,
  TaskDependencyType,
} from "./task.types";

describe("Task Types & Schemas (Prompt 78)", () => {
  it("validates TaskCreateInputSchema with valid inputs", () => {
    const valid = {
      title: "Prepare Registration Badges",
      description: "Print and sort 500 attendee badges alphabetically",
      priority: TaskPriority.HIGH,
      dueDate: "2026-12-01T10:00:00.000Z",
      estimatedHours: 4,
      assigneeMembershipIds: ["11111111-1111-1111-1111-111111111111"],
      initialChecklist: ["Order lanyards", "Print name inserts", "Assemble badges"],
    };

    const parsed = TaskCreateInputSchema.parse(valid);
    expect(parsed.title).toBe("Prepare Registration Badges");
    expect(parsed.priority).toBe(TaskPriority.HIGH);
    expect(parsed.estimatedHours).toBe(4);
    expect(parsed.initialChecklist).toHaveLength(3);
  });

  it("applies defaults on TaskCreateInputSchema", () => {
    const minimal = {
      title: "Setup projector",
    };
    const parsed = TaskCreateInputSchema.parse(minimal);
    expect(parsed.priority).toBe(TaskPriority.MEDIUM);
  });

  it("rejects empty title on TaskCreateInputSchema", () => {
    expect(() => TaskCreateInputSchema.parse({ title: "   " })).toThrow();
  });

  it("validates TaskUpdateInputSchema", () => {
    const valid = {
      priority: TaskPriority.URGENT,
      estimatedHours: 8,
      description: "Updated description",
    };
    const parsed = TaskUpdateInputSchema.parse(valid);
    expect(parsed.priority).toBe(TaskPriority.URGENT);
    expect(parsed.estimatedHours).toBe(8);
  });

  it("validates TaskStatusUpdateInputSchema", () => {
    const valid = {
      status: TaskStatus.IN_PROGRESS,
      reason: "Volunteer began working on venue layout",
    };
    const parsed = TaskStatusUpdateInputSchema.parse(valid);
    expect(parsed.status).toBe(TaskStatus.IN_PROGRESS);
    expect(parsed.reason).toBe("Volunteer began working on venue layout");
  });

  it("validates TaskChecklistCreateInputSchema", () => {
    const valid = {
      title: "Test audio feedback on stage",
      position: 1,
    };
    const parsed = TaskChecklistCreateInputSchema.parse(valid);
    expect(parsed.title).toBe("Test audio feedback on stage");
    expect(parsed.position).toBe(1);
  });

  it("validates TaskCommentCreateInputSchema", () => {
    const valid = {
      comment: "Audio cables have been delivered to main auditorium green room.",
    };
    const parsed = TaskCommentCreateInputSchema.parse(valid);
    expect(parsed.comment).toBe(
      "Audio cables have been delivered to main auditorium green room."
    );
  });

  it("validates TaskDependencyCreateInputSchema", () => {
    const valid = {
      dependsOnTaskId: "22222222-2222-2222-2222-222222222222",
      dependencyType: TaskDependencyType.FINISH_TO_START,
    };
    const parsed = TaskDependencyCreateInputSchema.parse(valid);
    expect(parsed.dependsOnTaskId).toBe("22222222-2222-2222-2222-222222222222");
    expect(parsed.dependencyType).toBe(TaskDependencyType.FINISH_TO_START);
  });
});
