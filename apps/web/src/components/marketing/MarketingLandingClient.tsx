"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { MarketingHeader } from "./MarketingHeader";
import { MarketingFooter } from "./MarketingFooter";
import { isWebAiEnabled } from "../../lib/ai-feature-flag";

const SHOWCASE_FEATURES = [
  {
    id: "event-management",
    label: "Event Management",
    heading: "Plan every schedule, venue, and session in one place.",
    description:
      "Organizers configure timelines, tracks, sessions, resource bookings, and readiness checklists inside a private institutional workspace scoped cleanly to their university.",
    bullets: [
      "Detailed event agendas, tracks, and venue assignments",
      "Real-time operational readiness scorecards and checklists",
      "Role-scoped permissions for organizers, clubs, and department heads",
    ],
    screenshot: "/landing/management-overview.png",
    screenshotAlt: "EventFlow Event Management workspace overview showing schedule, capacity, and workflow controls",
    actionLabel: "Set up an institutional workspace",
    actionHref: "/management?intent=join&role=admin",
  },
  {
    id: "proposals-approvals",
    label: "Proposals & Approvals",
    heading: "Structured faculty, HOD, and dean governance before launch.",
    description:
      "Every event proposal passes through multi-step institutional policies with formal audit trails, review notes, revision loops, and delegation rules.",
    bullets: [
      "Department-scoped HOD inbox and multi-tier policy routing",
      "Revision requests, rejection rationales, and delegation support",
      "Server-enforced transitions between draft, review, and approved states",
    ],
    screenshot: "/landing/management-approvals.png",
    screenshotAlt: "EventFlow Institutional Approvals inbox displaying queued proposal reviews and policy metadata",
    actionLabel: "Explore workspace sign in",
    actionHref: "/management?intent=signin",
  },
  {
    id: "registrations",
    label: "Registrations",
    heading: "Manage student sign-ups, waitlists, and capacity limits reliably.",
    description:
      "Collect structured registrations, automate waitlist queues when seats fill, and keep participant rosters synchronized across event organizers.",
    bullets: [
      "Configurable capacity caps and automatic waitlist promotion",
      "Scannable QR ticket passes issued directly to attendees",
      "Clear separation between external public participants and staff roles",
    ],
    screenshot: "/landing/management-registrations.png",
    screenshotAlt: "EventFlow Registrations management table with attendee statuses and capacity counts",
    actionLabel: "Browse public events",
    actionHref: "/discover",
  },
  {
    id: "attendance",
    label: "Attendance",
    heading: "Fast campus check-in powered by scannable ticket passes.",
    description:
      "Coordinators and assigned volunteers verify attendee passes at entrances, log session participation, and record manual corrections with full attribution.",
    bullets: [
      "Instant QR check-in desk for high-volume auditoriums and labs",
      "Track live check-in rates against confirmed registrations",
      "Role-restricted access limited to authorized event staff and volunteers",
    ],
    screenshot: "/landing/management-attendance.png",
    screenshotAlt: "EventFlow Attendance check-in console showing live check-in counts and scan input",
    actionLabel: "See organizer access",
    actionHref: "/management?intent=join&role=organizer",
  },
  {
    id: "certificates",
    label: "Certificates",
    heading: "Issue verifiable digital credentials backed by participation records.",
    description:
      "Generate participation and merit certificates directly from confirmed attendance records, paired with an open verification URL for employers and registrars.",
    bullets: [
      "Template-driven credential issuance tied to actual event records",
      "Public verification URL checking recorded credential identifiers",
      "Unified student credential portfolio across campus events",
    ],
    screenshot: "/landing/management-certificates.png",
    screenshotAlt: "EventFlow Certificates workspace showing issued credentials and recipient controls",
    actionLabel: "Get your institution started",
    actionHref: "/management?intent=join",
  },
  {
    id: "analytics",
    label: "Institutional Analytics",
    heading: "Clear post-event metrics, feedback, and settlement closure.",
    description:
      "Close every campus event cleanly with attendance conversion metrics, participant survey responses, expense reconciliation, and institutional closure records.",
    bullets: [
      "Registration-to-attendance conversion and feedback aggregation",
      "Role-authorized expense review and settlement draft workflows",
      "Scoped post-event executive reports archived per university tenant",
    ],
    screenshot: "/landing/management-analytics.png",
    screenshotAlt: "EventFlow Institutional Analytics dashboard presenting post-event turnout and metrics",
    actionLabel: "Learn about institutional setup",
    actionHref: "/for-institutions",
  },
];

const LIFECYCLE_STAGES = [
  {
    step: "01",
    title: "Create event proposal",
    state: "DRAFT -> PROPOSED",
    summary:
      "Club leads or organizers outline scope, target capacity, venue preferences, sessions, and estimated budget inside a private workspace draft.",
    image: "/landing/management-overview.png",
  },
  {
    step: "02",
    title: "Review and approve",
    state: "UNDER_REVIEW -> APPROVED",
    summary:
      "Proposals route automatically to department heads, faculty advisors, or deans according to university policy thresholds before any resource commits.",
    image: "/landing/management-approvals.png",
  },
  {
    step: "03",
    title: "Configure event",
    state: "APPROVED",
    summary:
      "Finalize campus room bookings, equipment reservations, speaker schedules, organizer team assignments, and competition rubrics.",
    image: "/landing/management-overview.png",
  },
  {
    step: "04",
    title: "Publish eligible event",
    state: "PUBLISHED -> REGISTRATION_OPEN",
    summary:
      "Authorized organizers publish public events to EventFlow Discover while keeping internal, unapproved, or draft campus programs strictly private.",
    image: "/landing/discover-catalog.png",
  },
  {
    step: "05",
    title: "Manage registrations",
    state: "REGISTRATION_OPEN",
    summary:
      "Students discover open listings, sign in with one account, claim confirmed tickets or waitlist positions, and access passes in their dashboard.",
    image: "/landing/management-registrations.png",
  },
  {
    step: "06",
    title: "Record attendance",
    state: "ONGOING",
    summary:
      "Assigned volunteers and organizers scan student QR passes on campus to capture verified session check-in records in real time.",
    image: "/landing/management-attendance.png",
  },
  {
    step: "07",
    title: "Complete event",
    state: "COMPLETED",
    summary:
      "Organizers close operational readiness, review feedback submissions, and reconcile authorized event budgets and vendor expenses with finance officers.",
    image: "/landing/management-analytics.png",
  },
  {
    step: "08",
    title: "Issue certificates",
    state: "CREDENTIALS ISSUED",
    summary:
      "Participants receive digital participation or award certificates linked to their account and verifiable through public credential lookup.",
    image: "/landing/management-certificates.png",
  },
];

const TEAM_ROLES = [
  {
    role: "University Administrators",
    scope: "Campus Governance",
    description:
      "Oversee tenant configuration, establish campuses and departments, invite members, assign institutional roles, and monitor campus-wide policies and analytics.",
    href: "/management?intent=join&role=admin",
    cta: "Set up institution",
  },
  {
    role: "Faculty Coordinators",
    scope: "Reviews & Oversight",
    description:
      "Review submitted proposals for their department, evaluate venue and budget requests, request revisions with feedback notes, and sign formal approvals.",
    href: "/management?intent=signin&role=faculty",
    cta: "Faculty access",
  },
  {
    role: "Departments & Clubs",
    scope: "Event Planning",
    description:
      "Draft event calendars, submit proposals through institutional approval pipelines, coordinate club members, and track operational readiness checkpoints.",
    href: "/management/join",
    cta: "Join institution",
  },
  {
    role: "Event Organizers",
    scope: "Execution & Check-In",
    description:
      "Run registrations and waitlists, coordinate volunteers on event day, check attendees in at doors, collect feedback, and issue digital certificates.",
    href: "/management?intent=signin&role=organizer",
    cta: "Organizer sign in",
  },
  {
    role: "Students",
    scope: "Discovery & Participation",
    description:
      "Browse approved public events on EventFlow Discover across participating universities, register with one account, carry QR passes, and download earned credentials.",
    href: "/discover",
    cta: "Discover Events",
  },
];

const ONBOARDING_STEPS = [
  {
    step: "01",
    title: "Register your institution",
    body: "Create your representative account, verify email ownership, search existing campuses, and submit official university details and domain verification for platform review.",
  },
  {
    step: "02",
    title: "Configure your workspace",
    body: "Once platform reviewers verify institutional authority, provision your isolated workspace and add optional campuses, departments, clubs, and event categories.",
  },
  {
    step: "03",
    title: "Invite your team",
    body: "Send role-scoped single-use invitations to administrators, faculty approvers, organizers, finance officers, and coordinators within your university.",
  },
  {
    step: "04",
    title: "Start managing events",
    body: "Open private event drafts, route proposals for approval, publish eligible events to EventFlow Discover, check attendees in, and close with analytics.",
  },
];

const FAQ_ITEMS = [
  {
    question: "What is EventFlow?",
    answer:
      "EventFlow is a multi-tenant institutional event management SaaS platform built for colleges and universities. It combines private institutional workspaces (for event planning, approvals, venues, attendance, teams, finances, and certificates) with a centralized public discovery site called EventFlow Discover.",
  },
  {
    question: "Who can use EventFlow?",
    answer:
      "Universities, autonomous colleges, engineering institutes, campus departments, student clubs, faculty coordinators, event organizers, volunteers, competition judges, finance officers, and students attending campus events.",
  },
  {
    question: "How can a college register?",
    answer:
      "Select Get Started and choose Set up a new institution. You sign in or create a representative account, verify personal email ownership, search to ensure your institution is not already listed, submit your college details and authority claim, and wait for platform review before provisioning your workspace.",
  },
  {
    question: "Can multiple colleges use EventFlow independently?",
    answer:
      "Yes. Each approved college operates inside an isolated institutional tenant enforced at the database layer via PostgreSQL Row-Level Security (RLS) and server-side session checks. One university's proposals, budgets, members, and private events are never visible to another.",
  },
  {
    question: "Can our departments and clubs manage events?",
    answer:
      "Yes. Institution administrators can configure campuses, academic departments, and student clubs or societies, and assign organizers and faculty heads to scoped departmental permissions.",
  },
  {
    question: "How do event approvals work?",
    answer:
      "Organizers submit drafts as proposals, which transition through guarded state machines to Department Head (HOD), faculty, or institutional approvers. Every approval, revision request, or rejection requires an authorized human decision and stores an immutable audit log.",
  },
  {
    question: "Can we manage internal events privately?",
    answer:
      "Yes. Draft, proposed, under-review, and private institutional events remain strictly inside your authorized college workspace and are inaccessible from EventFlow Discover or public endpoints.",
  },
  {
    question: "How do our events appear on the public website?",
    answer:
      "Only events that satisfy your institutional approval workflow and are explicitly published with public visibility by an authorized organizer appear on EventFlow Discover (/discover).",
  },
  {
    question: "How do students register?",
    answer:
      "Students browse EventFlow Discover freely, open an eligible event's details, authenticate with an EventFlow account (without needing university staff approval), and submit registration inside EventFlow to receive a confirmation or waitlist pass and QR ticket.",
  },
  {
    question: "Can faculty and organizers have different permissions?",
    answer:
      "Yes. EventFlow enforces distinct role-based permissions for University Administrators, HOD Approvers, Event Organizers, Finance Officers, Volunteers, Judges, and Students—governing navigation, workflow actions, and REST API endpoints independently.",
  },
  {
    question: "How do attendance and certificates work?",
    answer:
      "Confirmed student registrations generate scannable QR tickets. On event day, authorized organizers or volunteers check attendees in on campus. After completion, organizers can issue verifiable digital certificates linked to event records and publicly checkable by credential ID.",
  },
];

export function MarketingLandingClient() {
  const [activeFeatureId, setActiveFeatureId] = useState<string>("event-management");
  const [activeLifecycleIndex, setActiveLifecycleIndex] = useState(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const activeFeature =
    SHOWCASE_FEATURES.find((f) => f.id === activeFeatureId) ?? SHOWCASE_FEATURES[0];
  const activeStage = LIFECYCLE_STAGES[activeLifecycleIndex] ?? LIFECYCLE_STAGES[0];
  if (!activeFeature || !activeStage) return null;

  return (
    <div className="ef-marketing min-h-screen bg-white text-[#181818]">
      {/* SECTION 01: Navigation Header */}
      <MarketingHeader />

      <main>
        {/* SECTION 02: Cinematic Hero */}
        <section className="relative bg-black text-white overflow-hidden pt-[72px]">
          <div className="relative min-h-[760px] lg:min-h-[860px] flex flex-col justify-between">
            {/* Editorial Campus Photography Background */}
            <div className="absolute inset-0">
              <img
                src="/landing/hero-campus.jpg"
                alt="University auditorium keynote gathering in warm architectural lighting"
                className="h-full w-full object-cover object-center opacity-60"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/45 to-black"
              />
            </div>

            {/* Centered Hero Headline & CTAs */}
            <div className="relative z-10 mx-auto max-w-[1160px] w-full px-6 pt-20 sm:pt-28 lg:pt-32 pb-12 text-center">
              <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.18em] text-[#D8D8D8]">
                BUILT FOR COLLEGES AND UNIVERSITIES
              </p>

              <h1 className="ef-marketing-display mt-6 text-[clamp(2.65rem,5.4vw,4.75rem)] text-white mx-auto max-w-4xl">
                Every event.
                <br />
                One connected platform.
              </h1>

              <p className="mt-6 mx-auto max-w-xl text-base sm:text-lg font-normal leading-relaxed text-[#E5E5E5]">
                Plan, organize and manage your institution&apos;s entire event ecosystem with one
                powerful platform.
              </p>

              <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
                <Link href="/management?intent=join" className="ef-marketing-btn-light min-w-[190px]">
                  JOIN EVENTFLOW
                </Link>
                <a
                  href="#product"
                  className="ef-marketing-btn-outline-light min-w-[210px]"
                >
                  EXPLORE THE PRODUCT
                </a>
              </div>
            </div>

            {/* Real Software Window Preview Grounding Hero Fold */}
            <div className="relative z-10 mx-auto max-w-5xl w-full px-6 pt-6 pb-0">
              <div className="rounded-t-[6px] border border-b-0 border-white/20 bg-[#121212] p-2 sm:p-3 shadow-2xl">
                <div className="overflow-hidden rounded-t-[4px] border border-white/10">
                  <img
                    src="/landing/management-overview.png"
                    alt="EventFlow institutional event management workspace showing real schedules and readiness controls"
                    className="w-full h-auto block"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 03: Product Introduction */}
        <section id="product" className="bg-white text-[#181818] py-24 lg:py-32 border-b border-[#E5E5E5]">
          <span id="introduction" className="sr-only" />
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-6 space-y-8">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                Institutional Workspace
              </p>
              <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-black">
                Bring your entire campus together.
              </h2>
              <p className="text-base sm:text-lg leading-relaxed text-[#555555]">
                From the first event proposal to the final certificate, EventFlow replaces disconnected
                spreadsheets and fragmented campus threads with one structured institutional system.
              </p>

              <div className="border-t border-[#E5E5E5] pt-6 grid grid-cols-2 sm:grid-cols-3 gap-y-3 gap-x-6 text-sm text-[#181818]">
                {[
                  "Disconnected event planning",
                  "Manual approval processes",
                  "Scattered registrations",
                  "Manual attendance",
                  "Difficult certificate management",
                  "Limited institutional oversight",
                ].map((problem) => (
                  <div key={problem} className="py-1 border-b border-[#E5E5E5]/70">
                    {problem}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-[4px] border border-[#E5E5E5]">
                <img
                  src="/landing/editorial-quad.jpg"
                  alt="University students walking across a contemporary sunlit campus courtyard"
                  className="w-full aspect-[4/3] object-cover block"
                />
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04: Interactive Software Showcase */}
        <section id="software-showcase" className="bg-[#F5F5F5] text-[#181818] py-24 lg:py-32">
          <span id="management" className="sr-only" />
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                EventFlow Management Software
              </p>
              <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-black">
                Everything you need to manage every event.
              </h2>
              <p className="text-base text-[#555555] leading-relaxed">
                Inspect genuine interfaces from the live EventFlow platform—covering event drafting,
                governance approvals, registrations, attendance check-in, digital credentials, and
                institutional reporting.
              </p>
            </div>

            {/* Feature Tabs */}
            <div
              role="tablist"
              aria-label="EventFlow core modules"
              className="mt-10 flex flex-wrap gap-2 border-b border-[#D8D8D8] pb-4"
            >
              {SHOWCASE_FEATURES.map((feature) => {
                const isActive = feature.id === activeFeature.id;
                return (
                  <button
                    key={feature.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFeatureId(feature.id)}
                    className={`rounded-[4px] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.06em] transition-colors ${
                      isActive
                        ? "bg-black text-white"
                        : "bg-white text-[#181818] border border-[#D8D8D8] hover:border-black"
                    }`}
                  >
                    {feature.label}
                  </button>
                );
              })}
            </div>

            {/* Active Feature Display */}
            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              <div className="lg:col-span-8">
                <div className="overflow-hidden rounded-[4px] border border-[#D8D8D8] bg-white shadow-sm">
                  <img
                    src={activeFeature.screenshot}
                    alt={activeFeature.screenshotAlt}
                    className="w-full h-auto block"
                  />
                </div>
              </div>

              <div className="lg:col-span-4 space-y-6 bg-white border border-[#E5E5E5] rounded-[4px] p-8">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#555555]">
                  {activeFeature.label}
                </p>
                <h3 className="text-2xl font-normal tracking-[-0.025em] text-black leading-snug">
                  {activeFeature.heading}
                </h3>
                <p className="text-sm leading-6 text-[#555555]">{activeFeature.description}</p>
                <ul className="space-y-3 border-t border-[#E5E5E5] pt-5 text-sm text-[#181818]">
                  {activeFeature.bullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-black" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link href={activeFeature.actionHref} className="ef-marketing-btn-dark w-full">
                    <span>{activeFeature.actionLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 05: Complete Event Lifecycle */}
        <section id="lifecycle" className="bg-[#181818] text-white py-24 lg:py-32">
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10">
            <div className="max-w-3xl space-y-4">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#9E9E9E]">
                Enforced Event Lifecycle
              </p>
              <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-white">
                From the first idea to the final certificate.
              </h2>
              <p className="text-base text-[#B8B8B8] leading-relaxed">
                Every stage transitions through server-guarded state machines, role permissions, and
                persistent audit records.
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              {/* Interactive Stage Index */}
              <div className="lg:col-span-5 divide-y divide-white/15 border-y border-white/15">
                {LIFECYCLE_STAGES.map((stage, idx) => {
                  const selected = idx === activeLifecycleIndex;
                  return (
                    <button
                      key={stage.step}
                      type="button"
                      onClick={() => setActiveLifecycleIndex(idx)}
                      className={`w-full text-left py-4 px-3 flex items-center justify-between gap-4 transition-colors ${
                        selected ? "bg-white text-black" : "text-white hover:bg-white/5"
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <span
                          className={`text-xs font-mono ${
                            selected ? "text-[#555555]" : "text-[#9E9E9E]"
                          }`}
                        >
                          {stage.step}
                        </span>
                        <span className="text-base font-normal">{stage.title}</span>
                      </div>
                      <span
                        className={`text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-[4px] border ${
                          selected
                            ? "border-black/20 text-black bg-[#F5F5F5]"
                            : "border-white/20 text-[#B8B8B8]"
                        }`}
                      >
                        {stage.state}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Stage Detail + Real Screenshot */}
              <div className="lg:col-span-7 space-y-6">
                <div className="overflow-hidden rounded-[4px] border border-white/15 bg-black">
                  <img
                    src={activeStage.image}
                    alt={`${activeStage.title} workflow screen inside EventFlow`}
                    className="w-full h-auto block"
                  />
                </div>
                <div className="border border-white/15 bg-black p-6 rounded-[4px] space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="text-xl font-normal text-white">
                      {activeStage.step} — {activeStage.title}
                    </h3>
                    <span className="text-xs font-mono text-[#9E9E9E]">{activeStage.state}</span>
                  </div>
                  <p className="text-sm leading-6 text-[#C8C8C8]">{activeStage.summary}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 06: EventFlow Discover Showcase */}
        <section id="discover-showcase" className="bg-white text-[#181818] py-24 lg:py-32 border-b border-[#E5E5E5]">
          <span id="discover" className="sr-only" />
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
              <div className="max-w-2xl space-y-4">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                  EventFlow Discover
                </p>
                <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-black">
                  Give your events a bigger stage.
                </h2>
                <p className="text-base leading-relaxed text-[#555555]">
                  Publish approved public events and help students discover workshops, competitions,
                  festivals and opportunities from participating colleges in one centralized catalog.
                </p>
              </div>
              <Link href="/discover" className="ef-marketing-btn-dark shrink-0">
                <span>DISCOVER EVENTS</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 space-y-3">
                <div className="overflow-hidden rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5]">
                  <img
                    src="/landing/discover-catalog.png"
                    alt="EventFlow Discover public campus event listing and search filters"
                    className="w-full h-auto block"
                  />
                </div>
                <p className="text-xs text-[#555555]">
                  Public catalog search across participating institutions, event categories, and delivery modes.
                </p>
              </div>
              <div className="lg:col-span-5 space-y-3">
                <div className="overflow-hidden rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5]">
                  <img
                    src="/landing/discover-detail.png"
                    alt="EventFlow Discover public event detail view with institution metadata and registration"
                    className="w-full h-auto block"
                  />
                </div>
                <p className="text-xs text-[#555555]">
                  Dedicated event schedule, host university context, capacity indicator, and direct student registration.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 07: Management Software & Public Website Split */}
        <section id="private-public-split" className="bg-[#F5F5F5] text-[#181818] py-24 lg:py-32">
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10">
            <div className="max-w-3xl space-y-4 mb-14">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                Clear Operational Separation
              </p>
              <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-black">
                Manage privately. Publish publicly.
              </h2>
              <p className="text-base text-[#555555] leading-relaxed">
                Keep internal governance private inside your university workspace while presenting
                approved public listings on EventFlow Discover.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Left: Private Management */}
              <article className="bg-white border border-[#E5E5E5] rounded-[4px] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <span className="inline-block border border-[#181818] px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-black">
                    Private Workspace · EventFlow Management
                  </span>
                  <h3 className="text-2xl font-normal tracking-[-0.02em] text-black">
                    Controlled institutional operations
                  </h3>
                  <div className="overflow-hidden rounded-[4px] border border-[#E5E5E5]">
                    <img
                      src="/landing/management-approvals.png"
                      alt="Private institutional approvals and internal proposal management screen"
                      className="w-full h-auto block"
                    />
                  </div>
                  <ul className="space-y-2.5 text-sm text-[#555555] pt-2">
                    <li>• Draft proposals, internal workshops, budgets, and finance stay private.</li>
                    <li>• Events follow institutional approval policies before publication eligibility.</li>
                    <li>• Tenant boundaries enforce strict university and role isolation.</li>
                  </ul>
                </div>
              </article>

              {/* Right: Public Discover */}
              <article className="bg-[#181818] text-white border border-black rounded-[4px] p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <span className="inline-block border border-white/30 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-white">
                    Public Showcase · EventFlow Discover
                  </span>
                  <h3 className="text-2xl font-normal tracking-[-0.02em] text-white">
                    Open cross-campus participation
                  </h3>
                  <div className="overflow-hidden rounded-[4px] border border-white/15">
                    <img
                      src="/landing/discover-detail.png"
                      alt="Eligible published public event rendered on EventFlow Discover"
                      className="w-full h-auto block"
                    />
                  </div>
                  <ul className="space-y-2.5 text-sm text-[#C8C8C8] pt-2">
                    <li>• Authorized organizers publish approved public events explicitly.</li>
                    <li>• Students browse participating universities without institutional staff accounts.</li>
                    <li>• Student registrations enter EventFlow&apos;s native ticket and check-in flow.</li>
                  </ul>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* SECTION 08: Built for Every Institutional Team */}
        <section id="teams-roles" className="bg-white text-[#181818] py-24 lg:py-32 border-b border-[#E5E5E5]">
          <span id="solutions" className="sr-only" />
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
              <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                  Role-Scoped Permissions
                </p>
                <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-black">
                  Built around the way your campus works.
                </h2>
                <p className="text-base text-[#555555] leading-relaxed">
                  Every signed-in member sees only the workspaces, approvals, events, and tools
                  matching their verified role.
                </p>
                <div className="overflow-hidden rounded-[4px] border border-[#E5E5E5] pt-0">
                  <img
                    src="/landing/editorial-workshop.jpg"
                    alt="Faculty coordinator and campus event team collaborating around a seminar table"
                    className="w-full aspect-[4/3] object-cover block"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 divide-y divide-[#E5E5E5] border-y border-[#E5E5E5]">
                {TEAM_ROLES.map((item) => (
                  <div
                    key={item.role}
                    className="py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
                  >
                    <div className="space-y-2 max-w-xl">
                      <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555555]">
                        {item.scope}
                      </span>
                      <h3 className="text-2xl font-normal tracking-[-0.02em] text-black">
                        {item.role}
                      </h3>
                      <p className="text-sm leading-6 text-[#555555]">{item.description}</p>
                    </div>
                    <Link
                      href={item.href}
                      className="ef-marketing-btn-outline-dark shrink-0 text-xs"
                    >
                      <span>{item.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 09: Existing AI-Assisted Functionality Preview (Hidden when NEXT_PUBLIC_AI_ENABLED=false) */}
        {isWebAiEnabled() && (
        <section id="ai-preview" className="bg-[#181818] text-white py-20 lg:py-28">
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5 space-y-5">
              <span className="inline-block border border-white/25 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-[#D8D8D8] rounded-[4px]">
                Workspace Preview
              </span>
              <h2 className="ef-marketing-h2 text-[clamp(1.85rem,3.2vw,2.85rem)] text-white">
                A smarter way to manage campus events.
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#B8B8B8]">
                Alongside the core SaaS workspace, EventFlow preserves a policy-guarded
                conversational assistant workspace designed to surface structured institutional
                context and confirm sensitive operations explicitly with authorized humans.
              </p>
              <ul className="space-y-2 text-xs text-[#9E9E9E] border-t border-white/15 pt-4">
                <li>• High-risk approvals and financial actions remain human decisions.</li>
                <li>• Conventional website workflows operate with zero reliance on AI availability.</li>
              </ul>
            </div>

            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-[4px] border border-white/15 bg-black">
                <img
                  src="/landing/management-ai.png"
                  alt="EventFlow conversational workspace preview interface"
                  className="w-full h-auto block"
                />
              </div>
            </div>
          </div>
        </section>
        )}

        {/* SECTION 10: How Institutions Get Started */}
        <section id="how-it-works" className="bg-white text-[#181818] py-24 lg:py-32 border-b border-[#E5E5E5]">
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
              <div className="max-w-2xl space-y-4">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                  Onboarding Workflow
                </p>
                <h2 className="ef-marketing-h2 text-[clamp(2rem,3.6vw,3.35rem)] text-black">
                  Get your institution running on EventFlow.
                </h2>
                <p className="text-base text-[#555555]">
                  Every new workspace goes through account email verification and institutional
                  authority review before provisioning—never unverified instant creation.
                </p>
              </div>
              <Link href="/management?intent=join&role=admin" className="ef-marketing-btn-dark shrink-0">
                <span>SET UP YOUR INSTITUTION</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {ONBOARDING_STEPS.map((item) => (
                <div key={item.step} className="border-t-2 border-black pt-6 space-y-3">
                  <span className="text-xs font-mono text-[#555555]">{item.step}</span>
                  <h3 className="text-xl font-normal tracking-[-0.02em] text-black">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-6 text-[#555555]">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 11: FAQ Accordion */}
        <section id="faq" className="bg-black text-white py-24 lg:py-32">
          <div className="mx-auto max-w-[1360px] px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-3">
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#9E9E9E]">
                Questions &amp; Architecture
              </p>
              <h2 className="ef-marketing-h2 text-3xl sm:text-4xl text-white">
                Frequently asked questions
              </h2>
              <p className="text-sm text-[#9E9E9E]">
                Clear answers grounded in EventFlow&apos;s institutional governance and discovery
                workflows.
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-white/15 border-y border-white/15">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={item.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex((cur) => (cur === idx ? null : idx))}
                      className="w-full py-6 flex items-center justify-between gap-6 text-left text-white hover:text-[#D8D8D8] transition-colors"
                    >
                      <span className="text-base sm:text-lg font-normal">{item.question}</span>
                      {isOpen ? (
                        <Minus className="h-5 w-5 shrink-0 text-[#9E9E9E]" aria-hidden="true" />
                      ) : (
                        <Plus className="h-5 w-5 shrink-0 text-[#9E9E9E]" aria-hidden="true" />
                      )}
                    </button>
                    {isOpen && (
                      <div className="pb-6 pr-8 text-sm leading-7 text-[#B8B8B8]">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION 12: Final Conversion Section */}
        <section className="bg-black text-white py-28 lg:py-36 border-t border-white/15">
          <div className="mx-auto max-w-4xl px-6 text-center space-y-6">
            <h2 className="ef-marketing-display text-[clamp(2.25rem,4.5vw,4rem)] text-white">
              Make every campus event count.
            </h2>
            <p className="text-base sm:text-lg text-[#B8B8B8] max-w-xl mx-auto leading-relaxed">
              Bring your institution&apos;s people, events and operations together with EventFlow.
            </p>
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link href="/management?intent=join" className="ef-marketing-btn-light min-w-[180px]">
                GET STARTED
              </Link>
              <Link
                href="/management?intent=signin"
                className="ef-marketing-btn-outline-light min-w-[160px]"
              >
                SIGN IN
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 13: Footer */}
      <MarketingFooter />
    </div>
  );
}
