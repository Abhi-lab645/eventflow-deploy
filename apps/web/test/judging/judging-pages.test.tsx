import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import EventCompetitionHubPage from "../../src/app/events/[eventId]/competition/page";
import JudgingRubricsPage from "../../src/app/events/[eventId]/judging/rubrics/page";
import JudgeAssignmentsPage from "../../src/app/events/[eventId]/judging/judges/page";
import SubmitProjectPage from "../../src/app/events/[eventId]/submit/page";
import SubmissionDetailPage from "../../src/app/events/[eventId]/submissions/[submissionId]/page";
import JudgingOverviewPage from "../../src/app/events/[eventId]/judging/page";
import EvaluateSubmissionPage from "../../src/app/events/[eventId]/judging/evaluate/[submissionId]/page";
import EventResultsLeaderboardPage from "../../src/app/events/[eventId]/results/page";
import {
  type JudgingRubricDto,
  type JudgeAssignmentDto,
  type SubmissionDto,
  type EventResultsSummaryDto,
  type CompetitionOverviewDto,
} from "@eventflow/shared";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

const mockEvent = {
  id: "ev-test-1",
  title: "Hackathon 2026 Live",
  slug: "hackathon-2026-live",
  shortDescription: "Annual university technical hackathon.",
  status: "APPROVED",
  startTime: "2026-11-20T09:00:00Z",
  endTime: "2026-11-21T18:00:00Z",
  category: { id: "cat-1", name: "Hackathons" },
  campus: { id: "camp-1", name: "Main Campus" },
};

const mockOverview: CompetitionOverviewDto = {
  eventId: "ev-test-1",
  hasCompetition: true,
  rubricsCount: 1,
  activeRubricId: "rub-1",
  activeRubricName: "Engineering Innovation Rubric",
  judgesCount: 2,
  submissionsCount: 3,
  completedEvaluationsCount: 2,
  totalExpectedEvaluations: 6,
  resultsPublished: true,
  userSubmissionId: "sub-1",
  isUserJudge: true,
  userJudgeAssignmentId: "asg-1",
};

const mockRubrics: JudgingRubricDto[] = [
  {
    id: "rub-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    name: "Engineering Innovation Rubric",
    description: "Criteria for technical depth and design",
    maxScore: 100,
    isActive: true,
    isLocked: false,
    criteriaCount: 2,
    createdAt: "2026-11-18T10:00:00Z",
    updatedAt: "2026-11-18T10:00:00Z",
    criteria: [
      {
        id: "crit-1",
        rubricId: "rub-1",
        name: "Technical Complexity",
        description: "Depth of architecture",
        maxPoints: 50,
        weight: 50,
        sequenceOrder: 1,
        createdAt: "2026-11-18T10:00:00Z",
        updatedAt: "2026-11-18T10:00:00Z",
      },
      {
        id: "crit-2",
        rubricId: "rub-1",
        name: "Design & UX",
        description: "Usability and responsive layout",
        maxPoints: 50,
        weight: 50,
        sequenceOrder: 2,
        createdAt: "2026-11-18T10:00:00Z",
        updatedAt: "2026-11-18T10:00:00Z",
      },
    ],
  },
];

const mockJudges: JudgeAssignmentDto[] = [
  {
    id: "asg-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    judgeMembershipId: "mem-j1",
    judgeName: "Prof. Arvind Rao",
    judgeEmail: "arvind.rao@iitb.ac.in",
    rubricId: "rub-1",
    rubricName: "Engineering Innovation Rubric",
    trackOrCategory: "Autonomous Systems",
    status: "ACTIVE",
    assignedSubmissionsCount: 3,
    completedEvaluationsCount: 2,
    pendingEvaluationsCount: 1,
    createdAt: "2026-11-18T10:00:00Z",
  },
];

const mockSubmissions: SubmissionDto[] = [
  {
    id: "sub-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    registrationId: "reg-1",
    submitterName: "Rohan Verma",
    submitterEmail: "rohan@iitb.ac.in",
    teamId: null,
    title: "Autonomous Quadcopter Navigation",
    abstract: "Vision-based SLAM and obstacle avoidance for indoor environments.",
    repositoryUrl: "https://github.com/iitb/quad-nav",
    liveDemoUrl: "https://quad.iitb.ac.in",
    videoUrl: "https://youtube.com/watch?v=123",
    status: "SCORED",
    submittedAt: "2026-11-18T12:00:00Z",
    createdAt: "2026-11-18T11:00:00Z",
    updatedAt: "2026-11-18T12:00:00Z",
    files: [
      {
        id: "f-1",
        submissionId: "sub-1",
        fileId: "file-1",
        fileName: "technical_paper.pdf",
        fileUrl: "https://files.iitb.ac.in/paper.pdf",
        fileType: "application/pdf",
        createdAt: "2026-11-18T12:00:00Z",
      },
    ],
    evaluationsCount: 2,
    averageScore: 92.5,
  },
];

const mockResults: EventResultsSummaryDto = {
  eventId: "ev-test-1",
  eventTitle: "Hackathon 2026 Live",
  isPublished: true,
  announcedAt: "2026-11-18T15:00:00Z",
  totalSubmissions: 1,
  scoredSubmissions: 1,
  results: [
    {
      id: "res-1",
      submissionId: "sub-1",
      submissionTitle: "Autonomous Quadcopter Navigation",
      submitterName: "Rohan Verma",
      rank: 1,
      awardTitle: "Grand Champion - Best Technical System",
      prizeAmount: 50000,
      prizePaise: "5000000",
      averageScore: 92.5,
      totalEvaluations: 2,
      announcedAt: "2026-11-18T15:00:00Z",
    },
  ],
};

vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "ev-test-1", submissionId: "sub-1" }),
  useRouter: () => ({ push }),
  usePathname: () => "/events/ev-test-1/competition",
}));

vi.mock("../../src/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "u-1", email: "organizer@university.edu" },
    principal: {
      userId: "u-1",
      universityId: "univ-1",
      membershipId: "mem-lead",
      roles: ["ORGANIZER"],
      permissions: ["event.update", "event.manage"],
    },
  }),
}));

vi.mock("../../src/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn(async () => mockEvent),
  },
}));

vi.mock("../../src/lib/judging/client", () => ({
  judgingClient: {
    getCompetitionOverview: vi.fn(async () => mockOverview),
    listRubrics: vi.fn(async () => mockRubrics),
    getRubric: vi.fn(async () => mockRubrics[0]),
    createRubric: vi.fn(async (_eid, input) => ({
      id: "rub-2",
      universityId: "univ-1",
      eventId: "ev-test-1",
      name: input.name,
      description: input.description ?? null,
      maxScore: input.maxScore,
      isActive: input.isActive,
      isLocked: false,
      criteriaCount: input.criteria.length,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      criteria: input.criteria,
    })),
    listJudges: vi.fn(async () => mockJudges),
    assignJudge: vi.fn(async (_eid, input) => ({
      ...mockJudges[0],
      id: "asg-2",
      judgeMembershipId: input.judgeMembershipId,
    })),
    listSubmissions: vi.fn(async () => mockSubmissions),
    getSubmission: vi.fn(async () => mockSubmissions[0]),
    createSubmission: vi.fn(async (_eid, input) => ({
      ...mockSubmissions[0],
      id: "sub-2",
      title: input.title,
    })),
    getScore: vi.fn(async () => null),
    listScoresForSubmission: vi.fn(async () => []),
    submitScore: vi.fn(async (_eid, _sid, input) => ({
      id: "sc-1",
      rubricId: input.rubricId,
      rubricName: "Engineering Innovation Rubric",
      judgeAssignmentId: "asg-1",
      judgeName: "Prof. Arvind Rao",
      submissionId: "sub-1",
      totalScore: 90,
      feedback: input.feedback,
      isFinalized: input.isFinalized,
      submittedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: [],
    })),
    getResults: vi.fn(async () => mockResults),
    publishResults: vi.fn(async () => mockResults),
    listMySubmissions: vi.fn(async () => mockSubmissions),
    listMyJudging: vi.fn(async () => []),
  },
}));

describe("Judging and Competition Frontend Components Test Suite (Prompt 83)", () => {
  it("renders Competition Landing Hub with overview metrics and actions", async () => {
    render(<EventCompetitionHubPage />);
    await waitFor(() => {
      expect(screen.getByText("Competition Hub & Submissions")).toBeDefined();
      expect(screen.getByText("Engineering Innovation Rubric")).toBeDefined();
    });
  });

  it("renders Rubrics Builder Workspace with criteria list", async () => {
    render(<JudgingRubricsPage />);
    await waitFor(() => {
      expect(screen.getByText("Judging Rubrics & Evaluation Criteria")).toBeDefined();
      expect(screen.getByText("Technical Complexity")).toBeDefined();
      expect(screen.getByText("Design & UX")).toBeDefined();
    });
  });

  it("renders Judge Roster and workload progress", async () => {
    render(<JudgeAssignmentsPage />);
    await waitFor(() => {
      expect(screen.getByText("Evaluation Panel & Judge Workload")).toBeDefined();
      expect(screen.getByText("Prof. Arvind Rao")).toBeDefined();
      expect(screen.getByText("Autonomous Systems")).toBeDefined();
    });
  });

  it("renders Project Submission Form", async () => {
    render(<SubmitProjectPage />);
    await waitFor(() => {
      expect(screen.getByText("Submit Your Project")).toBeDefined();
      expect(screen.getByText("Project Title *")).toBeDefined();
    });
  });

  it("renders Submission Detail view with project links and files", async () => {
    render(<SubmissionDetailPage />);
    await waitFor(() => {
      expect(screen.getByText("Autonomous Quadcopter Navigation")).toBeDefined();
      expect(screen.getByText("Rohan Verma")).toBeDefined();
      expect(screen.getByText("Code Repository")).toBeDefined();
      expect(screen.getByText("technical_paper.pdf")).toBeDefined();
    });
  });

  it("renders Judging Panel submissions overview table", async () => {
    render(<JudgingOverviewPage />);
    await waitFor(() => {
      expect(screen.getByText("Judging Operations & Evaluation Dashboard")).toBeDefined();
      expect(screen.getByText("Autonomous Quadcopter Navigation")).toBeDefined();
      expect(screen.getByText("92.5 pts")).toBeDefined();
    });
  });

  it("renders Evaluation Scoring workspace with interactive criteria", async () => {
    render(<EvaluateSubmissionPage />);
    await waitFor(() => {
      expect(screen.getByText(/Evaluate:/)).toBeDefined();
      expect(screen.getByText("Technical Complexity")).toBeDefined();
      expect(screen.getByText("Design & UX")).toBeDefined();
      expect(screen.getByText("Finalize & Submit Score")).toBeDefined();
    });
  });

  it("renders Official Results Leaderboard with podium and ranks", async () => {
    render(<EventResultsLeaderboardPage />);
    await waitFor(() => {
      expect(screen.getByText("Competition Leaderboard & Official Awards")).toBeDefined();
      expect(screen.getAllByText("Autonomous Quadcopter Navigation").length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText("Grand Champion - Best Technical System").length).toBeGreaterThanOrEqual(1);
    });
  });
});
