/**
 * EventFlow Interactive Component Preview Registry
 * Central registry of all previewable components and simulation scenarios.
 * Add new entries here after each prompt to expose them in the interactive preview slider.
 */

export type SimulationScenario =
  | "files"
  | "composer"
  | "confirmation"
  | "comparison"
  | "budget"
  | "ticket"
  | "approval"
  | "leaderboard"
  | "plan"
  | "trace"
  | "symposium"
  | "venue"
  | "custom";

export interface PreviewScenarioItem {
  id: SimulationScenario;
  promptNumber: string;
  label: string;
  badge: string;
  shortDesc: string;
  defaultPrompt: string;
}

export const PREVIEW_SCENARIOS: PreviewScenarioItem[] = [
  {
    id: "files",
    promptNumber: "P39",
    label: "Secure Files & Grants",
    badge: "Files",
    shortDesc: "Multi-tenant file attachments, validation & signed downloads",
    defaultPrompt: "Review attached venue contract and download approved floor plan.",
  },
  {
    id: "composer",
    promptNumber: "P37",
    label: "Prompt Composer",
    badge: "Input",
    shortDesc: "Multimodal composer with attachments & role starters",
    defaultPrompt: "Attach symposium budget spreadsheet and draft opening announcement.",
  },
  {
    id: "comparison",
    promptNumber: "P35",
    label: "Option Comparison",
    badge: "Card",
    shortDesc: "Side-by-side venue matrix with pricing & capacities",
    defaultPrompt: "Compare Grand Hall B and Student Union Ballroom with pricing, AV tech, and capacity.",
  },
  {
    id: "budget",
    promptNumber: "P35",
    label: "Budget Table",
    badge: "Card",
    shortDesc: "Sanctioned line-item budget table with progress bars",
    defaultPrompt: "Show the budget breakdown and allocated expenses for Spring Tech Symposium.",
  },
  {
    id: "ticket",
    promptNumber: "P35",
    label: "Ticket & QR Pass",
    badge: "Card",
    shortDesc: "Digital attendee access pass with live SVG QR code",
    defaultPrompt: "Generate an admission pass and QR check-in code for Dr. Sophia Vance.",
  },
  {
    id: "approval",
    promptNumber: "P35",
    label: "Approval Decision",
    badge: "Card",
    shortDesc: "Dean/faculty governance review card with status tag",
    defaultPrompt: "Review the catering budget revision request pending Dean's approval.",
  },
  {
    id: "confirmation",
    promptNumber: "P36",
    label: "Confirmation Card",
    badge: "Card",
    shortDesc: "Guarded T2/T3 human confirmation & decision action",
    defaultPrompt: "Prepare authorization confirmation for the Grand Hall B reservation.",
  },
  {
    id: "leaderboard",
    promptNumber: "P35",
    label: "Hackathon Leaderboard",
    badge: "Card",
    shortDesc: "Rankings, scores, tracks, and team member badges",
    defaultPrompt: "Display the final leaderboard rankings for HackUniversity 2025.",
  },
  {
    id: "plan",
    promptNumber: "P34",
    label: "Agent Plan Tracker",
    badge: "Plan",
    shortDesc: "Live 5-step operational progress telemetry",
    defaultPrompt: "Show the live multi-step execution plan for the Tech Symposium.",
  },
  {
    id: "trace",
    promptNumber: "P33",
    label: "Thought Trace",
    badge: "Trace",
    shortDesc: "Gemini-style safe activity summary accordion",
    defaultPrompt: "Inspect the reasoning trace and tool execution times.",
  },
  {
    id: "symposium",
    promptNumber: "P30–35",
    label: "Full Tech Symposium",
    badge: "Flow",
    shortDesc: "End-to-end plan, trace, and budget payload",
    defaultPrompt: "Plan the Spring Tech Symposium logistics and venue reservation next month.",
  },
  {
    id: "venue",
    promptNumber: "P30–35",
    label: "Grand Hall Check",
    badge: "Flow",
    shortDesc: "Venue reservation availability & comparison matrix",
    defaultPrompt: "Check capacity and availability for Grand Hall B on October 24th.",
  },
];

