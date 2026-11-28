"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  X,
  Terminal,
  Clock,
  Cpu,
  Layers,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  AlertCircle,
  Sparkles,
  Coins,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RefreshCw,
  FileCode2,
} from "lucide-react";
import {
  runInspectorClient,
  type RunInspectorResponse,
  type RunInspectorRun,
} from "../../lib/run-inspector/client";
import { useAuth } from "../../contexts/AuthContext";
import { Badge } from "../ui/badge";
import { Skeleton } from "../ui/skeleton";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

export interface RunInspectorDrawerProps {
  conversationId: string | null;
  messageId: string | null;
  messageSnippet?: string;
  isOpen: boolean;
  onClose: () => void;
}

function formatLatency(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "Unavailable";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function getStatusBadge(status: string) {
  switch (status.toUpperCase()) {
    case "COMPLETED":
    case "SUCCESS":
      return (
        <Badge variant="success" size="sm" className="gap-1 font-mono uppercase">
          <CheckCircle2 className="h-3 w-3" />
          <span>{status}</span>
        </Badge>
      );
    case "WAITING_CONFIRMATION":
    case "AWAITING_CONFIRMATION":
    case "PENDING":
      return (
        <Badge variant="warning" size="sm" className="gap-1 font-mono uppercase">
          <Clock className="h-3 w-3" />
          <span>{status}</span>
        </Badge>
      );
    case "FAILED":
    case "ERROR":
      return (
        <Badge variant="danger" size="sm" className="gap-1 font-mono uppercase">
          <XCircle className="h-3 w-3" />
          <span>{status}</span>
        </Badge>
      );
    case "RUNNING":
    case "IN_PROGRESS":
      return (
        <Badge variant="info" size="sm" className="gap-1 font-mono uppercase">
          <RefreshCw className="h-3 w-3 animate-spin" />
          <span>{status}</span>
        </Badge>
      );
    default:
      return (
        <Badge variant="neutral" size="sm" className="gap-1 font-mono uppercase">
          <HelpCircle className="h-3 w-3" />
          <span>{status}</span>
        </Badge>
      );
  }
}

function getTierBadge(tier: string) {
  switch (tier.toUpperCase()) {
    case "T0":
      return <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-elevated text-foreground-muted border border-border-subtle">T0 Read</span>;
    case "T1":
      return <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-brand/10 text-brand border border-brand/20">T1 Write</span>;
    case "T2":
      return <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-status-warning-subtle text-status-warning border border-status-warning/30">T2 Commit</span>;
    case "T3":
      return <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-status-danger-subtle text-status-danger border border-status-danger/30">T3 Critical</span>;
    default:
      return <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-foreground-muted">{tier}</span>;
  }
}

export function RunInspectorDrawer({
  conversationId,
  messageId,
  messageSnippet,
  isOpen,
  onClose,
}: RunInspectorDrawerProps) {
  const { token } = useAuth();

  const [data, setData] = useState<RunInspectorResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRunIndex, setSelectedRunIndex] = useState(0);

  const [expandedToolIds, setExpandedToolIds] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const drawerRef = useRef<HTMLDivElement | null>(null);

  // Fetch run inspection data whenever drawer opens with valid IDs
  const loadInspection = useCallback(async () => {
    if (!conversationId || !messageId || !isOpen) return;

    setIsLoading(true);
    setError(null);
    try {
      const response = await runInspectorClient.getRunInspection(conversationId, messageId, {
        bearerToken: token || undefined,
      });
      setData(response);
      setSelectedRunIndex(0);
      // Automatically expand first tool execution if available
      const firstToolId = response.runs[0]?.toolExecutions?.[0]?.id;
      if (firstToolId) {
        setExpandedToolIds(new Set([firstToolId]));
      } else {
        setExpandedToolIds(new Set());
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load agent run inspection data.");
    } finally {
      setIsLoading(false);
    }
  }, [conversationId, messageId, isOpen, token]);

  useEffect(() => {
    if (isOpen) {
      void loadInspection();
    } else {
      setData(null);
      setError(null);
    }
  }, [isOpen, loadInspection]);

  // Keyboard escape listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Lock body scroll
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const toggleToolExpanded = (id: string) => {
    setExpandedToolIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyJson = async (key: string, content: unknown) => {
    try {
      const formatted = JSON.stringify(content, null, 2);
      await navigator.clipboard.writeText(formatted);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback
    }
  };

  if (!isOpen) return null;

  const currentRun: RunInspectorRun | undefined = data?.runs?.[selectedRunIndex];

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Run Inspector panel"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container */}
      <div
        ref={drawerRef}
        className="fixed inset-y-0 right-0 z-50 flex w-full sm:w-[480px] lg:w-[540px] flex-col bg-card border-l border-border-subtle shadow-card duration-base ease-out-expo animate-in slide-in-from-right"
      >
        {/* Drawer Header */}
        <header className="flex items-center justify-between px-5 h-16 border-b border-border-subtle bg-surface/80 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand border border-brand/20 shrink-0">
              <Terminal className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-base text-foreground tracking-tight truncate">
                  Run Inspector
                </h2>
                {currentRun && getStatusBadge(currentRun.status)}
              </div>
              <p className="text-[11px] font-mono text-foreground-muted truncate">
                {messageId ? `Message ${messageId.slice(0, 8)}...` : "Execution Observability"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={loadInspection}
              disabled={isLoading}
              className="h-8 w-8 p-0 text-foreground-muted hover:text-foreground"
              aria-label="Refresh run inspection"
            >
              <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-8 w-8 p-0 text-foreground-muted hover:text-foreground"
              aria-label="Close run inspector"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </header>

        {/* Selected Message Preview Strip (if available) */}
        {messageSnippet && (
          <div className="px-5 py-2.5 bg-elevated/40 border-b border-border-subtle/50 text-xs text-foreground-muted flex items-center gap-2 shrink-0">
            <span className="font-sans font-medium text-foreground">Turn query:</span>
            <span className="italic truncate">&quot;{messageSnippet}&quot;</span>
          </div>
        )}

        {/* Multi-Run Selector (if turn had multiple attempts or retries) */}
        {data && data.runs.length > 1 && (
          <div className="flex items-center gap-1.5 px-5 py-2 bg-surface/50 border-b border-border-subtle shrink-0">
            <span className="text-[11px] font-sans font-medium text-foreground-muted mr-1">
              Attempts:
            </span>
            {data.runs.map((r, idx) => (
              <button
                key={r.id}
                onClick={() => setSelectedRunIndex(idx)}
                className={cn(
                  "px-2.5 py-1 rounded text-xs font-mono transition-colors",
                  selectedRunIndex === idx
                    ? "bg-brand text-brand-fg font-semibold shadow-xs"
                    : "bg-elevated text-foreground-muted hover:text-foreground hover:bg-elevated/80",
                )}
              >
                #{idx + 1} ({r.status})
              </button>
            ))}
          </div>
        )}

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6 scrollbar-thin">
          {/* Loading Skeleton */}
          {isLoading && (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-32 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          )}

          {/* Error State */}
          {!isLoading && error && (
            <div className="p-4 rounded-xl bg-status-danger-subtle border border-status-danger/20 text-status-danger space-y-2">
              <div className="flex items-center gap-2 font-display font-semibold text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Unable to load run inspection</span>
              </div>
              <p className="text-xs text-foreground-muted leading-relaxed font-sans">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={loadInspection}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                className="mt-1"
              >
                Retry
              </Button>
            </div>
          )}

          {/* Empty State: Message has no associated run */}
          {!isLoading && !error && data && data.runs.length === 0 && (
            <div className="py-12 text-center select-none space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-elevated border border-border-subtle text-foreground-muted mx-auto">
                <FileCode2 className="h-6 w-6 text-foreground-muted" />
              </div>
              <h3 className="font-display font-semibold text-sm text-foreground">
                No autonomous run recorded
              </h3>
              <p className="text-xs text-foreground-muted max-w-xs mx-auto leading-relaxed">
                This message was handled directly without initiating an AgentRun or executing specialist tools.
              </p>
            </div>
          )}

          {/* Main Content: Current Run Details */}
          {!isLoading && !error && currentRun && (
            <>
              {/* SECTION 1: EXECUTION OVERVIEW */}
              <section aria-labelledby="heading-overview" className="space-y-3">
                <h3
                  id="heading-overview"
                  className="text-xs font-display font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5"
                >
                  <Cpu className="h-3.5 w-3.5 text-brand" />
                  <span>Execution Overview</span>
                </h3>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-3 rounded-xl bg-surface border border-border-subtle space-y-1">
                    <span className="text-[11px] font-sans text-foreground-muted flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Total Latency
                    </span>
                    <div className="font-mono text-sm font-semibold text-foreground">
                      {formatLatency(currentRun.timing.durationMs)}
                    </div>
                    {currentRun.timing.confirmationWaitingMs ? (
                      <span className="text-[10px] font-mono text-status-warning block">
                        Waiting: {formatLatency(currentRun.timing.confirmationWaitingMs)}
                      </span>
                    ) : null}
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border-subtle space-y-1">
                    <span className="text-[11px] font-sans text-foreground-muted flex items-center gap-1">
                      <Cpu className="h-3 w-3" /> Model
                    </span>
                    <div className="font-mono text-sm font-semibold text-foreground truncate" title={currentRun.modelName}>
                      {currentRun.modelName}
                    </div>
                    <span className="text-[10px] font-mono text-foreground-muted block truncate">
                      Provider: {currentRun.provider ? currentRun.provider.toUpperCase() : "Unavailable / Unknown"}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border-subtle space-y-1">
                    <span className="text-[11px] font-sans text-foreground-muted flex items-center gap-1">
                      <Layers className="h-3 w-3" /> Specialist
                    </span>
                    <div className="font-mono text-sm font-semibold text-foreground truncate">
                      {currentRun.specialists.join(", ") || "General Planner"}
                    </div>
                    <span className="text-[10px] font-sans text-foreground-muted block">
                      Intent classification
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border-subtle space-y-1">
                    <span className="text-[11px] font-sans text-foreground-muted flex items-center gap-1">
                      <ShieldAlert className="h-3 w-3" /> Tools Run
                    </span>
                    <div className="font-mono text-sm font-semibold text-foreground">
                      {currentRun.toolExecutions.length}
                    </div>
                    <span className="text-[10px] font-sans text-foreground-muted block">
                      {currentRun.confirmations.length > 0 ? "With human pause" : "Autonomous execution"}
                    </span>
                  </div>
                </div>
              </section>

              {/* SECTION 2: TOKEN USAGE & BUDGET */}
              <section aria-labelledby="heading-usage" className="space-y-3">
                <h3
                  id="heading-usage"
                  className="text-xs font-display font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5"
                >
                  <Coins className="h-3.5 w-3.5 text-brand" />
                  <span>Token Metrics & Quota</span>
                </h3>

                <div className="p-3.5 rounded-xl bg-surface border border-border-subtle space-y-2.5">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-sans text-foreground-muted uppercase">Prompt</span>
                      <div className="font-mono text-xs font-semibold text-foreground">
                        {currentRun.usage.promptTokens ?? "—"}
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-sans text-foreground-muted uppercase">Completion</span>
                      <div className="font-mono text-xs font-semibold text-foreground">
                        {currentRun.usage.completionTokens ?? "—"}
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <span className="text-[10px] font-sans text-foreground-muted uppercase">Total Tokens</span>
                      <div className="font-mono text-xs font-bold text-brand">
                        {currentRun.usage.totalTokens ?? "—"}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-[11px]">
                    <span className="text-foreground-muted">Estimated API Cost:</span>
                    <span className="font-mono font-medium text-foreground">
                      {currentRun.provider === "ollama"
                        ? "Local inference ($0.00)"
                        : currentRun.usage.estimatedCost !== null
                          ? `$${currentRun.usage.estimatedCost.toFixed(4)}`
                          : "Unavailable / Not billed"}
                    </span>
                  </div>
                </div>
              </section>

              {/* SECTION 3: AGENT PLAN & EXECUTION TIMELINE */}
              {currentRun.plan && currentRun.plan.steps.length > 0 && (
                <section aria-labelledby="heading-plan" className="space-y-3">
                  <h3
                    id="heading-plan"
                    className="text-xs font-display font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-brand" />
                    <span>Agent Plan Timeline</span>
                  </h3>

                  <div className="space-y-2">
                    {currentRun.plan.steps.map((st) => (
                      <div
                        key={st.id}
                        className="p-3 rounded-xl bg-surface border border-border-subtle flex items-start gap-3"
                      >
                        <span className="flex h-5 w-5 rounded-full bg-elevated border border-border-subtle items-center justify-center text-[10px] font-mono font-bold text-foreground shrink-0 mt-0.5">
                          {st.stepNumber}
                        </span>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-sans text-xs font-semibold text-foreground truncate">
                              {st.description}
                            </span>
                            {getStatusBadge(st.status)}
                          </div>
                          <span className="text-[10px] font-mono text-foreground-muted block">
                            Type: {st.actionType}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* SECTION 4: TOOL EXECUTIONS & SANITIZED JSON */}
              <section aria-labelledby="heading-tools" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3
                    id="heading-tools"
                    className="text-xs font-display font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5"
                  >
                    <Terminal className="h-3.5 w-3.5 text-brand" />
                    <span>Tool Execution Logs ({currentRun.toolExecutions.length})</span>
                  </h3>
                </div>

                {currentRun.toolExecutions.length === 0 ? (
                  <div className="p-4 rounded-xl bg-surface/50 border border-border-subtle text-xs text-foreground-muted text-center font-sans">
                    No domain tools were invoked during this turn.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {currentRun.toolExecutions.map((tool) => {
                      const isExpanded = expandedToolIds.has(tool.id);
                      return (
                        <div
                          key={tool.id}
                          className="rounded-xl border border-border-subtle bg-surface overflow-hidden transition-all shadow-xs"
                        >
                          {/* Accordion Header */}
                          <button
                            type="button"
                            onClick={() => toggleToolExpanded(tool.id)}
                            className="w-full flex items-center justify-between px-3.5 py-3 text-left hover:bg-elevated/40 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-foreground-muted shrink-0" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-foreground-muted shrink-0" />
                              )}
                              <span className="font-mono text-xs font-bold text-foreground truncate">
                                {tool.name}
                              </span>
                              {getTierBadge(tool.riskTier)}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[10px] font-mono text-foreground-muted">
                                {formatLatency(tool.durationMs)}
                              </span>
                              {getStatusBadge(tool.status)}
                            </div>
                          </button>

                          {/* Accordion Body: Sanitized Input & Output */}
                          {isExpanded && (
                            <div className="px-3.5 pb-3.5 pt-1 border-t border-border-subtle space-y-3 bg-surface/30">
                              {/* Sanitized Tool Input */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-sans font-semibold text-foreground-muted uppercase tracking-wider">
                                    Sanitized Parameters (Input)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyJson(`input-${tool.id}`, tool.input)}
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-foreground-muted hover:text-foreground transition-colors"
                                  >
                                    {copiedKey === `input-${tool.id}` ? (
                                      <>
                                        <Check className="h-3 w-3 text-status-success" />
                                        <span className="text-status-success">Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <pre className="text-[11px] font-mono p-2.5 bg-canvas rounded-lg border border-border-subtle/80 overflow-x-auto whitespace-pre leading-relaxed max-h-48 text-foreground select-text">
                                  {tool.input ? JSON.stringify(tool.input, null, 2) : "null"}
                                </pre>
                              </div>

                              {/* Sanitized Tool Output */}
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-sans font-semibold text-foreground-muted uppercase tracking-wider">
                                    Sanitized Observation (Output)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyJson(`output-${tool.id}`, tool.output)}
                                    className="inline-flex items-center gap-1 text-[10px] font-mono text-foreground-muted hover:text-foreground transition-colors"
                                  >
                                    {copiedKey === `output-${tool.id}` ? (
                                      <>
                                        <Check className="h-3 w-3 text-status-success" />
                                        <span className="text-status-success">Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3 w-3" />
                                        <span>Copy</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <pre className="text-[11px] font-mono p-2.5 bg-canvas rounded-lg border border-border-subtle/80 overflow-x-auto whitespace-pre leading-relaxed max-h-48 text-foreground select-text">
                                  {tool.output ? JSON.stringify(tool.output, null, 2) : "null"}
                                </pre>
                              </div>

                              {/* Error details if failed */}
                              {tool.errorCode && (
                                <div className="text-[11px] font-mono text-status-danger bg-status-danger-subtle p-2 rounded border border-status-danger/20">
                                  Error: {tool.errorCode}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* SECTION 5: CONFIRMATION AUDIT (If any confirmations occurred) */}
              {currentRun.confirmations.length > 0 && (
                <section aria-labelledby="heading-confirmations" className="space-y-3">
                  <h3
                    id="heading-confirmations"
                    className="text-xs font-display font-bold uppercase tracking-wider text-foreground-muted flex items-center gap-1.5"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-status-warning" />
                    <span>Human Confirmation Checkpoints</span>
                  </h3>

                  <div className="space-y-2">
                    {currentRun.confirmations.map((conf) => (
                      <div
                        key={conf.id}
                        className="p-3 rounded-xl bg-surface border border-border-subtle flex items-center justify-between text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-foreground">{conf.toolName}</span>
                            {getTierBadge(conf.riskTier)}
                          </div>
                          <span className="text-[10px] font-mono text-foreground-muted block">
                            Created: {new Date(conf.createdAt).toLocaleTimeString()}
                          </span>
                        </div>
                        {getStatusBadge(conf.status)}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* SECTION 6: ERRORS & LIMITATIONS */}
              {currentRun.errorMessage && (
                <section aria-labelledby="heading-errors" className="space-y-2">
                  <h3
                    id="heading-errors"
                    className="text-xs font-display font-bold uppercase tracking-wider text-status-danger flex items-center gap-1.5"
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                    <span>Run Error Classification</span>
                  </h3>
                  <div className="p-3 rounded-xl bg-status-danger-subtle border border-status-danger/20 text-xs font-mono text-status-danger">
                    {currentRun.errorMessage}
                  </div>
                </section>
              )}

              {/* Privacy Footer Notice */}
              <div className="pt-4 border-t border-border-subtle text-[11px] font-sans text-foreground-muted leading-relaxed">
                <span className="font-semibold text-foreground">Audit Notice:</span> All credentials, raw confirmation tokens, and authorization headers are sanitized on the server before inspection. Inspection access is recorded in immutable audit logs.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
