import React from "react";
import type { Metadata } from "next";
import { ThemeProvider } from "../components/theme-provider";
import { AuthProvider } from "../contexts/AuthContext";
import { NotificationsProvider } from "../contexts/NotificationsContext";
import { TooltipProvider } from "../components/ui/tooltip";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "EventFlow — University Event Management Platform",
  description: "Website-first university event management platform with Soft Modern Workspace design (Light).",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  localStorage.removeItem('eventflow-theme');
                  document.documentElement.setAttribute('data-theme', 'light');
                  document.documentElement.classList.remove('dark');
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body>
        <ThemeProvider>
          <AuthProvider>
            <NotificationsProvider>
              <TooltipProvider>{children}</TooltipProvider>
            </NotificationsProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
