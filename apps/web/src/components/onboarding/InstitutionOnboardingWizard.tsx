"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, CheckCircle2, Mail, Search, ShieldCheck, Users } from "lucide-react";
import { PublicLayout } from "../public/PublicLayout";
import { useAuth } from "../../hooks/useAuth";
import { authClient } from "../../lib/auth/client";
import { institutionClient, type InstitutionOverview } from "../../lib/institution/client";
import { roleAccessClient, type RoleAccessInstitutionSummary } from "../../lib/auth/role-access-client";
import { institutionApplicationClient, type InstitutionApplicationSummary } from "../../lib/institution/application-client";

const initialForm = {
  officialName: "",
  slug: "",
  website: "",
  contactEmail: "",
  claimedDomain: "",
  country: "",
  region: "",
  city: "",
  address: "",
  timezone: "Asia/Kolkata",
  applicantTitle: "",
  authorityExplanation: "",
};

const INSTITUTION_TYPES = [
  "University",
  "Autonomous College",
  "Institute of Technology",
  "Engineering & Management College",
  "Research Institute",
];

function resolveInitialStep(stage?: string): number {
  switch (stage) {
    case "details":
      return 1;
    case "verification":
      return 2;
    case "review":
      return 3;
    default:
      return 0;
  }
}

function resolveInitialSetupPhase(stage?: string): "org" | "team" | "review" {
  switch (stage) {
    case "team":
      return "team";
    case "complete":
    case "workspace":
      return "review";
    default:
      return "org";
  }
}

export function InstitutionOnboardingWizard({ initialStage }: { initialStage?: string }) {
  const router = useRouter();
  const { status, user, refreshSession } = useAuth();
  const [form, setForm] = useState(initialForm);
  const [institutionType, setInstitutionType] = useState("University");
  const [step, setStep] = useState(() => resolveInitialStep(initialStage));
  const formRef = useRef<HTMLFormElement>(null);
  const [applications, setApplications] = useState<InstitutionApplicationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [developmentCode, setDevelopmentCode] = useState<string | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [draftDirty, setDraftDirty] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string | null>(null);
  const draftVersion = useRef(0);
  const draftSaveQueue = useRef<Promise<unknown>>(Promise.resolve());

  // Live duplicate search state (Step 0)
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryResults, setDirectoryResults] = useState<RoleAccessInstitutionSummary[] | null>(null);
  const [searchingDirectory, setSearchingDirectory] = useState(false);

  // Post-provisioning workspace setup state (Steps 5-7 when PROVISIONED)
  const [overview, setOverview] = useState<InstitutionOverview | null>(null);
  const [setupPhase, setSetupPhase] = useState<"org" | "team" | "review">(() =>
    resolveInitialSetupPhase(initialStage),
  );
  const [setupNotice, setSetupNotice] = useState<string | null>(null);
  const [campusInput, setCampusInput] = useState({ name: "", code: "", city: "" });
  const [departmentInput, setDepartmentInput] = useState({ name: "", code: "" });
  const [clubInput, setClubInput] = useState({ name: "", slug: "" });
  const [inviteInput, setInviteInput] = useState({ email: "", roleCode: "ORGANIZER" });
  const [inviteTokenResult, setInviteTokenResult] = useState<{ email: string; token: string } | null>(null);

  useEffect(() => {
    if (status !== "authenticated") {
      setLoading(false);
      return;
    }
    Promise.all([institutionApplicationClient.mine(), institutionApplicationClient.draft()])
      .then(([result, saved]) => {
        setApplications(result.applications);
        const provisioned = result.applications.find((item) => item.status === "PROVISIONED");
        if (provisioned?.provisionedUniversityId) {
          void loadProvisionedOverview(provisioned.provisionedUniversityId);
        }
        if (saved.draft?.content && result.applications.every((item) => item.status === "REJECTED")) {
          const { onboardingStep, institutionType: savedType, ...savedForm } = saved.draft.content;
          if (savedType) setInstitutionType(savedType);
          setForm({ ...initialForm, ...savedForm });
          if (!initialStage) {
            setStep(Math.min(3, Math.max(0, Number(onboardingStep) || 0)));
          }
          setDraftStatus("Draft restored from your account.");
        }
      })
      .catch((cause) => setError(cause.message))
      .finally(() => {
        setLoading(false);
        setDraftReady(true);
      });
  }, [status, initialStage]);

  async function loadProvisionedOverview(universityId: string) {
    try {
      await authClient.switchUniversity(universityId);
      await refreshSession();
      const data = await institutionClient.getOverview();
      setOverview(data);
    } catch {
      // Fallback: user may enter /select-university or /institution directly
    }
  }

  useEffect(() => {
    if (
      !draftReady ||
      !draftDirty ||
      status !== "authenticated" ||
      (applications.some((item) => item.status !== "REJECTED") && !editing)
    ) {
      return;
    }
    const timeout = window.setTimeout(() => {
      const version = draftVersion.current;
      const snapshot = { ...form, institutionType, onboardingStep: String(step) };
      draftSaveQueue.current = draftSaveQueue.current
        .catch(() => undefined)
        .then(() => institutionApplicationClient.saveDraft(snapshot))
        .then(() => {
          if (draftVersion.current === version) {
            setDraftStatus("Draft saved to your account.");
            setDraftDirty(false);
          }
        })
        .catch((cause) => {
          if (draftVersion.current === version) {
            setDraftStatus(`Draft could not be saved: ${cause.message}`);
          }
        });
    }, 1200);
    return () => window.clearTimeout(timeout);
  }, [form, institutionType, step, draftReady, draftDirty, status, applications, editing]);

  function moveStep(nextStep: number) {
    if (nextStep > step && !formRef.current?.reportValidity()) return;
    setStep(nextStep);
    draftVersion.current++;
    setDraftDirty(true);
    setDraftStatus("Saving your draft…");
  }

  async function handleSaveAndExit() {
    setPending(true);
    setError(null);
    try {
      await draftSaveQueue.current.catch(() => undefined);
      await institutionApplicationClient.saveDraft({
        ...form,
        institutionType,
        onboardingStep: String(step),
      });
      setDraftDirty(false);
      setDraftStatus("Draft saved to your account.");
      router.push("/management");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save draft before exiting.");
    } finally {
      setPending(false);
    }
  }

  async function act(work: () => Promise<void>) {
    setPending(true);
    setError(null);
    setSetupNotice(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleDirectorySearch() {
    setSearchingDirectory(true);
    setError(null);
    try {
      const res = await roleAccessClient.searchInstitutions({ q: directoryQuery.trim() || undefined, limit: 15 });
      setDirectoryResults(res.universities);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to search directory.");
    } finally {
      setSearchingDirectory(false);
    }
  }

  const current = applications.find((application) => application.status !== "REJECTED");
  const fieldClass =
    "mt-1 w-full rounded-[4px] border border-[#D8D8D8] bg-white px-3 py-2.5 text-sm text-[#181818] focus-visible:outline-2 focus-visible:outline-black";
  const fields: Array<{ key: keyof typeof initialForm; label: string; required?: boolean; type?: string }> = [
    { key: "officialName", label: "Official institution name", required: true },
    { key: "slug", label: "Proposed workspace address", required: true },
    { key: "website", label: "Official website", required: true, type: "url" },
    { key: "claimedDomain", label: "Official email domain", required: true },
    { key: "contactEmail", label: "Institutional contact email", required: true, type: "email" },
    { key: "country", label: "Country", required: true },
    { key: "region", label: "State or region" },
    { key: "city", label: "City" },
    { key: "address", label: "Postal address" },
    { key: "timezone", label: "Time zone", required: true },
  ];

  return (
    <PublicLayout>
      <main className="min-h-screen bg-[#F5F5F5] px-4 py-10 text-[#181818] sm:py-14">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link href="/management" className="text-xs font-medium uppercase tracking-[0.08em] text-[#555555] hover:text-black hover:underline">
              ← Management Portal
            </Link>
            <Link href="/for-institutions" className="text-xs font-medium uppercase tracking-[0.08em] text-[#555555] hover:text-black hover:underline">
              EventFlow for Institutions
            </Link>
          </div>

          <div className="mt-6 max-w-3xl">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
              Institution onboarding
            </p>
            <h1 className="mt-2 text-3xl font-light tracking-[-0.03em] text-black sm:text-4xl">
              Set up an institution
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#555555]">
              Start with your personal account, describe the institution, then submit evidence for
              platform review. A workspace and administrator access are granted only after verification.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-[4px] border border-[#E5E5E5] bg-white p-5">
              <Mail className="h-5 w-5 text-black" aria-hidden="true" />
              <h2 className="mt-3 font-medium text-black">Email ownership</h2>
              <p className="mt-1 text-sm text-[#555555]">Verify the email on your personal account.</p>
            </div>
            <div className="rounded-[4px] border border-[#E5E5E5] bg-white p-5">
              <Building2 className="h-5 w-5 text-black" aria-hidden="true" />
              <h2 className="mt-3 font-medium text-black">Domain ownership</h2>
              <p className="mt-1 text-sm text-[#555555]">
                A platform reviewer checks your institutional domain and contact evidence.
              </p>
            </div>
            <div className="rounded-[4px] border border-[#E5E5E5] bg-white p-5">
              <ShieldCheck className="h-5 w-5 text-black" aria-hidden="true" />
              <h2 className="mt-3 font-medium text-black">Administrator authority</h2>
              <p className="mt-1 text-sm text-[#555555]">
                A reviewer confirms you may establish this workspace.
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-6 rounded-[4px] border border-red-300 bg-white p-4 text-sm text-red-700">
              {error}
            </p>
          )}

          {status === "initializing" || loading ? (
            <p role="status" className="mt-8 text-sm text-[#555555]">
              Loading your application…
            </p>
          ) : status !== "authenticated" || !user ? (
            <div className="mt-8 rounded-[4px] border border-[#E5E5E5] bg-white p-8">
              <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#555555]">
                Step 1 · Representative Account
              </p>
              <h2 className="mt-2 text-xl font-medium text-black">Create or sign in to your account</h2>
              <p className="mt-2 text-sm text-[#555555] max-w-xl">
                Establish your representative identity first with email/password or Google. Email
                ownership does not grant institutional authority automatically.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/management/register?role=admin&returnTo=%2Fonboarding%2Finstitution"
                  className="ef-marketing-btn-dark"
                >
                  Create representative account <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/management/login?role=admin&returnTo=%2Fonboarding%2Finstitution"
                  className="ef-marketing-btn-outline-dark"
                >
                  Sign in with existing account
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-8 space-y-7">
              {/* Representative Account & Email Verification */}
              <section className="rounded-[4px] border border-[#E5E5E5] bg-white p-6" aria-label="Account email verification">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-black" aria-hidden="true" />
                  <h2 className="text-lg font-medium text-black">Your account: {user.email}</h2>
                </div>
                <p className="mt-2 text-sm text-[#555555]">
                  A verified personal email supports identity. It does not grant institutional ownership.
                </p>
                {emailVerified ? (
                  <p className="mt-3 text-sm font-medium text-[#176B63]">Email verified in this session.</p>
                ) : (
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        act(async () => {
                          const result = await institutionApplicationClient.requestEmailVerification();
                          if (result.alreadyVerified) {
                            setEmailVerified(true);
                            return;
                          }
                          setDevelopmentCode(result.developmentCode ?? null);
                        })
                      }
                      className="rounded-[4px] border border-black px-4 py-2 text-xs font-medium uppercase tracking-[0.06em] text-black hover:bg-[#F5F5F5] disabled:opacity-50"
                    >
                      Send verification code
                    </button>
                    <label className="text-sm font-medium">
                      Six digit code
                      <input
                        inputMode="numeric"
                        maxLength={6}
                        value={verificationCode}
                        onChange={(event) => setVerificationCode(event.target.value)}
                        className={fieldClass}
                      />
                    </label>
                    <button
                      type="button"
                      disabled={pending || !/^\d{6}$/.test(verificationCode)}
                      onClick={() =>
                        act(async () => {
                          await institutionApplicationClient.confirmEmailVerification(verificationCode);
                          setEmailVerified(true);
                        })
                      }
                      className="ef-marketing-btn-dark disabled:opacity-50"
                    >
                      Verify email
                    </button>
                  </div>
                )}
                {developmentCode && (
                  <p className="mt-3 text-xs text-[#555555]">
                    Local development code: <strong>{developmentCode}</strong>
                  </p>
                )}
              </section>

              {current && !editing ? (
                <div className="space-y-6">
                  <section className="rounded-[4px] border border-[#E5E5E5] bg-white p-6" aria-live="polite">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-xl font-medium text-black">{current.officialName}</h2>
                      <span className="rounded-[4px] border border-[#D8D8D8] bg-[#F5F5F5] px-2.5 py-1 text-xs font-medium uppercase tracking-wider text-black">
                        {current.status.replaceAll("_", " ")}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[#555555]">
                      Application: {current.status.replaceAll("_", " ").toLowerCase()}
                    </p>
                    {current.reviewNote && (
                      <p className="mt-3 text-sm text-[#555555]">Reviewer note: {current.reviewNote}</p>
                    )}
                    {current.reviews && current.reviews.length > 0 && (
                      <div className="mt-4">
                        <h3 className="text-sm font-medium text-black">Review history</h3>
                        <ul className="mt-2 space-y-2 text-sm text-[#555555]">
                          {current.reviews.map((review) => (
                            <li key={`${review.createdAt}-${review.decision}`}>
                              {review.decision.replaceAll("_", " ")}: {review.note}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {current.status === "NEEDS_INFORMATION" && (
                      <button
                        type="button"
                        onClick={() => {
                          setForm({
                            officialName: current.officialName,
                            slug: current.slug,
                            website: current.website ?? "",
                            contactEmail: current.contactEmail ?? "",
                            claimedDomain: current.claimedDomain,
                            country: current.country ?? "",
                            region: current.region ?? "",
                            city: current.city ?? "",
                            address: current.address ?? "",
                            timezone: current.timezone ?? "Asia/Kolkata",
                            applicantTitle: current.applicantTitle ?? "",
                            authorityExplanation: current.authorityExplanation ?? "",
                          });
                          setEditing(true);
                          setStep(1);
                        }}
                        className="mt-4 ef-marketing-btn-dark"
                      >
                        Update and resubmit
                      </button>
                    )}
                    {current.status === "SUBMITTED" && (
                      <div className="mt-4 rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] p-4 text-sm text-[#555555] space-y-2">
                        <p>
                          Ask your institution&apos;s DNS administrator to publish a TXT record at{" "}
                          <code className="font-mono text-xs text-black">
                            _eventflow-verification.{current.claimedDomain}
                          </code>{" "}
                          with value{" "}
                          <code className="font-mono text-xs text-black">
                            eventflow-verification={current.domainChallenge}
                          </code>
                          .
                        </p>
                        <p className="text-xs">
                          A platform reviewer inspects this record and your authority statement before
                          verification approval.
                        </p>
                      </div>
                    )}
                    {current.status === "VERIFIED" && (
                      <div className="mt-4">
                        <p className="text-sm text-[#555555]">
                          Platform verification is complete. Create your institutional workspace when ready.
                        </p>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            act(async () => {
                              const result = await institutionApplicationClient.provision(current.id);
                              setApplications((items) =>
                                items.map((item) =>
                                  item.id === current.id
                                    ? { ...item, status: "PROVISIONED", provisionedUniversityId: result.universityId }
                                    : item,
                                ),
                              );
                              await loadProvisionedOverview(result.universityId);
                            })
                          }
                          className="mt-3 ef-marketing-btn-dark disabled:opacity-50"
                        >
                          Create workspace
                        </button>
                      </div>
                    )}
                  </section>

                  {/* Post-Provisioning Guided Launchpad (Steps 5-7: Org Config, Team Invites, Launch) */}
                  {current.status === "PROVISIONED" && (
                    <section className="rounded-[4px] border border-black bg-white p-6 space-y-6" aria-label="Workspace launch setup">
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E5E5] pb-4">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#176B63]">
                            Workspace Active · Ready to Configure
                          </p>
                          <h3 className="mt-1 text-xl font-medium text-black">
                            Configure {current.officialName}
                          </h3>
                        </div>
                        <div className="flex gap-2">
                          <Link href={`/app/${current.slug}`} className="ef-marketing-btn-dark">
                            Launch EventFlow Management <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: "org" as const, label: "5. Organization Setup (Optional)" },
                          { id: "team" as const, label: "6. Invite Team (Optional)" },
                          { id: "review" as const, label: "7. Review & Launch" },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSetupPhase(tab.id)}
                            className={`rounded-[4px] border px-3.5 py-2 text-xs font-medium uppercase tracking-[0.06em] ${
                              setupPhase === tab.id
                                ? "border-black bg-black text-white"
                                : "border-[#D8D8D8] bg-white text-[#555555] hover:border-black hover:text-black"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {setupNotice && (
                        <p className="rounded-[4px] border border-[#176B63]/30 bg-[#DCEEE5]/40 p-3 text-sm text-[#245C4B]">
                          {setupNotice}
                        </p>
                      )}

                      {setupPhase === "org" && (
                        <div className="space-y-6">
                          <p className="text-sm text-[#555555]">
                            Add an initial campus, department, or student club now, or skip and configure them later from{" "}
                            <Link href="/institution" className="text-black underline">
                              Institution Settings
                            </Link>
                            .
                          </p>
                          <div className="grid gap-5 md:grid-cols-3">
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void act(async () => {
                                  await institutionClient.createCampus(campusInput);
                                  setCampusInput({ name: "", code: "", city: "" });
                                  setSetupNotice("Campus saved to your workspace.");
                                  if (current.provisionedUniversityId) await loadProvisionedOverview(current.provisionedUniversityId);
                                });
                              }}
                              className="space-y-3 rounded-[4px] border border-[#E5E5E5] p-4"
                            >
                              <h4 className="text-sm font-medium text-black">Add campus</h4>
                              <input
                                required
                                placeholder="Main Campus"
                                value={campusInput.name}
                                onChange={(e) => setCampusInput((v) => ({ ...v, name: e.target.value }))}
                                className={fieldClass}
                              />
                              <input
                                required
                                placeholder="Code (e.g. MAIN)"
                                value={campusInput.code}
                                onChange={(e) => setCampusInput((v) => ({ ...v, code: e.target.value }))}
                                className={fieldClass}
                              />
                              <button type="submit" disabled={pending} className="w-full rounded-[4px] border border-black px-3 py-2 text-xs font-medium uppercase tracking-[0.06em] hover:bg-[#F5F5F5]">
                                Save campus
                              </button>
                            </form>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void act(async () => {
                                  await institutionClient.createDepartment(departmentInput);
                                  setDepartmentInput({ name: "", code: "" });
                                  setSetupNotice("Department saved to your workspace.");
                                  if (current.provisionedUniversityId) await loadProvisionedOverview(current.provisionedUniversityId);
                                });
                              }}
                              className="space-y-3 rounded-[4px] border border-[#E5E5E5] p-4"
                            >
                              <h4 className="text-sm font-medium text-black">Add department</h4>
                              <input
                                required
                                placeholder="Computer Science"
                                value={departmentInput.name}
                                onChange={(e) => setDepartmentInput((v) => ({ ...v, name: e.target.value }))}
                                className={fieldClass}
                              />
                              <input
                                required
                                placeholder="Code (e.g. CSE)"
                                value={departmentInput.code}
                                onChange={(e) => setDepartmentInput((v) => ({ ...v, code: e.target.value }))}
                                className={fieldClass}
                              />
                              <button type="submit" disabled={pending} className="w-full rounded-[4px] border border-black px-3 py-2 text-xs font-medium uppercase tracking-[0.06em] hover:bg-[#F5F5F5]">
                                Save department
                              </button>
                            </form>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void act(async () => {
                                  await institutionClient.createClub(clubInput);
                                  setClubInput({ name: "", slug: "" });
                                  setSetupNotice("Club saved to your workspace.");
                                  if (current.provisionedUniversityId) await loadProvisionedOverview(current.provisionedUniversityId);
                                });
                              }}
                              className="space-y-3 rounded-[4px] border border-[#E5E5E5] p-4"
                            >
                              <h4 className="text-sm font-medium text-black">Add club or society</h4>
                              <input
                                required
                                placeholder="Robotics Society"
                                value={clubInput.name}
                                onChange={(e) => setClubInput((v) => ({ ...v, name: e.target.value }))}
                                className={fieldClass}
                              />
                              <input
                                required
                                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                                placeholder="Slug (e.g. robotics-society)"
                                value={clubInput.slug}
                                onChange={(e) => setClubInput((v) => ({ ...v, slug: e.target.value }))}
                                className={fieldClass}
                              />
                              <button type="submit" disabled={pending} className="w-full rounded-[4px] border border-black px-3 py-2 text-xs font-medium uppercase tracking-[0.06em] hover:bg-[#F5F5F5]">
                                Save club
                              </button>
                            </form>
                          </div>
                          <div className="flex justify-end gap-3">
                            <button type="button" onClick={() => setSetupPhase("team")} className="ef-marketing-btn-dark">
                              Continue to Team Invitations
                            </button>
                          </div>
                        </div>
                      )}

                      {setupPhase === "team" && (
                        <div className="space-y-5">
                          <p className="text-sm text-[#555555]">
                            Invite institutional organizers, department heads, or administrators. Invitations enforce assigned roles and require single-use acceptance.
                          </p>
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void act(async () => {
                                const preview = await institutionClient.previewInvitation(inviteInput);
                                const confirmed = await institutionClient.confirmInvitation(preview.confirmationToken);
                                setInviteTokenResult({ email: confirmed.email, token: confirmed.invitationToken });
                                setInviteInput({ email: "", roleCode: "ORGANIZER" });
                                setSetupNotice(`Invitation created for ${confirmed.email}.`);
                                if (current.provisionedUniversityId) await loadProvisionedOverview(current.provisionedUniversityId);
                              });
                            }}
                            className="grid gap-4 sm:grid-cols-3 items-end"
                          >
                            <label className="text-sm font-medium">
                              Member email
                              <input
                                required
                                type="email"
                                value={inviteInput.email}
                                onChange={(e) => setInviteInput((v) => ({ ...v, email: e.target.value }))}
                                placeholder="coordinator@college.edu"
                                className={fieldClass}
                              />
                            </label>
                            <label className="text-sm font-medium">
                              Role
                              <select
                                value={inviteInput.roleCode}
                                onChange={(e) => setInviteInput((v) => ({ ...v, roleCode: e.target.value }))}
                                className={fieldClass}
                              >
                                <option value="ORGANIZER">Organizer</option>
                                <option value="HOD">HOD / Approver</option>
                                <option value="FINANCE_OFFICER">Finance Officer</option>
                                <option value="VOLUNTEER">Volunteer</option>
                                <option value="UNIVERSITY_ADMIN">Administrator</option>
                              </select>
                            </label>
                            <button type="submit" disabled={pending} className="ef-marketing-btn-dark">
                              <Users className="h-4 w-4" aria-hidden="true" /> Send invite
                            </button>
                          </form>
                          {inviteTokenResult && (
                            <div className="rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] p-4 text-xs space-y-1">
                              <p className="font-medium text-black">
                                Single-use invitation token for {inviteTokenResult.email}:
                              </p>
                              <code className="block break-all font-mono text-black">{inviteTokenResult.token}</code>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <button type="button" onClick={() => setSetupPhase("org")} className="ef-marketing-btn-outline-dark">
                              Back
                            </button>
                            <button type="button" onClick={() => setSetupPhase("review")} className="ef-marketing-btn-dark">
                              Review &amp; Launch
                            </button>
                          </div>
                        </div>
                      )}

                      {setupPhase === "review" && (
                        <div className="space-y-5">
                          <div className="grid gap-4 sm:grid-cols-3 text-sm">
                            <div className="rounded-[4px] border border-[#E5E5E5] p-4">
                              <p className="text-xs uppercase tracking-wider text-[#555555]">Workspace</p>
                              <p className="mt-1 font-medium text-black">{current.officialName}</p>
                              <p className="text-xs text-[#555555] font-mono">/app/{current.slug}</p>
                            </div>
                            <div className="rounded-[4px] border border-[#E5E5E5] p-4">
                              <p className="text-xs uppercase tracking-wider text-[#555555]">Organization</p>
                              <p className="mt-1 font-medium text-black">
                                {overview ? `${overview.campuses.length} campuses · ${overview.departments.length} departments · ${overview.clubs.length} clubs` : "Ready to configure"}
                              </p>
                            </div>
                            <div className="rounded-[4px] border border-[#E5E5E5] p-4">
                              <p className="text-xs uppercase tracking-wider text-[#555555]">Team</p>
                              <p className="mt-1 font-medium text-black">
                                {overview
                                  ? `${overview.members.length} member(s) · ${overview.setupChecklist.find((s) => s.id === "team")?.complete ? "Invites configured" : "Owner active"}`
                                  : "Owner active"}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap justify-between gap-3 pt-2">
                            <Link href="/institution" className="ef-marketing-btn-outline-dark">
                              Open full institution settings
                            </Link>
                            <Link href={`/app/${current.slug}`} className="ef-marketing-btn-dark">
                              Enter EventFlow Management <ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      )}
                    </section>
                  )}
                </div>
              ) : (
                <form
                  ref={formRef}
                  className="rounded-[4px] border border-[#E5E5E5] bg-white p-6 sm:p-8"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (step < 3) {
                      moveStep(step + 1);
                      return;
                    }
                    setDraftReady(false);
                    const finalAuthority = form.authorityExplanation.includes("[Institution type:")
                      ? form.authorityExplanation
                      : `[Institution type: ${institutionType}] ${form.authorityExplanation}`;
                    const payload = { ...form, authorityExplanation: finalAuthority };
                    act(async () => {
                      await draftSaveQueue.current;
                      const result =
                        editing && current
                          ? await institutionApplicationClient.resubmit(current.id, payload)
                          : await institutionApplicationClient.submit(payload);
                      setApplications((previous) =>
                        editing && current
                          ? previous.map((item) => (item.id === current.id ? { ...item, ...result.application } : item))
                          : [result.application, ...previous],
                      );
                      setEditing(false);
                      setDraftDirty(false);
                    }).finally(() => setDraftReady(true));
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xl font-medium text-black">Institution application</h2>
                    <span className="text-xs font-medium uppercase tracking-wider text-[#555555]">
                      Step {step + 1} of 4
                    </span>
                  </div>
                  <ol className="mt-4 grid gap-2 text-xs sm:grid-cols-4" aria-label="Application progress">
                    {["Find institution", "Institution details", "Your authority", "Review and submit"].map((label, index) => (
                      <li
                        key={label}
                        aria-current={step === index ? "step" : undefined}
                        className={`rounded-[4px] border px-3 py-2.5 ${
                          step === index
                            ? "border-black bg-black font-medium text-white"
                            : "border-[#E5E5E5] text-[#555555]"
                        }`}
                      >
                        {index + 1}. {label}
                      </li>
                    ))}
                  </ol>
                  {draftStatus && (
                    <p role="status" className="mt-4 text-xs text-[#555555]">
                      {draftStatus}
                    </p>
                  )}

                  {step === 0 && (
                    <section className="mt-6 space-y-4">
                      <h3 className="text-lg font-medium text-black">Find an existing institution</h3>
                      <p className="text-sm leading-6 text-[#555555]">
                        Your university may already have a workspace. Search the directory first to
                        prevent duplicate applications. If your institution already exists, request
                        role access or redeem an invitation instead.
                      </p>

                      <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                        <label className="sr-only" htmlFor="directory-search-input">
                          Search existing institutions
                        </label>
                        <div className="relative flex-1">
                          <Search className="h-4 w-4 text-[#555555] absolute left-3 top-3.5" aria-hidden="true" />
                          <input
                            id="directory-search-input"
                            type="text"
                            value={directoryQuery}
                            onChange={(e) => setDirectoryQuery(e.target.value)}
                            placeholder="Search college or university name..."
                            className="w-full rounded-[4px] border border-[#D8D8D8] bg-white pl-9 pr-3 py-2.5 text-sm text-[#181818]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleDirectorySearch}
                          disabled={searchingDirectory}
                          className="ef-marketing-btn-outline-dark"
                        >
                          {searchingDirectory ? "Searching…" : "Search directory"}
                        </button>
                      </div>

                      {directoryResults && (
                        <div className="space-y-2 pt-2">
                          {directoryResults.length === 0 ? (
                            <p className="text-xs text-[#555555]">
                              No matching active workspace found. Click Continue to register your institution.
                            </p>
                          ) : (
                            <ul className="space-y-2">
                              {directoryResults.map((univ) => (
                                <li
                                  key={univ.id}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#E5E5E5] bg-[#F5F5F5] p-3 text-sm"
                                >
                                  <div>
                                    <p className="font-medium text-black">{univ.name}</p>
                                    <p className="text-xs text-[#555555]">
                                      {univ.address || univ.slug} · Active Workspace
                                    </p>
                                  </div>
                                  <Link
                                    href={`/onboarding?universityId=${encodeURIComponent(univ.id)}`}
                                    className="text-xs font-medium uppercase tracking-wider text-black underline"
                                  >
                                    Request access →
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      <div>
                        <Link href="/universities" className="inline-block text-sm font-medium text-black underline">
                          Browse full public directory →
                        </Link>
                      </div>
                    </section>
                  )}

                  {step === 1 && (
                    <section className="mt-6">
                      <h3 className="text-lg font-medium text-black">Institution details</h3>
                      <p className="mt-2 text-sm text-[#555555]">
                        Use the official website and an institutional contact address. Your proposed workspace
                        identifier must be unique.
                      </p>
                      <div className="mt-5 grid gap-4 sm:grid-cols-2">
                        <label className="text-sm font-medium">
                          Institution type
                          <select
                            value={institutionType}
                            onChange={(e) => setInstitutionType(e.target.value)}
                            className={fieldClass}
                          >
                            {INSTITUTION_TYPES.map((typeOption) => (
                              <option key={typeOption} value={typeOption}>
                                {typeOption}
                              </option>
                            ))}
                          </select>
                        </label>
                        {fields.map(({ key, label, required, type }) => (
                          <label key={key} className="text-sm font-medium">
                            {label}
                            <input
                              required={required}
                              type={type ?? "text"}
                              value={form[key]}
                              onChange={(event) => {
                                setForm((value) => ({ ...value, [key]: event.target.value }));
                                draftVersion.current++;
                                setDraftDirty(true);
                                setDraftStatus("Saving your draft…");
                              }}
                              className={fieldClass}
                            />
                          </label>
                        ))}
                      </div>
                    </section>
                  )}

                  {step === 2 && (
                    <section className="mt-6">
                      <h3 className="text-lg font-medium text-black">Your authority</h3>
                      <p className="mt-2 text-sm text-[#555555]">
                        Explain your role and how the institution authorized you to create this workspace.
                        Platform reviewers will verify this claim.
                      </p>
                      <label className="mt-5 block text-sm font-medium">
                        Your position or designation
                        <input
                          required
                          maxLength={150}
                          value={form.applicantTitle}
                          onChange={(event) => {
                            setForm((value) => ({ ...value, applicantTitle: event.target.value }));
                            draftVersion.current++;
                            setDraftDirty(true);
                            setDraftStatus("Saving your draft…");
                          }}
                          className={fieldClass}
                        />
                      </label>
                      <label className="mt-4 block text-sm font-medium">
                        How are you authorized to establish this workspace?
                        <textarea
                          required
                          minLength={20}
                          maxLength={3000}
                          rows={4}
                          value={form.authorityExplanation}
                          onChange={(event) => {
                            setForm((value) => ({ ...value, authorityExplanation: event.target.value }));
                            draftVersion.current++;
                            setDraftDirty(true);
                            setDraftStatus("Saving your draft…");
                          }}
                          className={fieldClass}
                        />
                      </label>
                    </section>
                  )}

                  {step === 3 && (
                    <section className="mt-6">
                      <h3 className="text-lg font-medium text-black">Review your application</h3>
                      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                        <div>
                          <dt className="font-medium text-black">Institution</dt>
                          <dd className="text-[#555555]">
                            {form.officialName} ({institutionType})
                          </dd>
                        </div>
                        <div>
                          <dt className="font-medium text-black">Website</dt>
                          <dd className="break-all text-[#555555]">{form.website}</dd>
                        </div>
                        <div>
                          <dt className="font-medium text-black">Institutional domain</dt>
                          <dd className="text-[#555555]">{form.claimedDomain}</dd>
                        </div>
                        <div>
                          <dt className="font-medium text-black">Contact</dt>
                          <dd className="text-[#555555]">{form.contactEmail}</dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="font-medium text-black">Your authority</dt>
                          <dd className="mt-1 whitespace-pre-wrap text-[#555555]">
                            {form.applicantTitle}: {form.authorityExplanation}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-4 text-sm text-[#555555]">
                        Submitting starts platform review. It does not create a workspace or grant administrator access.
                      </p>
                    </section>
                  )}

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-3">
                      {step > 0 && (
                        <button
                          key="wizard-back-btn"
                          type="button"
                          onClick={() => moveStep(step - 1)}
                          className="ef-marketing-btn-outline-dark"
                        >
                          Back
                        </button>
                      )}
                      {step < 3 ? (
                        <button
                          key="wizard-continue-btn"
                          type="button"
                          onClick={() => moveStep(step + 1)}
                          className="ef-marketing-btn-dark"
                        >
                          Continue
                        </button>
                      ) : (
                        <button
                          key="wizard-submit-btn"
                          type="submit"
                          disabled={pending}
                          className="ef-marketing-btn-dark disabled:opacity-50"
                        >
                          {pending ? "Submitting…" : editing ? "Resubmit for review" : "Submit for review"}
                        </button>
                      )}
                    </div>
                    <button
                      key="wizard-save-exit-btn"
                      type="button"
                      disabled={pending}
                      onClick={() => void handleSaveAndExit()}
                      className="text-xs font-medium uppercase tracking-[0.06em] text-[#555555] underline underline-offset-4 hover:text-black disabled:opacity-50"
                    >
                      Save and exit
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </main>
    </PublicLayout>
  );
}
