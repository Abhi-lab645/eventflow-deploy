import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import EventCertificatesPage from "../../src/app/events/[eventId]/certificates/page";
import EventFeedbackBuilderPage from "../../src/app/events/[eventId]/feedback/page";
import ParticipantFeedbackRespondPage from "../../src/app/events/[eventId]/feedback/respond/page";
import EventFeedbackResponsesPage from "../../src/app/events/[eventId]/feedback/responses/page";
import CertificateTemplatesPage from "../../src/app/certificate-templates/page";
import MyCertificatesPage from "../../src/app/my-certificates/page";
import CertificateDetailPage from "../../src/app/my-certificates/[certificateId]/page";
import PublicCertificateVerificationPage from "../../src/app/verify/certificate/[credential]/page";
import { postEventClient } from "@/lib/post-event/client";

const {
  push,
  mockEvent,
  mockTemplate,
  mockCertificate,
  mockFeedbackForm,
  mockAnalytics,
} = vi.hoisted(() => {
  const mockEvent = {
    id: "ev-test-1",
    title: "Robotics & AI Summit 2026",
    slug: "robotics-ai-summit-2026",
    shortDescription: "Annual robotics championship summit.",
    status: "COMPLETED",
    startTime: "2026-11-18T09:00:00Z",
    endTime: "2026-11-19T18:00:00Z",
    category: { id: "cat-1", name: "Technical", code: "TECH" },
    campus: { id: "camp-1", name: "Main Campus" },
  };

  const mockTemplate = {
    id: "tmpl-1",
    universityId: "univ-1",
    name: "IITB Participation Standard",
    description: "Standard university participation certificate",
    layoutConfig: {
      orientation: "LANDSCAPE" as const,
      style: "CLASSIC" as const,
      title: "Certificate of Participation",
      bodyTemplate: "Presented to {{recipientName}}.",
      signatoryName: "Prof. S. R. Raman",
      signatoryTitle: "Dean of Student Affairs",
      accentColor: "#176B63",
      showQrCode: true,
      showIssueDate: true,
      showCertificateNumber: true,
    },
    backgroundFileId: null,
    status: "ACTIVE",
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-18T00:00:00Z",
  };

  const mockCertificate = {
    id: "cert-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    certificateTemplateId: "tmpl-1",
    recipientUserId: "user-1",
    recipientMembershipId: "mem-1",
    recipientName: "Abhinav Kumar",
    certificateNumber: "CERT-ROBO-PART-1234",
    certificateType: "PARTICIPATION" as const,
    status: "ISSUED" as const,
    verificationToken: "TOKEN_ROBO_ABC",
    issueDate: "2026-11-19T10:00:00Z",
    fileId: "file-1",
    fileUrl: "/api/certificates/file-1/download",
    qrVerificationUrl: "http://localhost:3000/verify/certificate/TOKEN_ROBO_ABC",
    metadata: { awardTitle: "Grand Champion" },
    revokedAt: null,
    revocationReason: null,
    eventTitle: "Robotics & AI Summit 2026",
    universityName: "Indian Institute of Technology Bengaluru",
    createdAt: "2026-11-19T10:00:00Z",
  };

  const mockFeedbackForm = {
    id: "form-1",
    universityId: "univ-1",
    eventId: "ev-test-1",
    title: "Summit Attendee Feedback",
    description: "Share your experience",
    isActive: true,
    isPublished: true,
    isAnonymous: false,
    allowMultiple: false,
    publishedAt: "2026-11-19T00:00:00Z",
    closedAt: null,
    createdAt: "2026-11-18T00:00:00Z",
    updatedAt: "2026-11-19T00:00:00Z",
    questions: [
      {
        id: "q-1",
        feedbackFormId: "form-1",
        questionText: "How would you rate the event organization?",
        questionType: "RATING" as const,
        isRequired: true,
        sequenceOrder: 1,
      },
      {
        id: "q-2",
        feedbackFormId: "form-1",
        questionText: "Would you recommend this event to peers? (0-10)",
        questionType: "NPS" as const,
        isRequired: true,
        sequenceOrder: 2,
      },
    ],
    responsesCount: 5,
  };

  const mockAnalytics = {
    formId: "form-1",
    totalResponses: 5,
    averageRating: 4.8,
    npsScore: 80,
    npsBreakdown: { promoters: 4, passives: 1, detractors: 0 },
    ratingDistribution: { 5: 4, 4: 1, 3: 0, 2: 0, 1: 0 },
    questions: [
      {
        questionId: "q-1",
        questionText: "How would you rate the event organization?",
        questionType: "RATING" as const,
        responsesCount: 5,
        averageRating: 4.8,
      },
    ],
  };

  return {
    push: vi.fn(),
    mockEvent,
    mockTemplate,
    mockCertificate,
    mockFeedbackForm,
    mockAnalytics,
  };
});

vi.mock("next/navigation", () => ({
  useParams: () => ({ eventId: "ev-test-1", certificateId: "cert-1", credential: "TOKEN_ROBO_ABC" }),
  useRouter: () => ({ push }),
  usePathname: () => "/events/ev-test-1/certificates",
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    principal: {
      userId: "user-1",
      roles: ["ORGANIZER", "ADMIN"],
      permissions: ["event.update", "event.manage"],
    },
  }),
}));

vi.mock("@/lib/events/client", () => ({
  eventsClient: {
    getEvent: vi.fn().mockResolvedValue(mockEvent),
  },
}));

vi.mock("@/lib/post-event/client", () => ({
  postEventClient: {
    listTemplates: vi.fn().mockResolvedValue([mockTemplate]),
    getTemplate: vi.fn().mockResolvedValue(mockTemplate),
    createTemplate: vi.fn().mockResolvedValue(mockTemplate),
    updateTemplate: vi.fn().mockResolvedValue(mockTemplate),
    listEventCertificates: vi.fn().mockResolvedValue([mockCertificate]),
    previewEligibility: vi.fn().mockResolvedValue([
      {
        userId: "user-1",
        fullName: "Abhinav Kumar",
        email: "abhinav@iitb.ac.in",
        status: "ELIGIBLE",
        reason: "Attendance confirmed",
        hasCheckedIn: true,
      },
    ]),
    issueCertificates: vi.fn().mockResolvedValue({ issuedCount: 1, certificates: [mockCertificate] }),
    revokeCertificate: vi.fn().mockResolvedValue({ ...mockCertificate, status: "REVOKED" }),
    listMyCertificates: vi.fn().mockResolvedValue([mockCertificate]),
    getCertificate: vi.fn().mockResolvedValue(mockCertificate),
    getDownloadUrl: vi.fn().mockReturnValue("http://localhost:4000/api/certificates/cert-1/download"),
    verifyPublicCertificate: vi.fn().mockResolvedValue({
      valid: true,
      status: "ISSUED",
      recipientName: "Abhinav Kumar",
      certificateNumber: "CERT-ROBO-PART-1234",
      certificateType: "PARTICIPATION",
      universityName: "Indian Institute of Technology Bengaluru",
      eventTitle: "Robotics & AI Summit 2026",
      issueDate: "2026-11-19T10:00:00Z",
      awardTitle: "Grand Champion",
    }),
    getEventFeedbackForm: vi.fn().mockResolvedValue(mockFeedbackForm),
    createFeedbackForm: vi.fn().mockResolvedValue(mockFeedbackForm),
    updateFeedbackForm: vi.fn().mockResolvedValue(mockFeedbackForm),
    publishFeedbackForm: vi.fn().mockResolvedValue(mockFeedbackForm),
    closeFeedbackForm: vi.fn().mockResolvedValue({ ...mockFeedbackForm, isActive: false }),
    addFeedbackQuestion: vi.fn().mockResolvedValue({ id: "q-3" }),
    deleteFeedbackQuestion: vi.fn().mockResolvedValue({ success: true }),
    checkUserResponse: vi.fn().mockResolvedValue({ hasSubmitted: false }),
    submitFeedbackResponse: vi.fn().mockResolvedValue({ responseId: "resp-1", submittedAt: "2026-11-19T10:00:00Z" }),
    listFeedbackResponses: vi.fn().mockResolvedValue([
      {
        id: "resp-1",
        submittedAt: "2026-11-19T10:00:00Z",
        isAnonymous: false,
        respondentName: "Abhinav Kumar",
        respondentEmail: "abhinav@iitb.ac.in",
        answers: [{ questionId: "q-1", questionText: "Rate", ratingValue: 5 }],
      },
    ]),
    getFeedbackAnalytics: vi.fn().mockResolvedValue(mockAnalytics),
  },
}));

describe("Prompt 84 Frontend Pages Unit Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("1. renders Event Certificates page with metrics and issued list", async () => {
    render(<EventCertificatesPage />);
    await waitFor(() => {
      expect(screen.getByText("Issued Credentials (1)")).toBeDefined();
      expect(screen.getByText("Abhinav Kumar")).toBeDefined();
      expect(screen.getByText("CERT-ROBO-PART-1234")).toBeDefined();
    });
  });

  it("2. renders Event Feedback Builder page with questions and controls", async () => {
    render(<EventFeedbackBuilderPage />);
    await waitFor(() => {
      expect(screen.getByDisplayValue("Summit Attendee Feedback")).toBeDefined();
      expect(screen.getByText(/How would you rate the event organization/i)).toBeDefined();
      expect(screen.getByText("Responses & Analytics")).toBeDefined();
    });
  });

  it("3. renders Participant Feedback Respond questionnaire", async () => {
    render(<ParticipantFeedbackRespondPage />);
    await waitFor(() => {
      expect(screen.getByText("Summit Attendee Feedback")).toBeDefined();
      expect(screen.getByText(/How would you rate the event organization/i)).toBeDefined();
      expect(screen.getByText("Submit Feedback")).toBeDefined();
    });
  });

  it("4. renders Event Feedback Responses and Analytics dashboard with NPS score", async () => {
    render(<EventFeedbackResponsesPage />);
    await waitFor(() => {
      expect(screen.getByText("+80")).toBeDefined(); // NPS Score
      expect(screen.getAllByText("4.8").length).toBeGreaterThanOrEqual(1); // Avg Rating
      expect(screen.getByText("Total Responses")).toBeDefined();
    });
  });

  it("5. renders Institutional Certificate Templates page", async () => {
    render(<CertificateTemplatesPage />);
    await waitFor(() => {
      expect(screen.getByText("Institutional Certificate Templates")).toBeDefined();
      expect(screen.getByText("IITB Participation Standard")).toBeDefined();
      expect(screen.getByText("Create Template")).toBeDefined();
    });
  });

  it("6. renders Student My Certificates portfolio", async () => {
    render(<MyCertificatesPage />);
    await waitFor(() => {
      expect(screen.getByText("My Digital Credentials Portfolio")).toBeDefined();
      expect(screen.getByText("Robotics & AI Summit 2026")).toBeDefined();
      expect(screen.getByText(/CERT-ROBO-PART-1234/)).toBeDefined();
      expect(screen.getByText("Grand Champion")).toBeDefined();
    });
  });

  it("7. renders Student Certificate Detail view", async () => {
    render(<CertificateDetailPage />);
    await waitFor(() => {
      expect(screen.getByText("Abhinav Kumar")).toBeDefined();
      expect(screen.getByText("Download PDF")).toBeDefined();
      expect(screen.getByText("CERT-ROBO-PART-1234")).toBeDefined();
    });
  });

  it("8. renders Public Certificate Verification portal with official verified banner", async () => {
    render(<PublicCertificateVerificationPage />);
    await waitFor(() => {
      expect(screen.getByText("Official Credential Verified")).toBeDefined();
      expect(screen.getByText("Abhinav Kumar")).toBeDefined();
      expect(screen.getByText("Indian Institute of Technology Bengaluru")).toBeDefined();
      expect(screen.getByText("MATCH VERIFIED")).toBeDefined();
    });
  });

  it("shows a retry state when the verification service is unavailable", async () => {
    vi.mocked(postEventClient.verifyPublicCertificate).mockRejectedValueOnce(new Error("network unavailable"));
    render(<PublicCertificateVerificationPage />);
    expect(await screen.findByText("Verification unavailable")).toBeTruthy();
    expect(screen.queryByText("Credential Not Found")).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
