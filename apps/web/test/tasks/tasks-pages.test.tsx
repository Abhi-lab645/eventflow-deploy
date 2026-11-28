import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import EventTasksPage from "../../src/app/events/[eventId]/tasks/page";
import TaskDetailPage from "../../src/app/events/[eventId]/tasks/[taskId]/page";
import MyTasksPage from "../../src/app/my-tasks/page";
import { TaskPriority, TaskStatus, TaskDependencyType } from "@eventflow/shared";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

const { mockTasks, mockStats } = vi.hoisted(() => {
  const mTasks = [
    {
      id: "t0000000-0000-0000-0000-000000000001",
      universityId: "u1",
      eventId: "e0000000-0000-0000-0000-000000000001",
      teamId: "tm000000-0000-0000-0000-000000000001",
      teamName: "Logistics Team",
      teamCode: "LOG-01",
      title: "Setup Sound Equipment in Main Hall",
      description: "Install amplifiers and test wireless microphones.",
      priority: "HIGH" as any,
      status: "TODO" as any,
      dueDate: "2026-11-19T14:00:00Z",
      estimatedHours: 4,
      createdByMembershipId: "m-org",
      creatorName: "Prof. Sharma",
      createdAt: "2026-11-18T00:00:00Z",
      updatedAt: "2026-11-18T00:00:00Z",
      assignments: [
        {
          id: "a1",
          taskId: "t0000000-0000-0000-0000-000000000001",
          universityMembershipId: "m0000000-0000-0000-0000-000000000001",
          memberName: "Neha Patel",
          memberEmail: "neha@university.edu",
          memberRole: "VOLUNTEER",
          assignedAt: "2026-11-18T00:00:00Z",
        },
      ],
      checklistTotal: 2,
      checklistCompleted: 1,
      commentsCount: 1,
      dependenciesCount: 0,
      isBlockedByDependency: false,
      blockingDependencyTitles: [],
    },
  ];

  const mStats = {
    total: 1,
    todo: 1,
    inProgress: 0,
    inReview: 0,
    blocked: 0,
    completed: 0,
    cancelled: 0,
    overdue: 0,
    dueSoon: 1,
    completionPercentage: 0,
  };

  return { mockTasks: mTasks, mockStats: mStats };
});
vi.mock("next/navigation", () => ({
  useParams: () => ({
    eventId: "e0000000-0000-0000-0000-000000000001",
    taskId: "t0000000-0000-0000-0000-000000000001",
  }),
  useRouter: () => ({ push }),
  usePathname: () => "/events/e0000000-0000-0000-0000-000000000001/tasks",
}));

vi.mock("../../src/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", email: "organizer@university.edu", fullName: "Organizer User" },
    principal: {
      userId: "u1",
      email: "organizer@university.edu",
      roles: ["ORGANIZER"],
      permissions: ["event.update", "task.manage"],
    },
    status: "authenticated",
  }),
}));

vi.mock("../../src/components/layout/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("../../src/components/events/EventWorkspaceHeader", () => ({
  EventWorkspaceHeader: ({ event, activeTab }: any) => (
    <div data-testid="workspace-header">
      <span>{event?.title}</span>
      <span>Tab: {activeTab}</span>
    </div>
  ),
}));

vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue({
      id: "e0000000-0000-0000-0000-000000000001",
      title: "Annual Tech Symposium",
      status: "PUBLISHED",
      startTime: "2026-11-20T09:00:00Z",
      endTime: "2026-11-20T17:00:00Z",
    }),
  },
}));

vi.mock("../../src/lib/teams/client", () => ({
  teamsClient: {
    getEventTeams: vi.fn().mockResolvedValue({
      teams: [
        {
          id: "tm000000-0000-0000-0000-000000000001",
          name: "Logistics Team",
          code: "LOG-01",
        },
      ],
    }),
    getEligibleMembers: vi.fn().mockResolvedValue({
      members: [
        {
          membershipId: "m0000000-0000-0000-0000-000000000001",
          userId: "u1",
          fullName: "Neha Patel",
          email: "neha@university.edu",
          role: "STUDENT",
        },
      ],
    }),
  },
}));

vi.mock("../../src/lib/tasks/client", () => ({
  tasksClient: {
    listEventTasks: vi.fn().mockResolvedValue({
      tasks: mockTasks,
      stats: mockStats,
    }),
    getEventTaskStats: vi.fn().mockResolvedValue({
      stats: mockStats,
    }),
    createTask: vi.fn().mockResolvedValue({
      task: mockTasks[0],
    }),
    changeTaskStatus: vi.fn().mockResolvedValue({
      task: { ...mockTasks[0], status: "IN_PROGRESS" },
    }),
    getTask: vi.fn().mockResolvedValue({
      task: {
        ...mockTasks[0],
        checklists: [
          {
            id: "chk-1",
            taskId: "t0000000-0000-0000-0000-000000000001",
            title: "Check audio cable connections",
            isCompleted: true,
            position: 0,
            createdAt: "2026-11-18T00:00:00Z",
            updatedAt: "2026-11-18T00:00:00Z",
          },
          {
            id: "chk-2",
            taskId: "t0000000-0000-0000-0000-000000000001",
            title: "Test stage microphones",
            isCompleted: false,
            position: 1,
            createdAt: "2026-11-18T00:00:00Z",
            updatedAt: "2026-11-18T00:00:00Z",
          },
        ],
        comments: [
          {
            id: "com-1",
            taskId: "t0000000-0000-0000-0000-000000000001",
            authorMembershipId: "m0000000-0000-0000-0000-000000000001",
            authorName: "Neha Patel",
            authorEmail: "neha@university.edu",
            comment: "Cables inspected and soundboard powered up.",
            createdAt: "2026-11-18T01:00:00Z",
            updatedAt: "2026-11-18T01:00:00Z",
          },
        ],
        dependencies: [],
        dependents: [],
      },
    }),
    listMyTasks: vi.fn().mockResolvedValue({
      tasks: [
        {
          task: mockTasks[0],
          eventName: "Annual Tech Symposium",
          eventStartDate: "2026-11-20T09:00:00Z",
          isOverdue: false,
          isDueSoon: true,
        },
      ],
    }),
    updateChecklistItem: vi.fn().mockResolvedValue({
      item: {
        id: "chk-2",
        taskId: "t0000000-0000-0000-0000-000000000001",
        title: "Test stage microphones",
        isCompleted: true,
        position: 1,
        createdAt: "2026-11-18T00:00:00Z",
        updatedAt: "2026-11-18T00:00:00Z",
      },
    }),
    addComment: vi.fn().mockResolvedValue({
      comment: {
        id: "com-2",
        taskId: "t0000000-0000-0000-0000-000000000001",
        authorMembershipId: "m0000000-0000-0000-0000-000000000001",
        authorName: "Neha Patel",
        authorEmail: "neha@university.edu",
        comment: "Test mics passed audio check.",
        createdAt: "2026-11-18T02:00:00Z",
        updatedAt: "2026-11-18T02:00:00Z",
      },
    }),
    assignMember: vi.fn().mockResolvedValue({
      assignment: {
        id: "a2",
        taskId: "t0000000-0000-0000-0000-000000000001",
        universityMembershipId: "m2",
        memberName: "Rahul Roy",
        memberEmail: "rahul@university.edu",
        memberRole: "VOLUNTEER",
        assignedAt: "2026-11-18T00:00:00Z",
      },
    }),
  },
}));

describe("Event Tasks Frontend & Kanban (Prompt 78)", () => {
  it("renders the 5-column Kanban board with KPI metrics strip and task card", async () => {
    render(<EventTasksPage />);

    await waitFor(() => {
      expect(screen.getByText("Annual Tech Symposium")).toBeDefined();
      expect(screen.getByText("Total Tasks")).toBeDefined();
      expect(screen.getAllByText("To Do").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("In Progress").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("In Review").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("Blocked").length).toBeGreaterThanOrEqual(2);
      expect(screen.getAllByText("Completed").length).toBeGreaterThanOrEqual(2);
    });

    // Verify task title rendered
    const titleElements = await screen.findAllByText("Setup Sound Equipment in Main Hall");
    expect(titleElements.length).toBeGreaterThan(0);
    expect(screen.getByText("LOG-01")).toBeDefined();
  });

  it("opens Create Task modal when Create Task button is clicked", async () => {
    render(<EventTasksPage />);

    const createBtn = await screen.findByRole("button", { name: /create task/i });
    fireEvent.click(createBtn);

    await waitFor(() => {
      expect(screen.getByText("Add a new preparation task for Annual Tech Symposium")).toBeDefined();
      expect(screen.getByPlaceholderText(/e.g. Set up audio mixer/i)).toBeDefined();
    });
  });

  it("renders TaskDetailPage with checklists, comments, and action buttons", async () => {
    render(<TaskDetailPage />);

    await waitFor(() => {
      const titleElements = screen.getAllByText("Setup Sound Equipment in Main Hall");
      expect(titleElements.length).toBeGreaterThan(0);
      expect(screen.getByText("Install amplifiers and test wireless microphones.")).toBeDefined();
      expect(screen.getByText("Preparation Checklist (1/2)")).toBeDefined();
      expect(screen.getByText("Check audio cable connections")).toBeDefined();
      expect(screen.getByText("Test stage microphones")).toBeDefined();
      expect(screen.getByText("Cables inspected and soundboard powered up.")).toBeDefined();
    });

    // Action button to start working
    expect(screen.getByRole("button", { name: /start working/i })).toBeDefined();
  });

  it("renders MyTasksPage with assigned tasks and active filters", async () => {
    render(<MyTasksPage />);

    await waitFor(() => {
      expect(screen.getByText("My Assigned Tasks")).toBeDefined();
      expect(screen.getByText("Setup Sound Equipment in Main Hall")).toBeDefined();
      expect(screen.getByText("Annual Tech Symposium")).toBeDefined();
    });

    expect(screen.getByRole("button", { name: /start work/i })).toBeDefined();
  });
});
