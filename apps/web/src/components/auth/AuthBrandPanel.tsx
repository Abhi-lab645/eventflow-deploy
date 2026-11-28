import React from "react";
import { CalendarCheck, ShieldCheck, Users } from "lucide-react";

export function AuthBrandPanel() {
  const highlights = [
    {
      icon: <CalendarCheck className="h-5 w-5 text-white" aria-hidden="true" />,
      title: "Event Management & Registration",
      description:
        "Plan campus events, schedules, and venues while managing student registration, waitlists, QR tickets, and attendance tracking.",
    },
    {
      icon: <ShieldCheck className="h-5 w-5 text-white" aria-hidden="true" />,
      title: "Institutional Approvals & Governance",
      description:
        "Route proposals through structured faculty, HOD, and dean approvals with policy thresholds and auditable review history.",
    },
    {
      icon: <Users className="h-5 w-5 text-white" aria-hidden="true" />,
      title: "Team Collaboration & Financial Management",
      description:
        "Coordinate organizer teams, volunteer shifts, and competition judging alongside budgets, expenses, and financial reconciliation.",
    },
  ];

  return (
    <div className="relative flex flex-col justify-between p-8 sm:p-12 lg:p-16 h-full bg-[#181818] text-white border-b lg:border-b-0 lg:border-r border-white/15 overflow-hidden">
      {/* Editorial Photograph Backdrop */}
      <div
        className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
        style={{ backgroundImage: "url('/events/technical-hackathons.jpg')" }}
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 bg-[#181818]/80 pointer-events-none"
        aria-hidden="true"
      />

      {/* Header & Logo */}
      <div className="relative z-10 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[4px] bg-white text-black font-semibold text-sm tracking-wider">
            EF
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-lg font-medium tracking-[0.08em] uppercase text-white">
                EventFlow
              </span>
              <span className="border border-white/25 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#D8D8D8] rounded-[4px]">
                For institutions
              </span>
            </div>
            <span className="text-xs text-[#9E9E9E] block mt-0.5">
              University Event Management Platform
            </span>
          </div>
        </div>

        <div className="space-y-3 pt-4 lg:pt-8">
          <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-light tracking-[-0.035em] text-white leading-[1.1]">
            Manage campus events end to end in one workspace.
          </h1>
          <p className="text-sm sm:text-base text-[#B8B8B8] max-w-lg leading-relaxed">
            Built for university event management, student registration, institutional approvals,
            attendance check-in, team collaboration, and campus financial management.
          </p>
        </div>
      </div>

      {/* Product Highlights */}
      <div className="relative z-10 space-y-3 my-8 lg:my-10">
        {highlights.map((item) => (
          <div
            key={item.title}
            className="flex items-start gap-4 p-4 rounded-[4px] border border-white/15 bg-black/40"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[4px] border border-white/20 bg-white/5">
              {item.icon}
            </div>
            <div className="space-y-1">
              <h3 className="font-medium text-sm text-white leading-snug">
                {item.title}
              </h3>
              <p className="text-xs text-[#B8B8B8] leading-relaxed">
                {item.description}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Footer Inscription */}
      <div className="relative z-10 text-xs text-[#9E9E9E] flex items-center justify-between pt-4 border-t border-white/15">
        <span>© 2026 EventFlow University Platform</span>
        <span>Institution access</span>
      </div>
    </div>
  );
}
