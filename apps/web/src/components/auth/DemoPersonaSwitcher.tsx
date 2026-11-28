"use client";

import React, { useState } from "react";
import {
  Building2,
  Sparkles,
  Users,
  ShieldCheck,
  GraduationCap,
  Scale,
  DollarSign,
  HeartHandshake,
  Loader2,
} from "lucide-react";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../ui/toast";

export interface DemoPersona {
  id: string;
  name: string;
  roleCode: "ORGANIZER" | "HOD" | "STUDENT" | "VOLUNTEER" | "JUDGE" | "FINANCE_OFFICER" | "ADMIN";
  roleLabel: string;
  email: string;
  department: string;
  description: string;
  icon: React.ReactNode;
  riskTier: "T0" | "T1" | "T2" | "T3";
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: "admin",
    name: "Dr. Suresh Kumar",
    roleCode: "ADMIN",
    roleLabel: "University Administrator",
    email: "admin@iitb.ac.in",
    department: "Academic & Campus Administration",
    description: "Manage campus-wide memberships, departments, clubs, and overall event statistics.",
    icon: <Building2 className="h-5 w-5 text-brand" />,
    riskTier: "T3",
  },
  {
    id: "organizer",
    name: "Aarav Mehta",
    roleCode: "ORGANIZER",
    roleLabel: "CSE Organizer",
    email: "organizer.aarav@iitb.ac.in",
    department: "Computer Science & Engineering",
    description: "Create, configure, and manage university event proposals and schedules.",
    icon: <Users className="h-5 w-5 text-brand" />,
    riskTier: "T1",
  },
  {
    id: "hod",
    name: "Prof. Ananya Sharma",
    roleCode: "HOD",
    roleLabel: "HOD Approver",
    email: "hod.cse@iitb.ac.in",
    department: "Computer Science & Engineering",
    description: "Review, evaluate, and decide formal department approvals and venue allocations.",
    icon: <ShieldCheck className="h-5 w-5 text-brand-accent" />,
    riskTier: "T2",
  },
  {
    id: "student",
    name: "Rohan Gupta",
    roleCode: "STUDENT",
    roleLabel: "Student Participant",
    email: "student.rohan@iitb.ac.in",
    department: "Mechanical Engineering",
    description: "Discover upcoming campus hackathons, RSVP, and submit project entries.",
    icon: <GraduationCap className="h-5 w-5 text-foreground-secondary" />,
    riskTier: "T0",
  },
  {
    id: "volunteer",
    name: "Neha Patel",
    roleCode: "VOLUNTEER",
    roleLabel: "Event Volunteer",
    email: "volunteer.neha@iitb.ac.in",
    department: "Computer Science & Engineering",
    description: "Check in attendees, scan badges, and coordinate real-time room logistics.",
    icon: <HeartHandshake className="h-5 w-5 text-status-success" />,
    riskTier: "T1",
  },
  {
    id: "judge",
    name: "Dr. Vikram Chandra",
    roleCode: "JUDGE",
    roleLabel: "Competition Judge",
    email: "judge.vikram@iitb.ac.in",
    department: "Electronics & Communication",
    description: "Score assigned team presentations and submit rubric evaluations.",
    icon: <Scale className="h-5 w-5 text-status-warning" />,
    riskTier: "T2",
  },
  {
    id: "finance",
    name: "Priya Sundaram",
    roleCode: "FINANCE_OFFICER",
    roleLabel: "Finance Officer",
    email: "finance@iitb.ac.in",
    department: "Central Finance Office",
    description: "Disburse budgets, audit vendor transactions, and sign off on high-value expenses.",
    icon: <DollarSign className="h-5 w-5 text-status-danger" />,
    riskTier: "T3",
  },
];

interface DemoPersonaSwitcherProps {
  onSuccess: () => void;
}

export function isDemoPersonaSwitcherEnabled(): boolean {
  return process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_DEMO_AUTH_ENABLED !== "false";
}

export function DemoPersonaSwitcher({ onSuccess }: DemoPersonaSwitcherProps) {
  const { login } = useAuth();
  const { addToast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [activePersonaId, setActivePersonaId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  if (!isDemoPersonaSwitcherEnabled()) {
    return null;
  }

  const handleSelectPersona = async (persona: DemoPersona) => {
    setActivePersonaId(persona.id);
    setIsLoading(true);

    try {
      // Authenticate using the real seeded credentials
      await login({
        email: persona.email,
        password: "DemoPass123!",
      });

      addToast({
        title: `Switched to ${persona.roleLabel}`,
        description: `Signed in as ${persona.name} (${persona.department}).`,
        variant: "success",
      });

      setIsOpen(false);
      onSuccess();
    } catch (err: any) {
      addToast({
        title: "Persona Sign-in Failed",
        description: err.message || "Failed to authenticate demo persona account.",
        variant: "danger",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-brand/30 bg-brand/10 hover:bg-brand/15 text-xs font-semibold text-brand transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Quick Demo Persona Switcher
        </button>
      </DialogTrigger>

      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Badge variant="accent" size="sm">Dev Testing Only</Badge>
            <Badge variant="T1" size="sm">Real Auth</Badge>
          </div>
          <DialogTitle className="text-xl sm:text-2xl pt-1">
            Select a Demo University Persona
          </DialogTitle>
          <DialogDescription>
            One-click authentication into seeded test accounts. Each persona establishes authentic server-signed session credentials with genuine role permissions.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-3 max-h-[60vh] overflow-y-auto pr-1">
          {DEMO_PERSONAS.map((persona) => {
            const isSelected = activePersonaId === persona.id && isLoading;

            return (
              <div
                key={persona.id}
                onClick={() => !isLoading && handleSelectPersona(persona)}
                className={`flex flex-col justify-between p-4 rounded-xl border transition-all duration-base cursor-pointer ${
                  isSelected
                    ? "border-brand bg-brand/5 shadow-sm"
                    : "border-border-subtle bg-surface hover:border-border-strong hover:bg-card-hover hover:shadow-xs"
                } ${isLoading && !isSelected ? "opacity-60 pointer-events-none" : ""}`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-elevated border border-border-subtle">
                      {persona.icon}
                    </div>
                    <Badge variant={persona.riskTier}>{persona.riskTier}</Badge>
                  </div>

                  <div>
                    <h4 className="font-sans font-bold text-sm text-foreground">
                      {persona.roleLabel}
                    </h4>
                    <span className="text-xs text-foreground-secondary block">
                      {persona.name}
                    </span>
                    <span className="text-xs text-foreground-muted font-mono block truncate">
                      {persona.email}
                    </span>
                  </div>

                  <p className="text-xs text-foreground-secondary leading-relaxed line-clamp-2">
                    {persona.description}
                  </p>
                </div>

                <div className="pt-3 mt-2 border-t border-border-subtle flex items-center justify-between text-xs">
                  <span className="text-foreground-muted truncate max-w-[130px]">
                    {persona.department}
                  </span>
                  <Button
                    size="sm"
                    variant={isSelected ? "primary" : "outline"}
                    className="h-7 px-2.5 text-xs"
                    disabled={isLoading}
                  >
                    {isSelected ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      "Sign In"
                    )}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
