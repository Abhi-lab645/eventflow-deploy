/**
 * EventFlow Interactive Agent Simulation Helper
 * Provides realistic demo simulations of all implemented components:
 * - Generative UI Cards (OptionComparison, BudgetTable, TicketQr, ApprovalDecision, ConfirmationCard, Leaderboard)
 * - AgentPlanTracker (5-step progress telemetry)
 * - ThoughtTraceAccordion (safe activity summary)
 * For developer testing, visual inspection, and interactive product review.
 */

import { type MessageItem } from "../messages/client";
import { type PublicAgentPlan } from "./types";
import { type SimulationScenario } from "../interactive-preview";

export function createSimulatedTurn(scenario: SimulationScenario, customPrompt?: string): {
  userMessage: MessageItem;
  agentMessage: MessageItem;
  plan?: PublicAgentPlan | null;
} {
  const convId = "conv-simulation";
  const now = new Date().toISOString();

  // 0. SECURE FILES & DOWNLOADS SCENARIO (Prompt 39)
  if (scenario === "files") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Uploaded the signed venue agreement. Can you provide the authorized layout schematic?",
      createdAt: now,
      attachments: [
        {
          id: "att-contract-01",
          fileId: "file-venue-contract",
          caption: "signed_grand_hall_agreement.pdf",
          file: {
            id: "file-venue-contract",
            fileName: "signed_grand_hall_agreement.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 524288, // 512 KB
            isPublic: false,
          },
        },
      ],
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `The contract **signed_grand_hall_agreement.pdf** has been cryptographically validated and archived in your university tenant's secure storage.\n\nI have generated and attached the authorized **approved_venue_floorplan.pdf** below. You can securely download it using your current active session grant.`,
      createdAt: new Date(Date.now() + 750).toISOString(),
      attachments: [
        {
          id: "att-schematic-01",
          fileId: "file-floorplan-001",
          caption: "Official Estate Office Schematic (Grant Verified)",
          file: {
            id: "file-floorplan-001",
            fileName: "approved_venue_floorplan.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 1048576, // 1.0 MB
            isPublic: false,
          },
        },
      ],
      messageMetadata: {
        thoughtTrace: {
          title: "Validated magic bytes (%PDF-), confirmed tenant isolation & created signed download token",
          durationMs: 480,
          status: "completed",
          steps: [
            { toolName: "validate_file_signature", status: "completed", durationMs: 120 },
            { toolName: "verify_tenant_boundary", status: "completed", durationMs: 160 },
            { toolName: "issue_signed_download_capability", status: "completed", durationMs: 200 },
          ],
        },
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg };
  }

  // 0b. PROMPT COMPOSER SCENARIO (Prompt 37)
  if (scenario === "composer") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Attached the symposium logistics checklist and preliminary budget ledger. Please review constraints.",
      createdAt: now,
      attachments: [
        {
          id: "att-checklist-1",
          fileId: "file-chk-001",
          caption: "symposium_logistics_checklist.pdf",
          file: {
            id: "file-chk-001",
            fileName: "symposium_logistics_checklist.pdf",
            mimeType: "application/pdf",
            fileSizeBytes: 245760, // 240 KB
            isPublic: false,
          },
        },
      ],
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `I have parsed your attached document **symposium_logistics_checklist.pdf** (240 KB).\n\n### Document Summary\n- **Venue Selection:** Grand Hall B is confirmed as the primary auditorium.\n- **Fire Marshal Code:** Verified for 450 max seating.\n- **Budget Cap:** Itemized expenses total ₹3,50,000.\n\nAll attachments have been staged and verified against university compliance requirements.`,
      createdAt: new Date(Date.now() + 850).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Parsed 1 attached document and verified logistics checklist",
          durationMs: 720,
          status: "completed",
          steps: [
            { toolName: "parse_document_metadata", status: "completed", durationMs: 220 },
            { toolName: "check_policy_compliance", status: "completed", durationMs: 180 },
            { toolName: "reconcile_venue_schedule", status: "completed", durationMs: 160 },
          ],
        },
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 1. OPTION COMPARISON CARD
  if (scenario === "comparison") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Compare Grand Hall B and Student Union Ballroom with pricing, AV tech, and capacity.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `I have prepared a **side-by-side venue comparison matrix** evaluating capacity, pricing, and technical infrastructure for Grand Hall B and the Student Union Ballroom.\n\nGrand Hall B satisfies your 400+ attendee requirement and includes built-in 4K dual projection.`,
      createdAt: new Date(Date.now() + 850).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Compared 2 campus venues against event requirements",
          durationMs: 780,
          status: "completed",
          steps: [
            { toolName: "query_venue_registry", status: "completed", durationMs: 240 },
            { toolName: "evaluate_av_capabilities", status: "completed", durationMs: 180 },
            { toolName: "calculate_rental_tier", status: "completed", durationMs: 110 },
          ],
        },
      },
      uiPayload: {
        cardType: "OPTION_COMPARISON_CARD",
        title: "Venue Comparison: Grand Hall B vs. Student Union Ballroom",
        description: "Evaluated for 400+ attendees, live recording capability, and university tier thresholds.",
        selectedOptionId: "opt-1",
        options: [
          {
            id: "opt-1",
            name: "Grand Hall B",
            description: "Premier auditorium equipped with dual 4K laser projectors, 32-channel audio mixer, and theatrical stage.",
            capacity: 450,
            costPaise: "12500000",
            location: "North Campus Center, 2nd Floor",
            isRecommended: true,
            highlights: ["Dual 4K Projectors", "Live Streaming Rack", "Tier 2 Compliant", "Wheelchair Accessible"],
          },
          {
            id: "opt-2",
            name: "Student Union Ballroom",
            description: "Versatile modular hall with acoustic partitions, banquet setup support, and direct loading dock.",
            capacity: 350,
            costPaise: "8000000",
            location: "Student Activity Hub, Main Level",
            highlights: ["Modular Partitions", "Direct Catering Access", "Banquet Lighting"],
          },
        ],
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 2. BUDGET TABLE CARD
  if (scenario === "budget") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Show the budget breakdown and allocated expenses for Spring Tech Symposium.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `Here is the **sanctioned budget allocation breakdown** for the Spring Tech Symposium 2025.\n\nTotal sanctioned allocation is **₹3,50,000**, with **₹1,40,000** committed and **₹2,10,000** remaining across 4 itemized categories.`,
      createdAt: new Date(Date.now() + 920).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Fetched fiscal ledger and reconciled categorized expenditures",
          durationMs: 910,
          status: "completed",
          steps: [
            { toolName: "get_event_budget", status: "completed", durationMs: 310 },
            { toolName: "reconcile_receipts", status: "completed", durationMs: 220 },
            { toolName: "validate_tier_limits", status: "completed", durationMs: 140 },
          ],
        },
      },
      uiPayload: {
        cardType: "BUDGET_TABLE_CARD",
        budgetId: "bgt-symposium-2025",
        eventTitle: "Spring Tech Symposium 2025",
        currency: "INR",
        allocatedPaise: "35000000",
        spentPaise: "14000000",
        remainingPaise: "21000000",
        status: "APPROVED",
        categories: [
          { name: "Venue & Equipment Rental", allocatedPaise: "15000000", spentPaise: "12500000", remainingPaise: "2500000" },
          { name: "Keynote Speaker Honorarium", allocatedPaise: "10000000", spentPaise: "0", remainingPaise: "10000000" },
          { name: "Catering & Coffee Service", allocatedPaise: "6000000", spentPaise: "1500000", remainingPaise: "4500000" },
          { name: "Marketing, Badges & Signage", allocatedPaise: "4000000", spentPaise: "0", remainingPaise: "4000000" },
        ],
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 3. TICKET QR PASS CARD
  if (scenario === "ticket") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Generate an admission pass and QR check-in code for Dr. Sophia Vance.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `The **VIP Admission Pass & Secure Verification QR** has been generated for **Dr. Sophia Vance**.\n\nThe cryptographic ticket token is active and ready for fast-track check-in at North Hall Gate 1.`,
      createdAt: new Date(Date.now() + 650).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Verified registration and signed cryptographic ticket token",
          durationMs: 540,
          status: "completed",
          steps: [
            { toolName: "verify_attendee_registration", status: "completed", durationMs: 190 },
            { toolName: "generate_qr_signature", status: "completed", durationMs: 220 },
          ],
        },
      },
      uiPayload: {
        cardType: "TICKET_QR_CARD",
        ticketId: "tkt-vip-9921",
        ticketCode: "VIP-PASS-7842",
        eventTitle: "Spring Tech Symposium 2025",
        attendeeName: "Dr. Sophia Vance",
        eventDate: "March 15, 2025 • 09:30 AM IST",
        venue: "Grand Hall B, North Campus Center",
        status: "ACTIVE",
        qrData: "EVENTFLOW:TKT:VIP-PASS-7842:SIG-E9A82D1:DR_SOPHIA_VANCE",
        checkInInstructions: "Present this digital pass at the VIP Fast-Track Entrance. Photo ID required upon entry.",
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 4. APPROVAL DECISION CARD
  if (scenario === "approval") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Review the catering budget revision request pending Dean's approval.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `A **governance approval request (Tier 3)** is currently under review by **Dr. Harrison Vance (Dean of Student Affairs)** for catering allocation adjustment.\n\nAll policy preconditions have been verified.`,
      createdAt: new Date(Date.now() + 750).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Verified policy compliance and routed to designated governance approver",
          durationMs: 820,
          status: "completed",
          steps: [
            { toolName: "check_governance_policy", status: "completed", durationMs: 280 },
            { toolName: "route_to_designated_approver", status: "completed", durationMs: 210 },
          ],
        },
      },
      uiPayload: {
        cardType: "APPROVAL_DECISION_CARD",
        requestId: "req-appr-8841",
        requestTitle: "Catering Budget Adjustment: Additional Dietary Stations",
        requestingMembership: "Sarah Chen (ACM Student Chapter Lead)",
        eventTitle: "Spring Tech Symposium 2025",
        amountPaise: "2500000",
        requestedResource: "Student Union Dining Services Account",
        assignedApprover: "Dr. Harrison Vance (Dean of Student Affairs)",
        status: "PENDING",
        policyStep: "Tier 3 Budget Escalation Policy §4.2",
        submittedAt: "2025-03-01T14:30:00Z",
        remarks: "Expanded vegan and gluten-free dietary stations for 120 registered international delegates.",
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 5. CONFIRMATION CARD (Prompt 36 Production Component)
  if (scenario === "confirmation") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Prepare authorization confirmation for the Grand Hall B reservation.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `This action requires **explicit human verification (Tier 2 Commitment Gate)** before reserving physical campus infrastructure and committing financial liabilities.\n\nPlease inspect the authoritative parameters below and choose whether to confirm or decline.`,
      createdAt: new Date(Date.now() + 700).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Prepared cryptographic commitment confirmation gate",
          durationMs: 610,
          status: "completed",
          steps: [
            { toolName: "check_user_tier_authority", status: "completed", durationMs: 160 },
            { toolName: "generate_confirmation_token", status: "completed", durationMs: 250 },
          ],
        },
      },
      uiPayload: {
        cardType: "CONFIRMATION_CARD",
        confirmationToken: "conf_tok_ghb_2025_88471b",
        riskTier: "T2",
        actionName: "Confirm Physical Venue Commitment",
        targetEntity: "Grand Hall B (North Campus Center)",
        status: "PENDING",
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        summary: {
          "Venue Target": "Grand Hall B",
          "Event Date": "March 15, 2025",
          "Time Window": "08:00 AM – 06:00 PM",
          "Total Liability": "₹1,25,000",
          "Cancellation Window": "Full refund if cancelled > 72h prior",
        },
        consequences: [
          "Submits an authoritative booking reservation to the university facilities registrar.",
          "Deducts ₹1,25,000 from the sanctioned departmental event budget.",
          "Generates an immutable audit log entry in the university compliance ledger.",
        ],
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 6. LEADERBOARD CARD
  if (scenario === "leaderboard") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Display the final leaderboard rankings for HackUniversity 2025.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `Here are the **official final standings** for HackUniversity 2025, certified by the judging panel and dean of computing.\n\nCongratulations to **NeuralFlow AI** for securing 1st place!`,
      createdAt: new Date(Date.now() + 900).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Aggregated rubric scores from 6 faculty judges",
          durationMs: 1100,
          status: "completed",
          steps: [
            { toolName: "fetch_judge_evaluations", status: "completed", durationMs: 420 },
            { toolName: "normalize_scoring_rubric", status: "completed", durationMs: 380 },
            { toolName: "publish_leaderboard", status: "completed", durationMs: 180 },
          ],
        },
      },
      uiPayload: {
        cardType: "LEADERBOARD_CARD",
        eventTitle: "HackUniversity 2025 — Grand Finale",
        roundName: "Final Evaluation Round",
        isPublished: true,
        entries: [
          { rank: 1, teamName: "NeuralFlow AI", score: 98.4, track: "AI & Agents", members: ["Maya Lin", "Alex Rivera", "Dev Patel"] },
          { rank: 2, teamName: "QuantumSync", score: 95.8, track: "Distributed Systems", members: ["Elena Rostova", "Liam Scott"] },
          { rank: 3, teamName: "EcoGrid IoT", score: 92.1, track: "CleanTech & Hardware", members: ["Aiden Zhao", "Samira Khan"] },
          { rank: 4, teamName: "BioSynth Lab", score: 89.6, track: "HealthTech", members: ["Chloe Bennett", "Marcus Aurel"] },
          { rank: 5, teamName: "CampusPulse", score: 86.2, track: "Student Experience", members: ["Priya Sharma", "David Kim"] },
        ],
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 7. AGENT PLAN TRACKER
  if (scenario === "plan") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Show the live multi-step execution plan for the Tech Symposium.",
      createdAt: now,
    };

    const plan: PublicAgentPlan = {
      id: `plan-demo-${Date.now()}`,
      goal: "Organize Spring Tech Symposium Logistics",
      status: "IN_PROGRESS",
      revision: 1,
      steps: [
        {
          id: "step-1",
          stepNumber: 1,
          description: "Check venue availability & capacity",
          status: "COMPLETED",
          publicMessage: "Found 2 available halls in Student Center",
          durationMs: 120,
        },
        {
          id: "step-2",
          stepNumber: 2,
          description: "Verify academic calendar & quiet hours",
          status: "COMPLETED",
          publicMessage: "No exam schedule conflicts detected",
          durationMs: 95,
        },
        {
          id: "step-3",
          stepNumber: 3,
          description: "Calculate initial budget estimate",
          status: "COMPLETED",
          publicMessage: "Estimated ₹3,50,000 total under Tier 2 authorization",
          durationMs: 45,
        },
        {
          id: "step-4",
          stepNumber: 4,
          description: "Reserve Grand Hall B",
          status: "RUNNING",
          publicMessage: "Drafting reservation request with facilities desk",
        },
        {
          id: "step-5",
          stepNumber: 5,
          description: "Submit booking for Dean's human approval",
          status: "AWAITING_CONFIRMATION",
          publicMessage: "Requires human organizer signature",
        },
      ],
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `I have orchestrated a **5-step execution plan** for the symposium. 3 steps have completed successfully, step 4 is currently running, and step 5 is awaiting your confirmation.`,
      createdAt: new Date(Date.now() + 1100).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Evaluated 5 constraint checkpoints and execution graph",
          durationMs: 1450,
          status: "completed",
          steps: [
            { toolName: "query_calendar_service", status: "completed", durationMs: 210 },
            { toolName: "verify_fire_marshal_code", status: "completed", durationMs: 180 },
            { toolName: "calculate_av_quotation", status: "completed", durationMs: 320 },
          ],
        },
        plan,
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan };
  }

  // 8. THOUGHT TRACE ACCORDION
  if (scenario === "trace") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Inspect the reasoning trace and tool execution times.",
      createdAt: now,
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `The **ThoughtTraceAccordion** above displays the safe operational activity summary. Notice that no private model chain-of-thought, secret system prompts, or raw parameters are exposed, strictly honoring Rule 14.`,
      createdAt: new Date(Date.now() + 800).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Executed 4 verification steps across university services",
          durationMs: 2340,
          status: "completed",
          steps: [
            { toolName: "fetch_academic_blackouts", status: "completed", durationMs: 410 },
            { toolName: "query_facility_sound_permits", status: "completed", durationMs: 620 },
            { toolName: "verify_security_staffing_ratios", status: "completed", durationMs: 380 },
            { toolName: "synthesize_safety_brief", status: "completed", durationMs: 510 },
          ],
        },
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan: null };
  }

  // 9. VENUE SCENARIO
  if (scenario === "venue") {
    const userMsg: MessageItem = {
      id: `sim-user-${Date.now()}`,
      conversationId: convId,
      senderType: "USER",
      content: customPrompt || "Check capacity and availability for Grand Hall B on October 24th.",
      createdAt: now,
    };

    const plan: PublicAgentPlan = {
      id: `plan-venue-${Date.now()}`,
      goal: "Verify Grand Hall B Booking Constraints",
      status: "COMPLETED",
      revision: 1,
      steps: [
        {
          id: "step-1",
          stepNumber: 1,
          description: "Query room reservation registry",
          status: "COMPLETED",
          publicMessage: "Room is unreserved between 9:00 AM and 6:00 PM",
          durationMs: 140,
        },
        {
          id: "step-2",
          stepNumber: 2,
          description: "Inspect fire safety seat limits",
          status: "COMPLETED",
          publicMessage: "Maximum seating capacity verified at 450 persons",
          durationMs: 80,
        },
      ],
    };

    const agentMsg: MessageItem = {
      id: `sim-agent-${Date.now() + 1}`,
      conversationId: convId,
      senderType: "AGENT",
      content: `**Grand Hall B** is available on **October 24th** with full AV support and a maximum authorized capacity of 450 attendees.\n\nI have prepared a side-by-side comparison with the Student Union Ballroom below.`,
      createdAt: new Date(Date.now() + 1500).toISOString(),
      messageMetadata: {
        thoughtTrace: {
          title: "Checked campus venue availability",
          durationMs: 620,
          status: "completed",
          steps: [
            { toolName: "check_availability", status: "completed", durationMs: 180 },
            { toolName: "get_venue_capacity", status: "completed", durationMs: 70 },
          ],
        },
        plan,
      },
      uiPayload: {
        cardType: "OPTION_COMPARISON_CARD",
        title: "Venue Comparison: Grand Hall B vs. Student Union",
        description: "Review capacity, cost, and availability constraints",
        options: [
          {
            id: "opt-1",
            name: "Grand Hall B",
            description: "Equipped with stage lighting, dual projection, and surround audio",
            capacity: 450,
            costPaise: "12500000",
            location: "North Campus Center",
            isRecommended: true,
            highlights: ["Dual 4K Projectors", "Live Streaming Hookup", "Tier 2 Compliant"],
          },
          {
            id: "opt-2",
            name: "Student Union Ballroom",
            description: "Spacious open floor with flexible seating and break-out rooms",
            capacity: 350,
            costPaise: "8000000",
            location: "Student Activity Center",
            highlights: ["Flexible Seating", "Direct Catering Access"],
          },
        ],
      },
    };

    return { userMessage: userMsg, agentMessage: agentMsg, plan };
  }

  // 10. DEFAULT / SYMPOSIUM / CUSTOM SCENARIO
  const userMsg: MessageItem = {
    id: `sim-user-${Date.now()}`,
    conversationId: convId,
    senderType: "USER",
    content: customPrompt || "Plan the Spring Tech Symposium logistics and venue reservation next month.",
    createdAt: now,
  };

  const plan: PublicAgentPlan = {
    id: `plan-symposium-${Date.now()}`,
    goal: customPrompt ? `Organize: ${customPrompt}` : "Organize Spring Tech Symposium Logistics",
    status: "IN_PROGRESS",
    revision: 1,
    steps: [
      {
        id: "step-1",
        stepNumber: 1,
        description: "Check venue availability & capacity",
        status: "COMPLETED",
        publicMessage: "Found 2 available halls in Student Center",
        durationMs: 120,
      },
      {
        id: "step-2",
        stepNumber: 2,
        description: "Verify academic calendar & quiet hours",
        status: "COMPLETED",
        publicMessage: "No exam schedule conflicts detected",
        durationMs: 95,
      },
      {
        id: "step-3",
        stepNumber: 3,
        description: "Calculate initial budget estimate",
        status: "COMPLETED",
        publicMessage: "Estimated ₹3,50,000 total under Tier 2 authorization",
        durationMs: 45,
      },
      {
        id: "step-4",
        stepNumber: 4,
        description: "Reserve Grand Hall B",
        status: "RUNNING",
        publicMessage: "Drafting reservation request with facilities desk",
      },
      {
        id: "step-5",
        stepNumber: 5,
        description: "Submit booking for Dean's human approval",
        status: "AWAITING_CONFIRMATION",
        publicMessage: "Requires human organizer signature",
      },
    ],
  };

  const agentMsg: MessageItem = {
    id: `sim-agent-${Date.now() + 1}`,
    conversationId: convId,
    senderType: "AGENT",
    content: `I have formulated a 5-step operational plan to organize the event logistics.\n\n### Progress Telemetry\n- **Venue:** Verified Grand Hall B (capacity 450) and Student Center Hall A.\n- **Academic Schedule:** No exam blackout dates or quiet-hour conflicts found.\n- **Budget:** Initial estimate of ₹3,50,000 is within your Tier 2 authorization threshold.\n\nStep 4 is currently in progress, and Step 5 is **awaiting human organizer confirmation** before committing the reservation.`,
    createdAt: new Date(Date.now() + 1840).toISOString(),
    messageMetadata: {
      thoughtTrace: {
        title: "Checked 3 planning constraints",
        durationMs: 1840,
        status: "completed",
        steps: [
          { toolName: "check_availability", status: "completed", durationMs: 120 },
          { toolName: "academic_calendar", status: "completed", durationMs: 95 },
          { toolName: "get_venue_capacity", status: "completed", durationMs: 45 },
        ],
      },
      plan,
    },
    uiPayload: {
      cardType: "BUDGET_TABLE_CARD",
      budgetId: "bgt-symposium-2025",
      eventTitle: "Spring Tech Symposium 2025",
      currency: "INR",
      allocatedPaise: "35000000",
      spentPaise: "14000000",
      remainingPaise: "21000000",
      status: "APPROVED",
      categories: [
        { name: "Venue & Equipment Rental", allocatedPaise: "15000000", spentPaise: "12500000", remainingPaise: "2500000" },
        { name: "Guest Speaker Honorarium", allocatedPaise: "10000000", spentPaise: "0", remainingPaise: "10000000" },
        { name: "Event Catering & Refreshments", allocatedPaise: "6000000", spentPaise: "1500000", remainingPaise: "4500000" },
        { name: "Marketing & Badging", allocatedPaise: "4000000", spentPaise: "0", remainingPaise: "4000000" },
      ],
    },
  };

  return { userMessage: userMsg, agentMessage: agentMsg, plan };
}
