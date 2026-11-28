"use client";

import * as React from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Layers,
  Moon,
  Plus,
  Search,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  Users,
} from "lucide-react";
import {
  Button,
  IconButton,
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
  Badge,
  Input,
  TextField,
  Textarea,
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
  ScrollArea,
  Skeleton,
  ToastProvider,
  useToast,
  Avatar,
  AvatarFallback,
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  Separator,
  EmptyState,
  InlineAlert,
  StatusLabel,
  SectionHeader,
} from "../../components/ui";
import {
  ConfirmationCard,
  OptionComparisonCard,
  ApprovalDecisionCard,
  TicketQrCard,
  BudgetTableCard,
  LeaderboardCard,
  GenerativeCardFallback,
} from "../../components/cards";
import { useTheme } from "../../components/theme-provider";

export default function DesignSystemPage() {
  return (
    <TooltipProvider>
      <ToastProvider>
        <DesignSystemShowcaseContent />
      </ToastProvider>
    </TooltipProvider>
  );
}

function DesignSystemShowcaseContent() {
  const { addToast } = useToast();
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedToken(text);
    setTimeout(() => setCopiedToken(null), 2000);
    addToast({
      title: "Copied to clipboard",
      description: text,
      variant: "info",
    });
  };

  const anchorColors = [
    { name: "Ink", hex: "#080D10", token: "--anchor-ink", role: "Primary typography, strong contrast, dark canvas" },
    { name: "Electric Blue", hex: "#0000EE", token: "--anchor-electric", role: "Brand identity, primary CTA & focus ring" },
    { name: "Mist", hex: "#EDF0F3", token: "--anchor-mist", role: "Neutral secondary surfaces, subtle backgrounds" },
    { name: "White", hex: "#FFFFFF", token: "--anchor-white", role: "Light canvas, high-contrast reverse text" },
    { name: "Orange", hex: "#FF7A00", token: "--anchor-orange", role: "Selective creative emphasis, warnings, T2 tier" },
    { name: "Danger Red", hex: "#E7000E", token: "--anchor-danger", role: "Errors, destructive actions, T3 tier" },
  ];

  const semanticSurfaces = [
    { name: "Canvas", token: "--bg-canvas", desc: "Main app canvas background" },
    { name: "Surface", token: "--bg-surface", desc: "Card and modal container surface" },
    { name: "Elevated", token: "--bg-elevated", desc: "Secondary tags, panels, and hover targets" },
    { name: "Card", token: "--bg-card", desc: "Structured conversational cards" },
  ];

  return (
    <div className="min-h-screen bg-canvas text-foreground transition-colors duration-base">
      {/* Top Sticky Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-brand-fg font-display font-bold text-lg">
              EF
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-lg tracking-tight text-foreground">
                  EventFlow
                </span>
                <Badge variant="neutral" size="sm">Design System</Badge>
                <Badge variant="T1" size="sm">v0.1.0 Foundation</Badge>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                addToast({
                  title: "Theme Mode Verified",
                  description: "Active theme is EventFlow Soft Modern Workspace (Light Only).",
                  variant: "success",
                })
              }
            >
              Verify Theme
            </Button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 space-y-16">
        {/* Section A: Overview */}
        <section id="overview" className="space-y-6">
          <SectionHeader
            title="Design System & Foundations"
            kicker={<Badge variant="accent">Prompt 28 Scope</Badge>}
            description="The authoritative visual language and primitive component library for EventFlow, an AI-first university event operations platform."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card variant="bordered">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Sparkles className="h-5 w-5 text-brand" />
                  Conversation-First Workspace
                </CardTitle>
                <CardDescription>
                  EventFlow is a thin authenticated chat environment, not a dense multi-tab CRUD suite. Rich event actions live directly in conversation threads as contextual UI cards.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card variant="bordered">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Layers className="h-5 w-5 text-brand-accent" />
                  One Dominant Action Per View
                </CardTitle>
                <CardDescription>
                  One primary electric-blue CTA per decision. Uncluttered hierarchy, sparse ornamentation, 4px grid consistency, and accessible WCAG 2.2 AA contrast.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card variant="bordered">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldAlert className="h-5 w-5 text-status-warning" />
                  Deterministic Risk Tiers
                </CardTitle>
                <CardDescription>
                  Actions are stratified by risk: T0 read-only, T1 guarded reversible write, T2 server-issued human confirmation, and T3 critical governance/money transactions.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        <Separator />

        {/* Section B: Colors & Swatches */}
        <section id="colors" className="space-y-6">
          <SectionHeader
            title="B. Brand Anchor Palette & Semantic Tokens"
            description="All UI components derive colors from semantic CSS variables. Raw values come from DESIGN.md."
          />

          <div className="space-y-4">
            <h3 className="font-display text-lg font-semibold text-foreground">
              Anchor Palette (DESIGN.md)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {anchorColors.map((color) => (
                <div
                  key={color.token}
                  className="flex items-center justify-between p-3 rounded-xl border border-border-subtle bg-surface shadow-xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="h-10 w-10 rounded-lg border border-border-strong shadow-xs shrink-0"
                      style={{ backgroundColor: color.hex }}
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-sans font-semibold text-sm text-foreground">
                          {color.name}
                        </span>
                        <code className="text-xs text-foreground-muted font-mono">
                          {color.hex}
                        </code>
                      </div>
                      <p className="text-xs text-foreground-secondary line-clamp-1">{color.role}</p>
                    </div>
                  </div>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    aria-label={`Copy ${color.name} token`}
                    onClick={() => copyToClipboard(`var(${color.token})`)}
                  >
                    {copiedToken === `var(${color.token})` ? (
                      <Check className="h-3.5 w-3.5 text-status-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </IconButton>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-4">
            <h3 className="font-display text-lg font-semibold text-foreground">
              Semantic Surfaces & Statuses
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {semanticSurfaces.map((s) => (
                <div
                  key={s.token}
                  className="rounded-xl border border-border-subtle bg-surface p-4 space-y-1 shadow-xs"
                >
                  <span className="text-xs font-semibold text-foreground">{s.name}</span>
                  <div className="text-xs font-mono text-brand truncate">{`var(${s.token})`}</div>
                  <p className="text-xs text-foreground-secondary">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <Separator />

        {/* Section C: Typography */}
        <section id="typography" className="space-y-6">
          <SectionHeader
            title="C. Typography & Scales"
            description="Bricolage Grotesque for bold display headings; Albert Sans for crisp, accessible body controls; Times for optional editorial flair."
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <Card variant="bordered" className="p-6 space-y-4">
              <span className="text-xs font-mono uppercase tracking-wider text-brand font-semibold">
                Display Font — Bricolage Grotesque
              </span>
              <div className="space-y-3">
                <div>
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                    Display XL (36px+)
                  </h1>
                  <p className="text-xs text-foreground-muted font-mono">font-display font-extrabold</p>
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
                    Heading Large (24px)
                  </h2>
                  <p className="text-xs text-foreground-muted font-mono">font-display font-bold</p>
                </div>
                <div>
                  <h3 className="font-display text-lg font-semibold tracking-tight text-foreground">
                    Card Title & Subhead (18px)
                  </h3>
                  <p className="text-xs text-foreground-muted font-mono">font-display font-semibold</p>
                </div>
              </div>
            </Card>

            <Card variant="bordered" className="p-6 space-y-4">
              <span className="text-xs font-mono uppercase tracking-wider text-brand font-semibold">
                Interface Font — Albert Sans
              </span>
              <div className="space-y-3">
                <div>
                  <p className="font-sans text-base text-foreground leading-relaxed">
                    Body Regular (16px): EventFlow coordinates approvals, venues, equipment, and budget requests using human-in-the-loop conversational agents.
                  </p>
                  <p className="text-xs text-foreground-muted font-mono">font-sans text-base</p>
                </div>
                <div>
                  <p className="font-sans text-sm text-foreground-secondary leading-normal">
                    Body Small / Control Labels (14px): Used for buttons, inputs, table metadata, and badge descriptions.
                  </p>
                  <p className="text-xs text-foreground-muted font-mono">font-sans text-sm</p>
                </div>
                <div>
                  <span className="font-sans text-xs text-foreground-muted">
                    Caption / Metadata (12px): Timestamps, participant counts, audit traces.
                  </span>
                  <p className="text-xs text-foreground-muted font-mono">font-sans text-xs</p>
                </div>
              </div>
            </Card>
          </div>
        </section>

        <Separator />

        {/* Section D: Buttons & IconButtons */}
        <section id="buttons" className="space-y-6">
          <SectionHeader
            title="D. Buttons & Interactive Controls"
            description="Exhibiting all variants, sizes, and states (default, hover, focus-visible, active, disabled, loading)."
          />

          <div className="space-y-6">
            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Variants</h4>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary">Primary Action</Button>
                <Button variant="secondary">Secondary Action</Button>
                <Button variant="outline">Outline Action</Button>
                <Button variant="ghost">Ghost Action</Button>
                <Button variant="destructive">Destructive Action</Button>
                <Button variant="accent">Accent Action</Button>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Sizes</h4>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm">Small (32px)</Button>
                <Button size="md">Medium (40px)</Button>
                <Button size="lg">Large (48px)</Button>
                <Button size="pill">Pill CTA</Button>
                <IconButton size="md" aria-label="Settings button">
                  <Settings className="h-4 w-4" />
                </IconButton>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">States & Icons</h4>
              <div className="flex flex-wrap items-center gap-3">
                <Button leftIcon={<Plus className="h-4 w-4" />}>With Left Icon</Button>
                <Button rightIcon={<Send className="h-4 w-4" />}>With Right Icon</Button>
                <Button isLoading>Processing...</Button>
                <Button disabled>Disabled Action</Button>
                <IconButton size="md" aria-label="Disabled download" disabled>
                  <Download className="h-4 w-4" />
                </IconButton>
              </div>
            </div>
          </div>
        </section>

        <Separator />

        {/* Section E: Form Elements */}
        <section id="forms" className="space-y-6">
          <SectionHeader
            title="E. Form Controls & Validation"
            description="Inputs, textfields, textareas with accessible label binding, helper text, and real validation states."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <TextField
              label="Standard Text Input"
              placeholder="e.g. Annual Tech Symposium"
              helperText="Enter the official name of the event."
            />

            <TextField
              label="With Leading Search Icon"
              placeholder="Search faculty or venues..."
              leftIcon={<Search className="h-4 w-4" />}
            />

            <TextField
              label="Validation Error State"
              defaultValue="Invalid Capacity -10"
              errorMessage="Capacity must be a positive integer."
            />

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground select-none">
                Direct Input Primitive
              </label>
              <Input placeholder="Standalone raw input..." />
            </div>

            <div className="sm:col-span-2">
              <Textarea
                label="Event Scope & Objectives"
                placeholder="Describe logistics, required auditoriums, budget requirements..."
                helperText="Provide context for the AI coordinator to verify venue availability."
                rows={3}
              />
            </div>
          </div>
        </section>

        <Separator />

        {/* Section F: Cards, Badges, Tooltips & Avatars */}
        <section id="cards-badges" className="space-y-6">
          <SectionHeader
            title="F. Cards, Badges, Avatars & Tooltips"
            description="Cards for conversational modules, status labels, avatars, and risk-tier badge categorizations."
          />

          <div className="space-y-4">
            <h4 className="text-sm font-semibold text-foreground">Risk Tier Badges (Architecture Invariant)</h4>
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="T0">T0 · Read Only</Badge>
              <Badge variant="T1">T1 · Reversible Write</Badge>
              <Badge variant="T2">T2 · Server Confirmation</Badge>
              <Badge variant="T3">T3 · Money / Destructive</Badge>
              <Badge variant="neutral">Neutral</Badge>
              <Badge variant="info">Info</Badge>
              <Badge variant="success">Success</Badge>
              <Badge variant="warning">Warning</Badge>
              <Badge variant="danger">Danger</Badge>
            </div>
          </div>

          <div className="flex items-center gap-4 py-2">
            <h4 className="text-sm font-semibold text-foreground">Avatars & Tooltips:</h4>
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-pointer">
                  <Avatar size="md">
                    <AvatarFallback>AK</AvatarFallback>
                  </Avatar>
                </div>
              </TooltipTrigger>
              <TooltipContent>Abhinav Kumar · Lead Organizer</TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-pointer">
                  <Avatar size="md">
                    <AvatarFallback className="bg-brand text-brand-fg">EF</AvatarFallback>
                  </Avatar>
                </div>
              </TooltipTrigger>
              <TooltipContent>EventFlow Coordinator Agent</TooltipContent>
            </Tooltip>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
            <Card variant="default">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="T0">T0 Audit</Badge>
                  <StatusLabel status="online">Active</StatusLabel>
                </div>
                <CardTitle className="pt-2">Default Card</CardTitle>
                <CardDescription>Clean boundary with standard subtle border and shadow.</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-foreground-secondary">
                Standard card container used for static summaries and secondary drawers.
              </CardContent>
              <CardFooter className="text-xs text-foreground-muted border-t border-border-subtle pt-4">
                Footer meta information
              </CardFooter>
            </Card>

            <Card variant="interactive">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="T1">T1 Guarded</Badge>
                  <StatusLabel status="pending">Evaluating</StatusLabel>
                </div>
                <CardTitle className="pt-2">Interactive Card</CardTitle>
                <CardDescription>Hover and active feedback for clickable event modules.</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-foreground-secondary">
                Highlights on hover with elevated elevation and smooth transform.
              </CardContent>
              <CardFooter className="text-xs text-foreground-muted border-t border-border-subtle pt-4">
                Click to inspect details
              </CardFooter>
            </Card>

            <Card variant="elevated">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="T2">T2 Required</Badge>
                  <StatusLabel status="busy">Awaiting Action</StatusLabel>
                </div>
                <CardTitle className="pt-2">Elevated Card</CardTitle>
                <CardDescription>High contrast card with prominent shadow-card styling.</CardDescription>
              </CardHeader>
              <CardContent className="text-sm text-foreground-secondary">
                Used for primary decision cards and confirmation dialogs.
              </CardContent>
              <CardFooter className="text-xs text-foreground-muted border-t border-border-subtle pt-4">
                Requires authorized principal
              </CardFooter>
            </Card>
          </div>
        </section>

        <Separator />

        {/* Section G: Dialogs, Menus & Accordions */}
        <section id="overlays" className="space-y-6">
          <SectionHeader
            title="G. Dialogs, Menus, Accordions & ScrollArea"
            description="Functional Radix primitives wired to accessible keyboard controls, escape keys, and animated transitions."
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-foreground">Interactive Dialog & Dropdown</h4>
              <div className="flex flex-wrap items-center gap-4">
                {/* Dialog Trigger */}
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="primary">Open Sample Modal</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Confirm Room Reservation</DialogTitle>
                      <DialogDescription>
                        This is an illustrative confirmation dialog. All destructive writes require an authoritative server response.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="py-2 text-sm text-foreground-secondary space-y-2">
                      <div className="flex items-center justify-between py-1 border-b border-border-subtle">
                        <span className="font-medium text-foreground">Venue:</span>
                        <span>Auditorium A</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-border-subtle">
                        <span className="font-medium text-foreground">Date:</span>
                        <span>Nov 28, 2026</span>
                      </div>
                    </div>
                    <DialogFooter>
                      <DialogClose asChild>
                        <Button variant="outline">Cancel</Button>
                      </DialogClose>
                      <Button
                        variant="primary"
                        onClick={() =>
                          addToast({
                            title: "Demo Action Triggered",
                            description: "Modal confirmed successfully in design preview.",
                            variant: "success",
                          })
                        }
                      >
                        Confirm Booking
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                {/* Dropdown Menu Trigger */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" rightIcon={<ChevronDown className="h-4 w-4" />}>
                      Options Menu
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Event Actions</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => addToast({ title: "View details clicked" })}>
                      View Event Details
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => addToast({ title: "Edit room clicked" })}>
                      Edit Room Layout
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      destructive
                      onClick={() =>
                        addToast({
                          title: "Cancel reservation initiated",
                          variant: "danger",
                        })
                      }
                    >
                      Cancel Reservation
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Scroll Area Demo */}
              <div className="pt-2">
                <span className="text-xs font-semibold text-foreground block mb-2">ScrollArea Audit Log</span>
                <ScrollArea className="h-28 rounded-lg border border-border-subtle bg-surface p-3">
                  <div className="space-y-1.5 text-xs text-foreground-secondary">
                    <p className="flex justify-between font-mono"><span>09:12:04</span> <span>Agent started thread</span></p>
                    <p className="flex justify-between font-mono"><span>09:12:08</span> <span>Checked calendar availability</span></p>
                    <p className="flex justify-between font-mono"><span>09:12:15</span> <span>Hold placed on Auditorium A</span></p>
                    <p className="flex justify-between font-mono"><span>09:12:20</span> <span>T2 confirmation card presented</span></p>
                    <p className="flex justify-between font-mono"><span>09:12:30</span> <span>Awaiting human decision</span></p>
                  </div>
                </ScrollArea>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-foreground">Accordion Disclosure</h4>
              <Accordion type="single" collapsible className="w-full">
                <AccordionItem value="item-1">
                  <AccordionTrigger>What is EventFlow's conversation-first model?</AccordionTrigger>
                  <AccordionContent>
                    Instead of navigating isolated admin panels, university organizers and staff converse with an agentic coordinator that autonomously drafts plans, books rooms, and invokes human approvals.
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="item-2">
                  <AccordionTrigger>How are risk tiers enforced?</AccordionTrigger>
                  <AccordionContent>
                    T0 reads proceed automatically. T1 reversible changes are guarded. T2 and T3 decisions require authoritative cryptographic or server-issued approval tokens from designated faculty or officers.
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </div>
          </div>
        </section>

        <Separator />

        {/* Section H: Loading, Feedback & Toasts */}
        <section id="feedback" className="space-y-6">
          <SectionHeader
            title="H. Loading, Alerts & Toast Feedback"
            description="Skeleton loaders for async hydration, inline alerts for contextual guidance, and transient toasts."
          />

          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InlineAlert variant="info" title="University Policy Update">
                All outdoor amphitheater events after 8:00 PM require Dean of Students approval.
              </InlineAlert>
              <InlineAlert variant="warning" title="Budget Threshold Alert">
                Expenses exceeding 50,000 INR automatically trigger Finance Officer review.
              </InlineAlert>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-foreground">Skeleton Placeholder States</h4>
              <div className="space-y-2 max-w-md">
                <Skeleton variant="text" className="w-3/4" />
                <Skeleton variant="text" className="w-full" />
                <Skeleton variant="text" className="w-1/2" />
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-foreground mb-3">Trigger Toasts</h4>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    addToast({
                      title: "Information Toast",
                      description: "Venue schedule synced with central registrar.",
                      variant: "info",
                    })
                  }
                >
                  Info Toast
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    addToast({
                      title: "Success Toast",
                      description: "Volunteer roster exported to CSV.",
                      variant: "success",
                    })
                  }
                >
                  Success Toast
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    addToast({
                      title: "Warning Toast",
                      description: "AV equipment is nearing capacity for Hall 2.",
                      variant: "warning",
                    })
                  }
                >
                  Warning Toast
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    addToast({
                      title: "Destructive Action Blocked",
                      description: "Unauthorized attempt to modify locked budget.",
                      variant: "danger",
                    })
                  }
                >
                  Danger Toast
                </Button>
              </div>
            </div>
          </div>
        </section>

        <Separator />

        {/* Section J: EventFlow Design Preview */}
        <section id="preview" className="space-y-6">
          <SectionHeader
            title="J. EventFlow Conversational Card Preview"
            kicker={<Badge variant="accent">Design Preview · Non-Transactional</Badge>}
            description="Illustrative demonstration of an AI assistant conversational message presenting a pending venue booking confirmation card."
          />

          <div className="mx-auto max-w-3xl rounded-2xl border border-border-subtle bg-surface p-6 shadow-card space-y-6">
            {/* Assistant Message Header */}
            <div className="flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-fg font-display font-bold">
                EF
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-sans font-semibold text-sm text-foreground">
                    EventFlow Assistant
                  </span>
                  <Badge variant="neutral" size="sm">Autonomous Agent</Badge>
                  <span className="text-xs text-foreground-muted">Just now</span>
                </div>
                <p className="text-sm text-foreground-secondary leading-relaxed">
                  I found an available slot for the Hackathon opening ceremony. I have placed a temporary hold on <strong>Auditorium A</strong> and prepared the confirmation request. Please review the booking details below:
                </p>
              </div>
            </div>

            {/* Embedded Actionable UI Card */}
            <div className="ml-0 sm:ml-14 rounded-xl border border-border-strong bg-elevated/40 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="T2">T2 Server Confirmation Required</Badge>
                    <StatusLabel status="pending">Pending Approval</StatusLabel>
                  </div>
                  <h4 className="font-display text-lg font-bold text-foreground">
                    Auditorium A — Main Campus
                  </h4>
                </div>
                <div className="text-right sm:text-right">
                  <span className="text-xs text-foreground-muted block">Slot Hold Expires</span>
                  <span className="text-xs font-mono font-medium text-brand-accent">14m 52s</span>
                </div>
              </div>

              {/* Venue Attributes Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-border-subtle bg-surface p-2.5 space-y-0.5">
                  <span className="text-foreground-muted flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> Date
                  </span>
                  <span className="font-semibold text-foreground">Oct 24, 2026</span>
                </div>
                <div className="rounded-lg border border-border-subtle bg-surface p-2.5 space-y-0.5">
                  <span className="text-foreground-muted flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Time Window
                  </span>
                  <span className="font-semibold text-foreground">09:00 AM – 01:00 PM</span>
                </div>
                <div className="rounded-lg border border-border-subtle bg-surface p-2.5 space-y-0.5">
                  <span className="text-foreground-muted flex items-center gap-1">
                    <Users className="h-3 w-3" /> Capacity
                  </span>
                  <span className="font-semibold text-foreground">450 Seats</span>
                </div>
              </div>

              <div className="rounded-lg bg-surface/80 border border-border-subtle p-3 text-xs text-foreground-secondary flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 text-brand-accent shrink-0 mt-0.5" />
                <span>
                  <strong>Note:</strong> Approving this reservation will notify Campus Facilities and reserve podium audio setup. This action requires an authoritative human approval token.
                </span>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <span className="text-xs text-foreground-muted">
                  Design preview only · Not connected to live booking engine
                </span>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 sm:flex-none"
                    onClick={() =>
                      addToast({
                        title: "Slot Hold Released",
                        description: "Auditorium A hold has been dismissed.",
                        variant: "warning",
                      })
                    }
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    className="flex-1 sm:flex-none"
                    onClick={() =>
                      addToast({
                        title: "Authoritative Confirmation Requested",
                        description: "Preview action logged. Real confirmation triggers in Prompt 36.",
                        variant: "success",
                      })
                    }
                  >
                    Confirm Booking
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Empty State Showcase */}
        <section className="space-y-4">
          <h3 className="font-display text-lg font-semibold text-foreground">
            Empty State Demonstration
          </h3>
          <EmptyState
            icon={<Calendar className="h-7 w-7 text-brand" />}
            title="No Scheduled Events Found"
            description="Start a new conversation with the AI event coordinator to draft a schedule, check venue availability, or import attendees."
            action={
              <Button
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() =>
                  addToast({
                    title: "Draft Event Clicked",
                    description: "Conversation thread initialization will start in Prompt 30.",
                    variant: "info",
                  })
                }
              >
                Plan New Event
              </Button>
            }
          />
        </section>

        {/* Generative UI Cards Showcase (Prompt 35) */}
        <section className="space-y-6 pt-10 border-t border-border-subtle" data-testid="generative-ui-showcase">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-brand font-semibold">
                Prompt 35 Delivery
              </span>
              <h3 className="font-display text-xl font-bold text-foreground mt-0.5">
                Generative UI Card System
              </h3>
              <p className="text-xs text-foreground-muted mt-1 max-w-xl">
                Server-driven interactive polymorphic cards rendered directly inside conversation turns.
              </p>
            </div>
            <div className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-elevated border border-border-subtle text-foreground-muted select-none shrink-0 self-start sm:self-auto">
              Design preview — sample data
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Card 1: Option Comparison Card */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                1. OPTION_COMPARISON_CARD
              </h4>
              <OptionComparisonCard
                payload={{
                  cardType: "OPTION_COMPARISON_CARD",
                  title: "Venue Comparison: Student Union vs. Grand Auditorium",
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
                      highlights: ["Dual 4K Projectors", "Live Streaming", "Tier 2 Compliant"],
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
                }}
              />
            </div>

            {/* Card 2: Budget Table Card */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                2. BUDGET_TABLE_CARD (Integer Paise Precision)
              </h4>
              <BudgetTableCard
                payload={{
                  cardType: "BUDGET_TABLE_CARD",
                  budgetId: "bgt-hackathon-2025",
                  eventTitle: "Annual Spring Hackathon 2025",
                  currency: "INR",
                  allocatedPaise: "25000000",
                  spentPaise: "14000000",
                  remainingPaise: "11000000",
                  status: "APPROVED",
                  categories: [
                    { name: "Venue & AV Rental", allocatedPaise: "10000000", spentPaise: "8500000", remainingPaise: "1500000" },
                    { name: "Catering & Refreshments", allocatedPaise: "8000000", spentPaise: "4500000", remainingPaise: "3500000" },
                    { name: "Prizes & Merch", allocatedPaise: "5000000", spentPaise: "1000000", remainingPaise: "4000000" },
                    { name: "Hardware Kits", allocatedPaise: "2000000", spentPaise: "0", remainingPaise: "2000000" },
                  ],
                }}
              />
            </div>

            {/* Card 3: Ticket QR Card */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                3. TICKET_QR_CARD
              </h4>
              <TicketQrCard
                payload={{
                  cardType: "TICKET_QR_CARD",
                  ticketId: "tkt-9021",
                  ticketCode: "EF-TKT-9021",
                  eventTitle: "Annual Spring Hackathon 2025",
                  attendeeName: "Alex Rivera",
                  eventDate: new Date(Date.now() + 86400000 * 5).toISOString(),
                  venue: "Engineering Atrium · Grand Hall",
                  status: "ACTIVE",
                  checkInInstructions: "Show this admission code at the registration desk upon entrance.",
                }}
              />
            </div>

            {/* Card 4: Approval Decision Card */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                4. APPROVAL_DECISION_CARD
              </h4>
              <ApprovalDecisionCard
                payload={{
                  cardType: "APPROVAL_DECISION_CARD",
                  requestId: "req-appr-441",
                  requestTitle: "Dean Budget Allocation Revision",
                  eventTitle: "Annual Spring Hackathon 2025",
                  amountPaise: "7500000",
                  assignedApprover: "Dean Foster",
                  requestingMembership: "Hackathon Organizing Committee",
                  status: "PENDING",
                  policyStep: "Tier 2 Executive Financial Review",
                  submittedAt: new Date().toISOString(),
                  remarks: "Additional allocation requested to support 50 additional out-of-state participants.",
                }}
              />
            </div>

            {/* Card 5: Confirmation Card (Prompt 36 Full Production Component) */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                5. CONFIRMATION_CARD (Prompt 36 Production Component)
              </h4>
              <ConfirmationCard
                isSimulatedDemo={true}
                payload={{
                  cardType: "CONFIRMATION_CARD",
                  confirmationToken: "tok_sample_9841",
                  riskTier: "T2",
                  actionName: "Confirm Grand Hall B Reservation",
                  targetEntity: "Grand Hall B (Student Center)",
                  summary: {
                    "Event Name": "Spring Tech Symposium 2025",
                    "Requested Date": "October 24, 2025",
                    "Committed Amount": "₹1,25,000.00",
                    "Expected Attendance": "450 attendees",
                  },
                  expiresAt: new Date(Date.now() + 14 * 60 * 1000).toISOString(),
                  status: "PENDING",
                  consequences: [
                    "Submits an authoritative booking reservation to the university facilities registrar.",
                    "Deducts ₹1,25,000 from the sanctioned departmental symposium budget.",
                  ],
                }}
              />
            </div>

            {/* Card 6: Leaderboard Card */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                6. LEADERBOARD_CARD
              </h4>
              <LeaderboardCard
                payload={{
                  cardType: "LEADERBOARD_CARD",
                  eventTitle: "Annual Spring Hackathon 2025 Standings",
                  roundName: "Grand Finale",
                  isPublished: true,
                  entries: [
                    { rank: 1, teamName: "Team Nova", score: "98.4", track: "AI for Sustainability" },
                    { rank: 2, teamName: "CyberPulse", score: "96.1", track: "Security & Privacy" },
                    { rank: 3, teamName: "EventFlow Sync", score: "94.8", track: "Campus Operations" },
                    { rank: 4, teamName: "DataWeavers", score: "91.2", track: "EdTech" },
                  ],
                }}
              />
            </div>

            {/* Card 7: Safe Fallback for Unsupported/Malformed Payloads */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                7. MALFORMED / UNSUPPORTED FALLBACK
              </h4>
              <GenerativeCardFallback
                cardType="LEGACY_UNRECOGNIZED_CARD"
                error="Schema validation failed: missing required entity identifier"
              />
            </div>
          </div>
        </section>

        {/* Prompt 36: ConfirmationCard Lifecycle & T2/T3 Security Gallery */}
        <section className="space-y-6 pt-10 border-t border-border-subtle" data-testid="confirmation-card-gallery">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-brand font-semibold">
                Prompt 36 Delivery
              </span>
              <h3 className="font-display text-xl font-bold text-foreground mt-0.5">
                ConfirmationCard Security &amp; Lifecycle Gallery
              </h3>
              <p className="text-xs text-foreground-muted mt-1 max-w-xl">
                Cryptographic server-issued confirmation tokens, T2/T3 risk tiers, real-time countdown, single-use idempotency, and authoritative outcome states.
              </p>
            </div>
            <div className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-elevated border border-border-subtle text-foreground-muted select-none shrink-0 self-start sm:self-auto">
              Interactive local simulations
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* T3 High-Impact Pending State */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                T3 High-Impact Action (Pending Approval)
              </h4>
              <ConfirmationCard
                isSimulatedDemo={true}
                payload={{
                  cardType: "CONFIRMATION_CARD",
                  confirmationToken: "tok_t3_disburse_8841",
                  riskTier: "T3",
                  actionName: "Disburse High-Value Guest Honorarium",
                  targetEntity: "Dr. Evelyn Wright (Keynote Speaker)",
                  summary: {
                    "Recipient": "Dr. Evelyn Wright",
                    "Disbursement Amount": "₹1,00,000.00",
                    "Funding Account": "Dean's Discretionary Event Fund",
                    "Payment Mode": "Direct Bank RTGS Transfer",
                  },
                  expiresAt: new Date(Date.now() + 11 * 60 * 1000).toISOString(),
                  status: "PENDING",
                  requiresApprovalFromRole: "Dean of Academic Affairs",
                  consequences: [
                    "Initiates irreversible university financial disbursement of ₹1,00,000.",
                    "Generates compliant audit log record for university comptroller.",
                  ],
                }}
              />
            </div>

            {/* Near Expiry State (< 60 seconds) */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                Near Expiry Warning (&lt; 60s Countdown)
              </h4>
              <ConfirmationCard
                isSimulatedDemo={true}
                payload={{
                  cardType: "CONFIRMATION_CARD",
                  confirmationToken: "tok_near_expiry_221",
                  riskTier: "T2",
                  actionName: "Release Audio-Visual Lock",
                  targetEntity: "North Hall Sound Engineering Rack",
                  summary: {
                    "Equipment": "Dual 4K Projector + 32ch Mixer",
                    "Lock Duration": "24 Hours",
                  },
                  expiresAt: new Date(Date.now() + 45 * 1000).toISOString(),
                  status: "PENDING",
                  consequences: [
                    "Locks AV equipment and notifies facilities engineering staff.",
                  ],
                }}
              />
            </div>

            {/* Confirmed State */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                Authoritative State: Confirmed
              </h4>
              <ConfirmationCard
                isSimulatedDemo={true}
                payload={{
                  cardType: "CONFIRMATION_CARD",
                  confirmationToken: "tok_confirmed_992",
                  riskTier: "T2",
                  actionName: "Reserve Grand Hall B",
                  targetEntity: "Grand Hall B (North Campus)",
                  summary: {
                    "Event Name": "Spring Tech Symposium 2025",
                    "Status": "Authoritatively Scheduled",
                    "Committed Amount": "₹1,25,000.00",
                  },
                  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
                  status: "CONFIRMED",
                }}
              />
            </div>

            {/* Expired State */}
            <div>
              <h4 className="text-xs font-mono uppercase tracking-wider text-foreground-muted mb-2 font-semibold">
                Authoritative State: Expired
              </h4>
              <ConfirmationCard
                isSimulatedDemo={true}
                payload={{
                  cardType: "CONFIRMATION_CARD",
                  confirmationToken: "tok_expired_551",
                  riskTier: "T2",
                  actionName: "Confirm Catering Menu Order",
                  targetEntity: "Student Union Dining Services",
                  summary: {
                    "Dietary Count": "120 Special Meals",
                    "Deadline Passed": "15-Minute Window Lapsed",
                  },
                  expiresAt: new Date(Date.now() - 60 * 1000).toISOString(),
                  status: "EXPIRED",
                }}
              />
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-20 border-t border-border-subtle bg-surface py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-foreground-muted">
          <p>© 2026 EventFlow. Autonomous Event Operations Platform.</p>
          <div className="flex items-center gap-4">
            <span>WCAG 2.2 AA Compliant</span>
            <span>·</span>
            <span>Semantic Tokens Only</span>
            <span>·</span>
            <span>Prompt 28 Delivery</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
