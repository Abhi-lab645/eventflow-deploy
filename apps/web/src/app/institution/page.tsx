"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "../../components/layout/AppShell";
import { useAuth } from "../../hooks/useAuth";
import { institutionClient, type InstitutionOverview } from "../../lib/institution/client";
import { roleAccessClient, type RoleAccessRequest } from "../../lib/auth/role-access-client";

const inputClass = "w-full rounded-xl border border-ef-controlBorder bg-ef-surface px-3 py-2.5 text-sm text-ef-text focus-visible:outline-2 focus-visible:outline-ef-focus";
const buttonClass = "rounded-xl bg-ef-primary px-4 py-2.5 text-sm font-semibold text-ef-primaryText hover:bg-ef-primaryHover disabled:cursor-not-allowed disabled:opacity-50";
const setupStepLinks: Record<InstitutionOverview["setupChecklist"][number]["id"], { label: string; href: string }> = {
  workspace: { label: "Open workspace dashboard", href: "/dashboard" },
  campus: { label: "Add a campus", href: "#campuses" },
  department: { label: "Add a department", href: "#departments" },
  club: { label: "Create a club or society", href: "#clubs" },
  category: { label: "Add an event category", href: "#categories" },
  team: { label: "Invite a team member", href: "#members" },
  profile: { label: "Publish the public profile", href: "/institution/public-profile" },
  event: { label: "Create the first event", href: "/events/new" },
};

export default function InstitutionPage() {
  const router = useRouter();
  const { status, principal } = useAuth();
  const authorized = Boolean(principal?.roles?.some((role) =>
    role === "SUPERADMIN" || role === "UNIVERSITY_ADMIN"));
  const [overview, setOverview] = useState<InstitutionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [campus, setCampus] = useState({ name: "", code: "", city: "" });
  const [department, setDepartment] = useState({ name: "", code: "", campusId: "" });
  const [club, setClub] = useState({ name: "", slug: "", description: "", departmentId: "" });
  const [eventCategory, setEventCategory] = useState({ name: "", code: "", description: "" });
  const [memberDrafts, setMemberDrafts] = useState<Record<string, { campusId: string; departmentId: string }>>({});
  const [invitation, setInvitation] = useState({ email: "", roleCode: "STUDENT" });
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof institutionClient.previewInvitation>> | null>(null);
  const [invitationToken, setInvitationToken] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<RoleAccessRequest[]>([]);
  const [approval, setApproval] = useState<{ requestId: string; confirmationToken: string } | null>(null);
  const [verified, setVerified] = useState(false);
  const [reviewNote, setReviewNote] = useState("");

  const loadOverview = async () => {
    const [data, pending] = await Promise.all([institutionClient.getOverview(), roleAccessClient.pending()]);
    setOverview(data);
    setPendingRequests(pending.requests);
  };

  useEffect(() => {
    if (status === "initializing") return;
    if (status === "unauthenticated") {
      setLoading(false);
      router.replace("/login?context=institution&returnTo=%2Finstitution");
      return;
    }
    if (!authorized) { setLoading(false); return; }
    let active = true;
    Promise.all([institutionClient.getOverview(), roleAccessClient.pending()])
      .then(([data, pending]) => { if (active) { setOverview(data); setPendingRequests(pending.requests); } })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load institution setup."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [status, authorized, router]);

  const run = async (key: string, operation: () => Promise<void>) => {
    setBusy(key); setError(null); setNotice(null);
    try { await operation(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The action failed. Please retry."); }
    finally { setBusy(null); }
  };

  const createCampus = (event: React.FormEvent) => {
    event.preventDefault();
    void run("campus", async () => {
      await institutionClient.createCampus(campus);
      setNotice("Campus created and saved.");
      setCampus({ name: "", code: "", city: "" });
      await loadOverview();
    });
  };
  const createDepartment = (event: React.FormEvent) => {
    event.preventDefault();
    void run("department", async () => {
      await institutionClient.createDepartment({
        name: department.name, code: department.code,
        ...(department.campusId ? { campusId: department.campusId } : {}),
      });
      setNotice("Department created and saved.");
      setDepartment({ name: "", code: "", campusId: "" });
      await loadOverview();
    });
  };
  const createClub = (event: React.FormEvent) => {
    event.preventDefault();
    void run("club", async () => {
      await institutionClient.createClub({ name: club.name, slug: club.slug,
        ...(club.description ? { description: club.description } : {}),
        ...(club.departmentId ? { departmentId: club.departmentId } : {}),
      });
      setNotice("Club or society created and saved.");
      setClub({ name: "", slug: "", description: "", departmentId: "" });
      await loadOverview();
    });
  };
  const reviewInvitation = (event: React.FormEvent) => {
    event.preventDefault();
    void run("preview", async () => {
      const result = await institutionClient.previewInvitation(invitation);
      setPreview(result);
    });
  };
  const confirmInvitation = () => {
    if (!preview) return;
    void run("confirm", async () => {
      const result = await institutionClient.confirmInvitation(preview.confirmationToken);
      setNotice(`Invitation created for ${result.email}. Share the one-time token with that person through a trusted channel.`);
      setInvitationToken(result.invitationToken);
      setPreview(null);
      setInvitation({ email: "", roleCode: "STUDENT" });
      await loadOverview();
    });
  };
  const previewAccess = (requestId: string) => {
    void run(`preview:${requestId}`, async () => {
      const result = await roleAccessClient.preview(requestId);
      setApproval({ requestId, confirmationToken: result.confirmationToken });
      setVerified(false);
      setReviewNote("");
    });
  };
  const approveAccess = () => {
    if (!approval || !verified) return;
    void run("approve", async () => {
      await roleAccessClient.confirm(approval.confirmationToken, reviewNote.trim() || undefined);
      setApproval(null);
      setVerified(false);
      setNotice("Institutional role approved and saved.");
      await loadOverview();
    });
  };
  const denyAccess = (requestId: string) => {
    if (reviewNote.trim().length < 5) { setError("Give a review reason of at least five characters."); return; }
    void run(`deny:${requestId}`, async () => {
      await roleAccessClient.deny(requestId, reviewNote.trim());
      setApproval(null);
      setReviewNote("");
      setNotice("Access request denied. The applicant can see the reason.");
      await loadOverview();
    });
  };
  const createEventCategory = (event: React.FormEvent) => {
    event.preventDefault();
    void run("eventCategory", async () => {
      await institutionClient.createEventCategory({
        name: eventCategory.name,
        code: eventCategory.code,
        ...(eventCategory.description ? { description: eventCategory.description } : {}),
      });
      setNotice("Event category created and saved.");
      setEventCategory({ name: "", code: "", description: "" });
      await loadOverview();
    });
  };
  const saveMemberPlacement = (membershipId: string) => {
    const member = overview?.members.find((m) => m.id === membershipId);
    const draft = memberDrafts[membershipId] ?? {
      campusId: member?.campusId || "",
      departmentId: member?.departmentId || "",
    };
    void run(`member:${membershipId}`, async () => {
      await institutionClient.assignMemberPlacement(membershipId, {
        campusId: draft.campusId || null,
        departmentId: draft.departmentId || null,
      });
      setNotice(`Updated placement for ${member?.name || "member"}.`);
      await loadOverview();
    });
  };

  return (
    <AppShell title="Institution Setup">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link href="/dashboard" className="text-sm text-ef-teal hover:underline">← Dashboard</Link>
            <h1 className="mt-2 font-display text-2xl font-bold text-ef-text">Institution Setup</h1>
            <p className="text-sm text-ef-textMuted">Configure your campus, departments and university memberships.</p>
          </div>
        </div>

        {!authorized && status !== "initializing" ? (
          <div className="rounded-2xl border border-ef-border bg-ef-surface p-6" role="alert">
            <h2 className="font-semibold text-ef-text">Access restricted</h2>
            <p className="mt-1 text-sm text-ef-textMuted">Only university administrators can manage institution setup.</p>
          </div>
        ) : loading ? (
          <p className="text-sm text-ef-textMuted" role="status">Loading institution setup…</p>
        ) : (
          <>
            {error && <div role="alert" className="rounded-xl border border-ef-border bg-ef-peach p-4 text-sm text-ef-text">{error}</div>}
            {notice && <div role="status" className="rounded-xl border border-ef-border bg-ef-sage p-4 text-sm text-ef-text">{notice}</div>}

            {overview?.setupChecklist && <section className="rounded-2xl border border-ef-border bg-ef-surface p-5 sm:p-6" aria-labelledby="setup-checklist-heading">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 id="setup-checklist-heading" className="font-display text-lg font-bold text-ef-text">Workspace setup checklist</h2>
                  <p className="mt-1 text-sm text-ef-textMuted">Your workspace is usable now. Complete the other steps when they fit your institution.</p></div>
                <p className="rounded-lg bg-ef-sage px-3 py-1.5 text-sm font-semibold text-ef-teal">{overview.setupChecklist.filter((step) => step.complete).length} of {overview.setupChecklist.length} steps complete</p>
              </div>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">{overview.setupChecklist.map((step) => <li key={step.id} className="flex items-center justify-between gap-3 rounded-xl border border-ef-border bg-ef-surfaceSecondary p-3 text-sm">
                <Link href={setupStepLinks[step.id].href} className="font-semibold text-ef-teal hover:underline focus-visible:outline-2 focus-visible:outline-ef-focus">{setupStepLinks[step.id].label}</Link>
                <span className={step.complete ? "shrink-0 font-semibold text-ef-mint" : "shrink-0 text-ef-textMuted"}>{step.complete ? "Done" : step.required ? "Required" : "Optional"}</span>
              </li>)}</ul>
            </section>}

            <section className="rounded-2xl border border-ef-border bg-ef-surface p-5">
              <h2 className="font-display text-lg font-bold text-ef-text">Public profile and discovery</h2>
              <p className="mt-2 text-sm text-ef-textMuted">Choose the institution details visitors can see, then publish the profile when it is ready.</p>
              <Link href="/institution/public-profile" className="mt-3 inline-flex text-sm font-semibold text-ef-teal hover:underline">Manage public profile →</Link>
            </section>

            <section id="access-requests" className="rounded-2xl border border-ef-border bg-ef-surface p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-ef-text">Institutional access requests</h2>
              <p className="text-sm text-ef-textMuted">Verify the person and their university affiliation before assigning a role. The requested role is never granted by signup alone.</p>
              {pendingRequests.length === 0 ? <p className="text-sm text-ef-textMuted">No pending requests.</p> :
                <ul className="space-y-3">{pendingRequests.map((item) => <li key={item.id} className="rounded-xl border border-ef-border bg-ef-surfaceSecondary p-4 text-sm space-y-2">
                  <p className="font-semibold text-ef-text">{item.user?.fullName} · {item.roleCode.replaceAll("_", " ")}</p>
                  <p className="text-ef-textMuted">{item.user?.email}{item.requestNote ? ` · ${item.requestNote}` : ""}</p>
                  <button className={buttonClass} type="button" disabled={Boolean(busy)} onClick={() => previewAccess(item.id)}>Review request</button>
                  {approval?.requestId === item.id && <div className="space-y-3 border-t border-ef-border pt-3">
                    <label className="flex gap-2 text-ef-text"><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} /> I verified this person’s identity and affiliation for this role.</label>
                    <label className="block text-ef-text">Review note
                      <textarea className={inputClass} rows={2} maxLength={1000} value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder="Approval context or denial reason" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button className={buttonClass} type="button" disabled={Boolean(busy) || !verified} onClick={approveAccess}>{busy === "approve" ? "Approving…" : "Confirm approval"}</button>
                      <button className="rounded-xl border border-ef-border px-4 py-2.5 text-sm text-ef-text disabled:opacity-50" type="button" disabled={Boolean(busy) || reviewNote.trim().length < 5} onClick={() => denyAccess(item.id)}>Deny with reason</button>
                      <button className="rounded-xl px-4 py-2.5 text-sm text-ef-textMuted" type="button" onClick={() => setApproval(null)}>Cancel</button>
                    </div>
                  </div>}
                </li>)}</ul>}
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
              <section id="campuses" className="rounded-2xl border border-ef-border bg-ef-surface p-5 space-y-4">
                <h2 className="font-display text-lg font-bold text-ef-text">Campuses</h2>
                {overview?.campuses.length ? <ul className="space-y-2 text-sm text-ef-text">{overview.campuses.map((item) =>
                  <li key={item.id}>{item.name} · {item.code}{item.city ? ` · ${item.city}` : ""}</li>)}</ul>
                  : <p className="text-sm text-ef-textMuted">No campuses yet. Create the first campus below.</p>}
                <form onSubmit={createCampus} className="space-y-3">
                  <label className="block text-sm text-ef-text">Campus name<input className={inputClass} required value={campus.name} onChange={(event) => setCampus({ ...campus, name: event.target.value })} /></label>
                  <label className="block text-sm text-ef-text">Campus code<input className={inputClass} required value={campus.code} onChange={(event) => setCampus({ ...campus, code: event.target.value })} /></label>
                  <label className="block text-sm text-ef-text">City<input className={inputClass} value={campus.city} onChange={(event) => setCampus({ ...campus, city: event.target.value })} /></label>
                  <button className={buttonClass} type="submit" disabled={Boolean(busy)}>{busy === "campus" ? "Creating…" : "Create campus"}</button>
                </form>
              </section>

              <section id="departments" className="rounded-2xl border border-ef-border bg-ef-surface p-5 space-y-4">
                <h2 className="font-display text-lg font-bold text-ef-text">Departments</h2>
                {overview?.departments.length ? <ul className="space-y-2 text-sm text-ef-text">{overview.departments.map((item) =>
                  <li key={item.id}>{item.name} · {item.code}</li>)}</ul>
                  : <p className="text-sm text-ef-textMuted">No departments yet. Add the first academic department.</p>}
                <form onSubmit={createDepartment} className="space-y-3">
                  <label className="block text-sm text-ef-text">Department name<input className={inputClass} required value={department.name} onChange={(event) => setDepartment({ ...department, name: event.target.value })} /></label>
                  <label className="block text-sm text-ef-text">Department code<input className={inputClass} required value={department.code} onChange={(event) => setDepartment({ ...department, code: event.target.value })} /></label>
                  <label className="block text-sm text-ef-text">Campus<select className={inputClass} value={department.campusId} onChange={(event) => setDepartment({ ...department, campusId: event.target.value })}>
                    <option value="">No campus</option>{overview?.campuses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select></label>
                  <button className={buttonClass} type="submit" disabled={Boolean(busy)}>{busy === "department" ? "Creating…" : "Create department"}</button>
                </form>
              </section>
            </div>

            <section id="clubs" className="rounded-2xl border border-ef-border bg-ef-surface p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-ef-text">Clubs and societies</h2>
              {overview?.clubs?.length ? <ul className="grid gap-2 sm:grid-cols-2 text-sm text-ef-text">{overview.clubs.map((item) =>
                <li key={item.id} className="rounded-xl bg-ef-surfaceSecondary p-3"><strong>{item.name}</strong><span className="ml-2 text-ef-textMuted">{item.slug}</span>{item.description && <p className="mt-1 text-xs text-ef-textMuted">{item.description}</p>}</li>)}</ul>
                : <p className="text-sm text-ef-textMuted">No clubs or societies yet. Add one only when your institution needs it.</p>}
              <form onSubmit={createClub} className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm text-ef-text">Club or society name<input className={inputClass} required minLength={2} maxLength={255} value={club.name} onChange={(event) => setClub({ ...club, name: event.target.value })} /></label>
                <label className="block text-sm text-ef-text">URL identifier<input className={inputClass} required minLength={2} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={club.slug} onChange={(event) => setClub({ ...club, slug: event.target.value })} /></label>
                <label className="block text-sm text-ef-text">Description<input className={inputClass} maxLength={1000} value={club.description} onChange={(event) => setClub({ ...club, description: event.target.value })} /></label>
                <label className="block text-sm text-ef-text">Department<select className={inputClass} value={club.departmentId} onChange={(event) => setClub({ ...club, departmentId: event.target.value })}>
                  <option value="">Institution-wide</option>{overview?.departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select></label>
                <button className={buttonClass} type="submit" disabled={Boolean(busy)}>{busy === "club" ? "Creating…" : "Create club or society"}</button>
              </form>
            </section>

            <section id="categories" className="rounded-2xl border border-ef-border bg-ef-surface p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-ef-text">Event Categories</h2>
              {overview?.eventCategories?.length ? (
                <ul className="grid gap-2 sm:grid-cols-2 text-sm text-ef-text">
                  {overview.eventCategories.map((cat) => (
                    <li key={cat.id} className="rounded-xl bg-ef-surfaceSecondary p-3">
                      <strong>{cat.name}</strong> · {cat.code}
                      {cat.description && (
                        <span className="block text-xs text-ef-textMuted mt-0.5">{cat.description}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ef-textMuted">
                  No event categories yet. Add at least one category before organizers draft events.
                </p>
              )}
              <form onSubmit={createEventCategory} className="grid gap-3 sm:grid-cols-[1fr_180px_1fr_auto] sm:items-end">
                <label className="block text-sm text-ef-text">
                  Category name
                  <input
                    className={inputClass}
                    required
                    value={eventCategory.name}
                    onChange={(event) => setEventCategory({ ...eventCategory, name: event.target.value })}
                  />
                </label>
                <label className="block text-sm text-ef-text">
                  Category code
                  <input
                    className={inputClass}
                    required
                    value={eventCategory.code}
                    onChange={(event) => setEventCategory({ ...eventCategory, code: event.target.value })}
                  />
                </label>
                <label className="block text-sm text-ef-text">
                  Description
                  <input
                    className={inputClass}
                    value={eventCategory.description}
                    onChange={(event) => setEventCategory({ ...eventCategory, description: event.target.value })}
                  />
                </label>
                <button className={buttonClass} type="submit" disabled={Boolean(busy)}>
                  {busy === "eventCategory" ? "Creating…" : "Create category"}
                </button>
              </form>
            </section>

            <section id="members" className="rounded-2xl border border-ef-border bg-ef-surface p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-ef-text">University Members</h2>
              {overview?.members.length ? <ul className="grid gap-2 sm:grid-cols-2">{overview.members.map((member) => {
                const draft = memberDrafts[member.id] ?? {
                  campusId: member.campusId || "",
                  departmentId: member.departmentId || "",
                };
                return (
                <li className="rounded-xl bg-ef-surfaceSecondary p-3 text-sm text-ef-text space-y-2" key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <span className="block text-ef-textMuted">
                      {member.roles.join(", ")}{member.email ? ` · ${member.email}` : ""}
                    </span>
                    {(member.campusName || member.departmentName) && (
                      <span className="block text-xs text-ef-teal mt-0.5">
                        {[member.campusName, member.departmentName].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-center">
                    <select
                      aria-label={`Campus for ${member.name}`}
                      className={inputClass}
                      value={draft.campusId}
                      onChange={(event) =>
                        setMemberDrafts((prev) => ({
                          ...prev,
                          [member.id]: { ...draft, campusId: event.target.value },
                        }))
                      }
                    >
                      <option value="">No campus</option>
                      {overview?.campuses.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <select
                      aria-label={`Department for ${member.name}`}
                      className={inputClass}
                      value={draft.departmentId}
                      onChange={(event) =>
                        setMemberDrafts((prev) => ({
                          ...prev,
                          [member.id]: { ...draft, departmentId: event.target.value },
                        }))
                      }
                    >
                      <option value="">No department</option>
                      {overview?.departments.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={buttonClass}
                      disabled={Boolean(busy)}
                      onClick={() => saveMemberPlacement(member.id)}
                    >
                      {busy === `member:${member.id}` ? "Saving…" : "Save"}
                    </button>
                  </div>
                </li>
                );
              })}</ul> : <p className="text-sm text-ef-textMuted">No active members yet. Invite your first colleague.</p>}
              <form onSubmit={reviewInvitation} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
                <label className="block text-sm text-ef-text">Invitation email<input className={inputClass} type="email" required value={invitation.email} onChange={(event) => { setInvitation({ ...invitation, email: event.target.value }); setPreview(null); }} /></label>
                <label className="block text-sm text-ef-text">Invitation role<select className={inputClass} value={invitation.roleCode} onChange={(event) => { setInvitation({ ...invitation, roleCode: event.target.value }); setPreview(null); }}>
                  {principal?.roles?.includes("SUPERADMIN") && <option value="UNIVERSITY_ADMIN">University Administrator</option>}
                  <option value="HOD">Department Head</option><option value="FACULTY_ADVISOR">Faculty Approver</option><option value="ORGANIZER">Organizer</option><option value="FINANCE_OFFICER">Finance Officer</option><option value="VOLUNTEER">Volunteer</option><option value="JUDGE">Judge</option><option value="STUDENT">Student</option>
                </select></label>
                <button className={buttonClass} type="submit" disabled={Boolean(busy)}>{busy === "preview" ? "Reviewing…" : "Review invitation"}</button>
              </form>
              {preview && <div className="rounded-xl border border-ef-border bg-ef-warmCream p-4 text-sm text-ef-text space-y-3">
                <p>Invite <strong>{preview.email}</strong> as <strong>{preview.roleCode}</strong>? This confirmation expires in five minutes.</p>
                <div className="flex gap-2">
                  <button className={buttonClass} type="button" disabled={Boolean(busy)} onClick={confirmInvitation}>{busy === "confirm" ? "Sending…" : "Confirm invitation"}</button>
                  <button className="rounded-xl border border-ef-border px-4 py-2.5 text-sm text-ef-text" type="button" onClick={() => setPreview(null)}>Cancel</button>
                </div>
              </div>}
              {invitationToken && <div className="rounded-xl border border-ef-border bg-ef-sage p-4 text-sm text-ef-text space-y-2" role="status">
                <p className="font-semibold">One-time invitation token</p>
                <p>Share this token with the invited person through a trusted channel. It is shown only now.</p>
                <code className="block break-all rounded-lg bg-ef-surface p-3 select-all">{invitationToken}</code>
                <button type="button" className="text-sm font-semibold text-ef-teal underline" onClick={() => setInvitationToken(null)}>Dismiss token</button>
              </div>}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
