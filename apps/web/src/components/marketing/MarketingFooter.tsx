import React from "react";
import Link from "next/link";

const FOOTER_COLUMNS = [
  {
    heading: "Product",
    links: [
      { label: "Event Management", href: "/#software-showcase" },
      { label: "Approvals", href: "/#software-showcase" },
      { label: "Registration", href: "/#software-showcase" },
      { label: "Attendance", href: "/#software-showcase" },
      { label: "Certificates", href: "/#software-showcase" },
    ],
  },
  {
    heading: "Solutions",
    links: [
      { label: "Management Portal", href: "/management" },
      { label: "Universities", href: "/for-institutions" },
      { label: "Join Institution", href: "/management/join" },
      { label: "Faculty", href: "/management?intent=signin&role=faculty" },
    ],
  },
  {
    heading: "Discover",
    links: [
      { label: "Discover Events", href: "/discover" },
      { label: "Public Events", href: "/discover" },
      { label: "Participating Colleges", href: "/universities" },
    ],
  },
  {
    heading: "Resources",
    links: [
      { label: "Getting Started", href: "/management?intent=join" },
      { label: "Sign In", href: "/management?intent=signin" },
      { label: "FAQs", href: "/#faq" },
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];

export function MarketingFooter() {
  return (
    <footer className="bg-black text-white border-t border-white/15">
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Left Identity Zone */}
          <div className="lg:col-span-4 space-y-5">
            <div className="flex items-center gap-3">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <rect width="28" height="28" rx="4" fill="#FFFFFF" />
                <path d="M7.5 8.5H20.5V11H10.5V12.8H18.5V15.2H10.5V17H20.5V19.5H7.5V8.5Z" fill="#000000" />
              </svg>
              <span className="text-sm font-medium tracking-[0.16em] uppercase text-white">
                EVENTFLOW
              </span>
            </div>
            <p className="text-xl font-light tracking-[-0.02em] text-white max-w-xs leading-snug">
              Every event. One connected platform.
            </p>
            <p className="text-xs leading-6 text-[#9E9E9E] max-w-xs">
              Institutional event management workspaces paired with centralized public event discovery
              for colleges and universities.
            </p>
          </div>

          {/* Right Columns */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading} className="space-y-4">
                <h3 className="text-[13px] font-medium text-white">{col.heading}</h3>
                <ul className="space-y-2.5 text-[13px] text-[#9E9E9E]">
                  {col.links.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        className="hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-white"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Large Original Editorial Wordmark + Legal Utility Bar */}
        <div className="mt-16 pt-10 border-t border-white/15 space-y-8">
          <div
            aria-hidden="true"
            className="select-none text-[clamp(3rem,12vw,9.5rem)] font-light tracking-[-0.055em] leading-[0.88] text-white/95 overflow-hidden"
          >
            EVENTFLOW
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#9E9E9E]">
            <span>© 2026 EventFlow. Institutional event operations software.</span>
            <div className="flex flex-wrap items-center gap-6">
              <Link href="/discover" className="hover:text-white transition-colors">
                Discover
              </Link>
              <Link href="/login?context=institution" className="hover:text-white transition-colors">
                Institutional Log In
              </Link>
              <Link href="/privacy" className="hover:text-white transition-colors">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-white transition-colors">
                Terms
              </Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
