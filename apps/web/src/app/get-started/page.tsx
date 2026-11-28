"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Building2, Compass, LogIn, Users } from "lucide-react";

const PATHS = [
  {
    id: "setup",
    eyebrow: "01 · New Workspace",
    title: "Set up a new institution",
    description:
      "For authorized university administrators or representatives establishing an independent campus workspace on EventFlow.",
    details: [
      "Create and verify your personal representative account",
      "Submit official college details and domain claim for platform review",
      "Provision your institution, departments, clubs, and team invites",
    ],
    ctaLabel: "Set up institution",
    href: "/onboarding/institution",
    primary: true,
    icon: Building2,
  },
  {
    id: "join",
    eyebrow: "02 · Existing Campus",
    title: "Join an existing institution",
    description:
      "For faculty coordinators, department heads, event organizers, volunteers, and judges joining a college already using EventFlow.",
    details: [
      "Redeem an invitation token issued by your administrator",
      "Or request role access to an active campus workspace",
      "Permissions take effect once your institution approves",
    ],
    ctaLabel: "Join institution",
    href: "/onboarding",
    primary: false,
    icon: Users,
  },
  {
    id: "signin",
    eyebrow: "03 · Returning Member",
    title: "Sign in",
    description:
      "For existing institutional members with active workspace roles returning to manage proposals, events, and operations.",
    details: [
      "Sign in via institutional email, Email OTP, or Google",
      "Select your campus workspace if you belong to multiple colleges",
      "Continue directly into EventFlow Management",
    ],
    ctaLabel: "Sign in to workspace",
    href: "/login?context=institution",
    primary: false,
    icon: LogIn,
  },
];

export default function GetStartedPage() {
  return (
    <div className="ef-marketing min-h-screen bg-white text-[#181818] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#E5E5E5] bg-white px-6 lg:px-10 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-black text-white font-medium text-xs tracking-wider">
            EF
          </div>
          <span className="text-sm font-medium tracking-[0.14em] uppercase text-black">
            EVENTFLOW
          </span>
        </Link>

        <div className="flex items-center gap-6">
          <Link
            href="/discover"
            className="hidden sm:inline-flex text-xs font-medium uppercase tracking-[0.06em] text-[#555555] hover:text-black transition-colors"
          >
            Discover Events
          </Link>
          <Link
            href="/login?context=institution"
            className="text-xs font-medium uppercase tracking-[0.06em] text-[#181818] hover:underline"
          >
            Log In
          </Link>
          <Link
            href="/"
            className="text-xs font-medium uppercase tracking-[0.06em] text-[#555555] hover:text-black transition-colors"
          >
            ← Product Site
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-16 sm:py-24">
        <div className="max-w-3xl space-y-4">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
            Institutional Onboarding &amp; Access
          </p>
          <h1 className="ef-marketing-display text-4xl sm:text-5xl lg:text-[56px] text-black">
            Let&apos;s get your institution started.
          </h1>
          <p className="text-base sm:text-lg leading-relaxed text-[#555555] max-w-2xl">
            Choose the path that matches your role. Personal sign-ups do not automatically create a
            university workspace or grant administrative permissions.
          </p>
        </div>

        {/* Three Clear Choices */}
        <div className="mt-14 grid grid-cols-1 lg:grid-cols-3 gap-6">
          {PATHS.map((item) => {
            const Icon = item.icon;
            return (
              <section
                key={item.id}
                aria-labelledby={`get-started-${item.id}`}
                className={`flex flex-col justify-between rounded-[4px] border p-8 transition-colors ${
                  item.primary
                    ? "border-black bg-[#181818] text-white"
                    : "border-[#E5E5E5] bg-white text-[#181818] hover:border-[#181818]"
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-[11px] font-medium uppercase tracking-[0.12em] ${
                        item.primary ? "text-[#A8A8A8]" : "text-[#555555]"
                      }`}
                    >
                      {item.eyebrow}
                    </span>
                    <Icon
                      className={`h-5 w-5 ${item.primary ? "text-white" : "text-[#181818]"}`}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="space-y-3">
                    <h2
                      id={`get-started-${item.id}`}
                      className={`text-2xl font-normal tracking-[-0.025em] ${
                        item.primary ? "text-white" : "text-black"
                      }`}
                    >
                      {item.title}
                    </h2>
                    <p
                      className={`text-sm leading-6 ${
                        item.primary ? "text-[#C8C8C8]" : "text-[#555555]"
                      }`}
                    >
                      {item.description}
                    </p>
                  </div>

                  <ul
                    className={`space-y-2.5 border-t pt-5 text-xs leading-5 ${
                      item.primary
                        ? "border-white/15 text-[#D8D8D8]"
                        : "border-[#E5E5E5] text-[#555555]"
                    }`}
                  >
                    {item.details.map((detail) => (
                      <li key={detail} className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-1 w-1 shrink-0 rounded-full ${
                            item.primary ? "bg-white" : "bg-black"
                          }`}
                        />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-8">
                  <Link
                    href={item.href}
                    className={
                      item.primary
                        ? "ef-marketing-btn-light w-full"
                        : "ef-marketing-btn-outline-dark w-full"
                    }
                  >
                    <span>{item.ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </section>
            );
          })}
        </div>

        {/* Public Participant Separation */}
        <div className="mt-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-[#E5E5E5] pt-8">
          <div className="flex items-start gap-3">
            <Compass className="h-5 w-5 text-[#181818] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-medium text-black">
                Student or event attendee looking for campus events?
              </p>
              <p className="text-xs text-[#555555]">
                Browse approved public events across participating universities without institutional
                onboarding.
              </p>
            </div>
          </div>

          <Link href="/discover" className="ef-marketing-btn-dark shrink-0">
            <span>Browse EventFlow Discover</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </main>
    </div>
  );
}
